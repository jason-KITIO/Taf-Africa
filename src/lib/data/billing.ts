import "server-only";
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import type { ActionResult, Invoice, PaidPlanCode, PaymentProvider, Plan, Subscription } from "@/lib/types";
import {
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
 * Active une formule. Le paiement réel n'est pas encore branché (phase paiement à venir) :
 * l'abonnement s'active et une facture est émise, comme avant.
 */
export async function subscribeUser(input: {
  userId: string;
  planCode: PaidPlanCode;
  provider: PaymentProvider;
  phone?: string;
}): Promise<ActionResult> {
  return db.transaction(async (tx) => {
    const [plan] = await tx.select().from(s.plans).where(eq(s.plans.code, input.planCode)).limit(1);
    if (!plan) return { ok: false, message: "Formule introuvable." };
    await lockUser(tx, input.userId);
    await tx
      .update(s.subscriptions)
      .set({ status: "canceled", cancelAtPeriodEnd: true, canceledAt: new Date() })
      .where(and(eq(s.subscriptions.userId, input.userId), eq(s.subscriptions.status, "active")));
    const [subscription] = await tx
      .insert(s.subscriptions)
      .values({
        userId: input.userId,
        planId: plan.id,
        status: "active",
        currentPeriodStart: new Date(),
        currentPeriodEnd: daysFromNow(30),
      })
      .returning();
    const balance = await getCreditBalance(input.userId, tx);
    if (balance > 0) {
      await tx.insert(s.creditLedger).values({
        userId: input.userId,
        subscriptionId: subscription.id,
        delta: -balance,
        reason: "expiry",
        note: "Crédits non utilisés expirés",
      });
    }
    await tx.insert(s.creditLedger).values({
      userId: input.userId,
      subscriptionId: subscription.id,
      delta: plan.monthlyCredits,
      reason: "plan_renewal",
      note: `Activation ${plan.name}`,
    });
    const [payment] = await tx
      .insert(s.payments)
      .values({
        userId: input.userId,
        subscriptionId: subscription.id,
        kind: "subscription",
        provider: input.provider,
        phone: input.phone,
        amount: plan.priceXaf,
        currency: "XAF",
        status: "succeeded",
        paidAt: new Date(),
      })
      .returning();
    await tx.insert(s.invoices).values({ paymentId: payment.id, number: await nextNumber(tx, "FA", s.invoices) });
    await notify(
      tx,
      input.userId,
      "subscription",
      "Abonnement activé",
      `Votre formule ${plan.name} est active avec ${plan.monthlyCredits} crédits.`,
      "/factures",
    );
    return { ok: true, message: `Formule ${plan.name} activée. ${plan.monthlyCredits} crédits ajoutés.` };
  });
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

/** Fin de période : expire les abonnements résiliés, renouvelle les autres (crédits remis à zéro puis rechargés). */
export async function renewSubscriptions(at = new Date()) {
  const due = await db
    .select({ sub: s.subscriptions, plan: s.plans })
    .from(s.subscriptions)
    .innerJoin(s.plans, eq(s.plans.id, s.subscriptions.planId))
    .where(and(eq(s.subscriptions.status, "active"), lte(s.subscriptions.currentPeriodEnd, at)));
  let renewed = 0;
  for (const { sub, plan } of due) {
    await db.transaction(async (tx) => {
      await lockUser(tx, sub.userId);
      // L'idempotence tient à la fin de période : un second passage ne retrouve plus la ligne.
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
          note: "Fin de période",
        });
      }
      if (sub.cancelAtPeriodEnd) {
        await tx.update(s.subscriptions).set({ status: "expired" }).where(eq(s.subscriptions.id, sub.id));
        await notify(tx, sub.userId, "subscription", "Abonnement terminé", `Votre formule ${plan.name} a pris fin.`, "/abonnements");
        return;
      }
      await tx.insert(s.creditLedger).values({
        userId: sub.userId,
        subscriptionId: sub.id,
        delta: plan.monthlyCredits,
        reason: "plan_renewal",
        note: `Renouvellement ${plan.name}`,
      });
      await tx
        .update(s.subscriptions)
        .set({ currentPeriodStart: at, currentPeriodEnd: new Date(at.getTime() + 30 * 86_400_000) })
        .where(eq(s.subscriptions.id, sub.id));
      renewed += 1;
    });
  }
  return renewed;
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
