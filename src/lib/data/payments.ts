import "server-only";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { createCheckout, GenukaError, getCheckout, isGenukaConfigured, type GenukaCheckout } from "@/lib/genuka";
import { planPriceEur, toFcfa } from "@/lib/money";
import { APP_URL } from "@/lib/site";
import type { PaidPlanCode } from "@/lib/types";
import { activateSubscription } from "./billing";
import { db, isUuid, notify, s } from "./core";

/**
 * Paiements Genuka Pay : abonnements et commission de 4 %.
 *
 * 1. On crée une ligne `payments` en attente, puis une page de paiement Genuka qui porte son id en métadonnée.
 * 2. Le freelance paie sur Genuka (Mobile Money ou carte).
 * 3. Le webhook, la page de retour et la tâche quotidienne appellent `reconcilePayment`, qui interroge Genuka.
 *    Seule la réponse de l'API Genuka fait foi : ni le contenu du webhook ni les paramètres de retour.
 * 4. La confirmation se fait une seule fois, dans une transaction qui verrouille la ligne du paiement.
 */

type StartResult = { ok: true; url: string } | { ok: false; message: string };

/** Une page Genuka expire au bout de 15 minutes : on réutilise une page encore ouverte au lieu d'en créer une autre. */
const REUSE_WINDOW_MS = 12 * 60 * 1000;
/** Devises qu'on sait convertir en FCFA pour Genuka : l'euro (parité fixe) et le FCFA lui-même. */
const PAYABLE_CURRENCIES = new Set(["EUR", "XAF", "XOF"]);

function returnUrl(paymentId: string) {
  return `${APP_URL}/paiement/retour?id=${paymentId}`;
}

async function openCheckout(input: {
  payment: typeof s.payments.$inferSelect;
  description: string;
  payer: { name: string; email: string };
}): Promise<StartResult> {
  try {
    const checkout = await createCheckout({
      amount: input.payment.amount,
      currency: input.payment.currency as "XAF" | "XOF",
      description: input.description,
      payerName: input.payer.name,
      payerEmail: input.payer.email,
      returnUrl: returnUrl(input.payment.id),
      cancelUrl: returnUrl(input.payment.id),
      metadata: { payment_id: input.payment.id },
    });
    await db
      .update(s.payments)
      .set({ providerRef: checkout.token, checkoutUrl: checkout.urls.checkout })
      .where(eq(s.payments.id, input.payment.id));
    return { ok: true, url: checkout.urls.checkout };
  } catch (error) {
    console.error("[paiement] création de la page Genuka impossible :", error instanceof Error ? error.message : error);
    await db
      .update(s.payments)
      .set({ status: "failed", rawPayload: { error: error instanceof GenukaError ? error.message : "checkout_failed" } })
      .where(eq(s.payments.id, input.payment.id));
    return { ok: false, message: "Le paiement est momentanément indisponible. Réessayez dans quelques minutes." };
  }
}

async function recentOpenPayment(where: ReturnType<typeof and>) {
  const [row] = await db
    .select()
    .from(s.payments)
    .where(and(where, eq(s.payments.status, "pending"), gte(s.payments.createdAt, new Date(Date.now() - REUSE_WINDOW_MS))))
    .orderBy(desc(s.payments.createdAt))
    .limit(1);
  return row?.checkoutUrl ? row.checkoutUrl : null;
}

export async function startSubscriptionPayment(
  user: { id: string; name: string; email: string },
  planCode: PaidPlanCode,
): Promise<StartResult> {
  if (!isGenukaConfigured()) return { ok: false, message: "Le paiement en ligne n'est pas encore disponible." };
  const [plan] = await db.select().from(s.plans).where(and(eq(s.plans.code, planCode), eq(s.plans.isActive, true))).limit(1);
  if (!plan) return { ok: false, message: "Formule introuvable." };

  const open = await recentOpenPayment(
    and(eq(s.payments.userId, user.id), eq(s.payments.kind, "subscription"), eq(s.payments.planId, plan.id)),
  );
  if (open) return { ok: true, url: open };

  const [payment] = await db
    .insert(s.payments)
    .values({
      userId: user.id,
      planId: plan.id,
      kind: "subscription",
      provider: "genuka",
      // Genuka encaisse en FCFA : le prix en euros est converti à la parité fixe.
      amount: toFcfa(planPriceEur(plan), "EUR"),
      currency: "XAF",
      status: "pending",
    })
    .returning();
  return openCheckout({ payment, description: `Taf Africa · formule ${plan.name} (30 jours)`, payer: user });
}

export async function startCommissionPayment(
  user: { id: string; name: string; email: string },
  commissionId: string,
): Promise<StartResult> {
  if (!isGenukaConfigured()) return { ok: false, message: "Le paiement en ligne n'est pas encore disponible." };
  if (!isUuid(commissionId)) return { ok: false, message: "Commission introuvable." };
  const [commission] = await db
    .select()
    .from(s.commissions)
    .where(and(eq(s.commissions.id, commissionId), eq(s.commissions.freelanceId, user.id)))
    .limit(1);
  if (!commission) return { ok: false, message: "Commission introuvable." };
  if (commission.status !== "due") return { ok: false, message: "Cette commission n'est plus à régler." };
  if (!PAYABLE_CURRENCIES.has(commission.currency)) {
    return { ok: false, message: "Cette devise ne peut pas être payée en ligne. Contactez l'équipe Taf Africa pour régler cette commission." };
  }

  const open = await recentOpenPayment(and(eq(s.payments.userId, user.id), eq(s.payments.commissionId, commission.id)));
  if (open) return { ok: true, url: open };

  const [payment] = await db
    .insert(s.payments)
    .values({
      userId: user.id,
      commissionId: commission.id,
      quoteId: commission.quoteId,
      kind: "commission",
      provider: "genuka",
      amount: toFcfa(commission.amount, commission.currency),
      currency: commission.currency === "XOF" ? "XOF" : "XAF",
      status: "pending",
    })
    .returning();
  return openCheckout({ payment, description: `Taf Africa · commission ${commission.number}`, payer: user });
}

