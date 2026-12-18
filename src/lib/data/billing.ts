import "server-only";
import { and, asc, desc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { formatDate } from "@/lib/format";
import type { ActionResult, Invoice, PaidPlanCode, Plan, Subscription } from "@/lib/types";
import {
  DAY,
  daysFromNow,
  db,
  isoReq,
  nextNumber,
  NO_PLAN,
  notify,
  s,
  toCreditEntry,
  toPayment,
  toPlan,
  type Db,
} from "./core";

export async function getPlans(): Promise<Plan[]> {
  const rows = await db.select().from(s.plans).where(eq(s.plans.isActive, true)).orderBy(asc(s.plans.sortOrder));
  return rows.map(toPlan);
}

export async function getSubscription(userId: string): Promise<Subscription | undefined> {
  const [row] = await db
    .select({ sub: s.subscriptions, code: s.plans.code })
    .from(s.subscriptions)
    .innerJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
    .where(and(eq(s.subscriptions.userId, userId), eq(s.subscriptions.status, "active")))
    .limit(1);
  if (!row) return undefined;
  return {
    id: row.sub.id,
    userId: row.sub.userId,
    planCode: row.code as PaidPlanCode,
    status: row.sub.status,
    currentPeriodStart: isoReq(row.sub.currentPeriodStart),
    currentPeriodEnd: isoReq(row.sub.currentPeriodEnd),
    cancelAtPeriodEnd: row.sub.cancelAtPeriodEnd,
  };
}

export async function getUserPlan(userId: string): Promise<Plan> {
  const [row] = await db
    .select({ plan: s.plans })
    .from(s.subscriptions)
    .innerJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
    .where(and(eq(s.subscriptions.userId, userId), eq(s.subscriptions.status, "active")))
    .limit(1);
  return row ? toPlan(row.plan) : NO_PLAN;
}

export async function canViewClientProfile(clientId: string) {
  return (await getUserPlan(clientId)).canSeeClient;
}

export async function getCreditBalance(userId: string, conn: Db = db): Promise<number> {
  const [row] = await conn
    .select({ total: sql<number>`coalesce(sum(${s.creditLedger.delta}), 0)::int` })
    .from(s.creditLedger)
    .where(eq(s.creditLedger.userId, userId));
  return row?.total ?? 0;
}

export async function getCreditEntries(userId: string) {
  const rows = await db
    .select()
    .from(s.creditLedger)
    .where(eq(s.creditLedger.userId, userId))
    .orderBy(desc(s.creditLedger.createdAt));
  return rows.map(toCreditEntry);
}

export async function getAllCreditEntries() {
  const rows = await db.select().from(s.creditLedger).orderBy(desc(s.creditLedger.createdAt)).limit(500);
  return rows.map(toCreditEntry);
}

/** Verrouille la ligne de l'utilisateur : les opérations sur ses crédits passent l'une après l'autre. */
export async function lockUser(conn: Db, userId: string) {
  await conn.select({ id: s.user.id }).from(s.user).where(eq(s.user.id, userId)).for("update");
}

/**
 * Active une formule payée. Appelée uniquement dans la transaction qui confirme le paiement
 * (voir payments.ts) : la formule n'existe jamais sans paiement réussi.
 */
export async function activateSubscription(
  tx: Db,
  input: { userId: string; plan: typeof s.plans.$inferSelect; paymentId: string },
) {
  const { userId, plan, paymentId } = input;
  await lockUser(tx, userId);
  const [current] = await tx
    .select()
    .from(s.subscriptions)
    .where(and(eq(s.subscriptions.userId, userId), eq(s.subscriptions.status, "active")))
    .limit(1);
  if (current && current.planId === plan.id && current.currentPeriodEnd.getTime() > Date.now()) {
    // Renouvellement avant la date de fin : les 30 jours s'ajoutent à la suite, les crédits restants sont gardés.
    const end = new Date(current.currentPeriodEnd.getTime() + 30 * DAY);
    await tx
      .update(s.subscriptions)
      .set({ currentPeriodEnd: end, cancelAtPeriodEnd: false })
      .where(eq(s.subscriptions.id, current.id));
    await tx.insert(s.creditLedger).values({
      userId,
      subscriptionId: current.id,
      delta: plan.monthlyCredits,
      reason: "plan_renewal",
      note: `Renouvellement ${plan.name}`,
    });
    await tx.update(s.payments).set({ subscriptionId: current.id }).where(eq(s.payments.id, paymentId));
    await tx.insert(s.invoices).values({ paymentId, number: await nextNumber(tx, "FA", s.invoices) });
    await notify(
      tx,
      userId,
      "subscription",
      "Formule renouvelée",
      `Paiement reçu. Votre formule ${plan.name} continue jusqu'au ${formatDate(end.toISOString())}, avec ${plan.monthlyCredits} crédits en plus.`,
      "/abonnements",
    );
    return;
  }
  await tx
    .update(s.subscriptions)
    .set({ status: "canceled", cancelAtPeriodEnd: true, canceledAt: new Date() })
    .where(and(eq(s.subscriptions.userId, userId), eq(s.subscriptions.status, "active")));
  const [subscription] = await tx
    .insert(s.subscriptions)
    .values({ userId, planId: plan.id, status: "active", currentPeriodStart: new Date(), currentPeriodEnd: daysFromNow(30) })
    .returning();
  const balance = await getCreditBalance(userId, tx);
  if (balance > 0) {
    await tx.insert(s.creditLedger).values({
      userId,
      subscriptionId: subscription.id,
      delta: -balance,
      reason: "expiry",
      note: "Crédits non utilisés expirés",
    });
  }
  await tx.insert(s.creditLedger).values({
    userId,
    subscriptionId: subscription.id,
    delta: plan.monthlyCredits,
    reason: "plan_renewal",
    note: `Activation ${plan.name}`,
  });
  await tx.update(s.payments).set({ subscriptionId: subscription.id }).where(eq(s.payments.id, paymentId));
  await tx.insert(s.invoices).values({ paymentId, number: await nextNumber(tx, "FA", s.invoices) });
  await notify(
    tx,
    userId,
    "subscription",
    "Abonnement activé",
    `Paiement reçu. Votre formule ${plan.name} est active avec ${plan.monthlyCredits} crédits.`,
    "/factures",
  );
}

export async function cancelSubscription(userId: string): Promise<ActionResult> {
  const rows = await db
    .update(s.subscriptions)
    .set({ cancelAtPeriodEnd: true })
    .where(and(eq(s.subscriptions.userId, userId), eq(s.subscriptions.status, "active")))
    .returning({ id: s.subscriptions.id });
  if (!rows.length) return { ok: false, message: "Aucun abonnement actif." };
  return { ok: true, message: "Résiliation programmée à la fin de la période." };
}

export const RENEWAL_REMINDER_TITLE = "Votre formule se termine bientôt";
const REMINDER_DAYS = 3;

/**
 * Rappel 3 jours avant la fin de la formule. Le Mobile Money ne permet pas de prélèvement automatique :
 * le freelance renouvelle en payant de nouveau. Un seul rappel par fin de période (repéré par sa notification).
 */
export async function sendRenewalReminders(at = new Date()) {
  const due = await db
    .select({ sub: s.subscriptions, plan: s.plans, email: s.user.email, name: s.user.name })
    .from(s.subscriptions)
    .innerJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
    .innerJoin(s.user, eq(s.user.id, s.subscriptions.userId))
    .where(
      and(
        eq(s.subscriptions.status, "active"),
        eq(s.subscriptions.cancelAtPeriodEnd, false),
        gt(s.subscriptions.currentPeriodEnd, at),
        lte(s.subscriptions.currentPeriodEnd, new Date(at.getTime() + REMINDER_DAYS * DAY)),
      ),
    );
  const sent: { email: string; name: string; planName: string; endsAt: string }[] = [];
  for (const { sub, plan, email, name } of due) {
    await db.transaction(async (tx) => {
      await lockUser(tx, sub.userId);
      const windowStart = new Date(sub.currentPeriodEnd.getTime() - (REMINDER_DAYS + 1) * DAY);
      const [already] = await tx
        .select({ id: s.notifications.id })
        .from(s.notifications)
        .where(
          and(
            eq(s.notifications.userId, sub.userId),
            eq(s.notifications.title, RENEWAL_REMINDER_TITLE),
            gte(s.notifications.createdAt, windowStart),
          ),
        )
        .limit(1);
      if (already) return;
      const endsAt = sub.currentPeriodEnd.toISOString();
      await notify(
        tx,
        sub.userId,
        "subscription",
        RENEWAL_REMINDER_TITLE,
        `Votre formule ${plan.name} se termine le ${formatDate(endsAt)}. Renouvelez-la pour garder vos crédits et continuer à envoyer des offres.`,
        "/abonnements",
      );
      sent.push({ email, name, planName: plan.name, endsAt });
    });
  }
  return sent;
}

/** Fin de période : sans nouveau paiement, la formule prend fin et les crédits restants expirent. Rien n'est renouvelé gratuitement. */
export async function expireSubscriptions(at = new Date()) {
  const due = await db
    .select({ sub: s.subscriptions, plan: s.plans, email: s.user.email, name: s.user.name })
    .from(s.subscriptions)
    .innerJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
    .innerJoin(s.user, eq(s.user.id, s.subscriptions.userId))
    .where(and(eq(s.subscriptions.status, "active"), lte(s.subscriptions.currentPeriodEnd, at)));
  const expired: { email: string; name: string; planName: string; notify: boolean }[] = [];
  for (const { sub, plan, email, name } of due) {
    await db.transaction(async (tx) => {
      await lockUser(tx, sub.userId);
      // Relecture sous verrou : un paiement a pu prolonger la formule entre-temps.
      const [fresh] = await tx
        .select({ end: s.subscriptions.currentPeriodEnd, status: s.subscriptions.status })
        .from(s.subscriptions)
        .where(eq(s.subscriptions.id, sub.id));
      if (!fresh || fresh.status !== "active" || fresh.end.getTime() > at.getTime()) return;
      const balance = await getCreditBalance(sub.userId, tx);
      if (balance > 0) {
        await tx.insert(s.creditLedger).values({
          userId: sub.userId,
          subscriptionId: sub.id,
          delta: -balance,
          reason: "expiry",
          note: "Fin de la formule",
        });
      }
      await tx.update(s.subscriptions).set({ status: "expired" }).where(eq(s.subscriptions.id, sub.id));
      await notify(
        tx,
        sub.userId,
        "subscription",
        "Formule terminée",
        `Votre formule ${plan.name} a pris fin. Choisissez une formule pour retrouver des crédits.`,
        "/abonnements",
      );
      expired.push({ email, name, planName: plan.name, notify: !sub.cancelAtPeriodEnd });
    });
  }
  return expired;
}

export async function adjustCredits(userId: string, delta: number, note: string): Promise<ActionResult> {
  const [user] = await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.id, userId)).limit(1);
  if (!user) return { ok: false, message: "Utilisateur introuvable." };
  await db.insert(s.creditLedger).values({ userId, delta, reason: "admin_adjustment", note });
  return { ok: true, message: "Solde ajusté." };
}

export async function getPaymentsForUser(userId: string) {
  const rows = await db
    .select({ payment: s.payments, code: s.plans.code })
    .from(s.payments)
    .leftJoin(s.subscriptions, eq(s.subscriptions.id, s.payments.subscriptionId))
    .leftJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
    .where(eq(s.payments.userId, userId))
    .orderBy(desc(s.payments.createdAt));
  return rows.map((row) => toPayment(row.payment, row.code ?? undefined));
}

export async function getAllPayments() {
  const rows = await db
    .select({ payment: s.payments, code: s.plans.code })
    .from(s.payments)
    .leftJoin(s.subscriptions, eq(s.subscriptions.id, s.payments.subscriptionId))
    .leftJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
    .orderBy(desc(s.payments.createdAt))
    .limit(500);
  return rows.map((row) => toPayment(row.payment, row.code ?? undefined));
}

export async function getInvoicesForUser(userId: string): Promise<Invoice[]> {
  const rows = await db
    .select({ invoice: s.invoices, amount: s.payments.amount, currency: s.payments.currency })
    .from(s.invoices)
    .innerJoin(s.payments, eq(s.payments.id, s.invoices.paymentId))
    .where(eq(s.payments.userId, userId))
    .orderBy(desc(s.invoices.issuedAt));
  return rows.map((row) => ({
    id: row.invoice.id,
    paymentId: row.invoice.paymentId,
    number: row.invoice.number,
    amount: row.amount,
    currency: row.currency,
    issuedAt: isoReq(row.invoice.issuedAt),
  }));
}

/** Solde de crédits de chaque utilisateur, en une requête. */
export async function getCreditBalances(): Promise<Map<string, number>> {
  const rows = await db
    .select({ userId: s.creditLedger.userId, total: sql<number>`sum(${s.creditLedger.delta})::int` })
    .from(s.creditLedger)
    .groupBy(s.creditLedger.userId);
  return new Map(rows.map((row) => [row.userId, row.total]));
}