export type PaymentOutcome = "succeeded" | "failed" | "pending";

/** Applique le paiement confirmé par Genuka. Idempotent : un second appel ne fait rien. */
async function confirmPayment(paymentId: string, checkout: GenukaCheckout) {
  await db.transaction(async (tx) => {
    const [payment] = await tx.select().from(s.payments).where(eq(s.payments.id, paymentId)).for("update");
    if (!payment || payment.status !== "pending") return;

    await tx
      .update(s.payments)
      .set({
        status: "succeeded",
        paidAt: new Date(),
        rawPayload: { checkout: checkout.token, status: checkout.status, payins: checkout.payins?.map((p) => p.track_id) ?? [] },
      })
      .where(eq(s.payments.id, payment.id));

    if (payment.kind === "subscription" && payment.planId) {
      const [plan] = await tx.select().from(s.plans).where(eq(s.plans.id, payment.planId));
      if (plan) await activateSubscription(tx, { userId: payment.userId, plan, paymentId: payment.id });
    }

    if (payment.kind === "commission" && payment.commissionId) {
      const [commission] = await tx
        .update(s.commissions)
        .set({ status: "paid", paidAt: new Date(), note: `Payée en ligne (Genuka Pay)` })
        .where(eq(s.commissions.id, payment.commissionId))
        .returning();
      if (commission) {
        await notify(tx, payment.userId, "commission", "Commission réglée", `Merci, la commission ${commission.number} est réglée.`, "/factures");
      }
    }
  });
}

/**
 * Demande à Genuka l'état réel du paiement et l'applique. Appelée par le webhook, la page de retour
 * et la tâche quotidienne : c'est le seul chemin qui valide un paiement.
 */
export async function reconcilePayment(paymentId: string): Promise<PaymentOutcome> {
  if (!isUuid(paymentId)) return "failed";
  const [payment] = await db.select().from(s.payments).where(eq(s.payments.id, paymentId)).limit(1);
  if (!payment) return "failed";
  if (payment.status === "succeeded") return "succeeded";
  if (payment.status !== "pending") return "failed";
  if (payment.provider !== "genuka" || !payment.providerRef) return "pending";

  const checkout = await getCheckout(payment.providerRef);
  // La page Genuka doit correspondre exactement à ce paiement.
  const matches =
    checkout.metadata?.payment_id === payment.id &&
    Number(checkout.amount) === payment.amount &&
    checkout.currency === payment.currency;
  if (!matches) {
    console.error(`[paiement] la page Genuka ne correspond pas au paiement ${payment.id}`);
    return "pending";
  }

  if (checkout.status === "SUCCESS") {
    await confirmPayment(payment.id, checkout);
    return "succeeded";
  }
  // Un échec laisse réessayer sur la même page tant qu'elle n'a pas expiré.
  const expired = new Date(checkout.expires_at).getTime() < Date.now();
  if (checkout.status === "EXPIRED" || checkout.status === "CANCELLED" || (checkout.status === "FAILED" && expired)) {
    await db
      .update(s.payments)
      .set({ status: "failed", rawPayload: { checkout: checkout.token, status: checkout.status } })
      .where(and(eq(s.payments.id, payment.id), eq(s.payments.status, "pending")));
    return "failed";
  }
  return "pending";
}

/** Rattrapage quotidien : un webhook perdu (Genuka abandonne après 3 essais) ne laisse pas un paiement en suspens. */
export async function reconcilePendingPayments(at = new Date()) {
  const rows = await db
    .select({ id: s.payments.id })
    .from(s.payments)
    .where(
      and(
        eq(s.payments.status, "pending"),
        eq(s.payments.provider, "genuka"),
        lte(s.payments.createdAt, new Date(at.getTime() - 60_000)),
        gte(s.payments.createdAt, new Date(at.getTime() - 7 * 86_400_000)),
      ),
    );
  const result = { succeeded: 0, failed: 0, pending: 0 };
  for (const row of rows) {
    try {
      result[await reconcilePayment(row.id)] += 1;
    } catch (error) {
      console.error(`[paiement] vérification impossible pour ${row.id} :`, error instanceof Error ? error.message : error);
      result.pending += 1;
    }
  }
  return result;
}

/** Paiement vu par son propriétaire (page de retour). */
export async function getPaymentForUser(paymentId: string, userId: string) {
  if (!isUuid(paymentId)) return undefined;
  const [row] = await db
    .select({ payment: s.payments, planName: s.plans.name, commissionNumber: s.commissions.number })
    .from(s.payments)
    .leftJoin(s.plans, eq(s.plans.id, s.payments.planId))
    .leftJoin(s.commissions, eq(s.commissions.id, s.payments.commissionId))
    .where(and(eq(s.payments.id, paymentId), eq(s.payments.userId, userId)))
    .limit(1);
  return row;
}
