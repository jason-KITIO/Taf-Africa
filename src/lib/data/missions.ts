import "server-only";
import { formatMoney } from "@/lib/format";
import { and, desc, eq, inArray, lte, or, sql, TransactionRollbackError } from "drizzle-orm";
import type { ActionResult, CommissionStatus, DisputeStatus, QuoteType } from "@/lib/types";
import { lockUser, getCreditBalance } from "./billing";
import { isAdmin } from "./users";
import {
  DAY,
  daysFromNow,
  db,
  nextNumber,
  notify,
  s,
  toCommission,
  toDispute,
  toQuote,
  toReview,
} from "./core";

/** Taux de commission en points de base : 400 = 4 %. */
export const COMMISSION_RATE_BPS = 400;
export const COMMISSION_RATE = COMMISSION_RATE_BPS / 10_000;
/** Délai de règlement de la commission après la fin de la mission. */
export const COMMISSION_DELAY_DAYS = 7;
const REMINDER_INTERVAL_DAYS = 7;
const MAX_REMINDERS = 4;
const PREMIUM_LIMIT = 4;
const QUOTE_COST: Record<QuoteType, number> = { simple: 1, premium: 15 };

// ---------- Offres ----------

export async function getQuoteById(id: string) {
  const [row] = await db.select().from(s.quotes).where(eq(s.quotes.id, id)).limit(1);
  return row ? toQuote(row) : undefined;
}

export async function getQuotesForFreelance(userId: string) {
  const rows = await db.select().from(s.quotes).where(eq(s.quotes.freelanceId, userId)).orderBy(desc(s.quotes.createdAt));
  return rows.map(toQuote);
}

export async function getQuotesForClient(userId: string) {
  const rows = await db
    .select({ quote: s.quotes })
    .from(s.quotes)
    .innerJoin(s.projects, eq(s.projects.id, s.quotes.projectId))
    .where(eq(s.projects.clientId, userId))
    .orderBy(desc(s.quotes.createdAt));
  return rows.map((row) => toQuote(row.quote));
}

/** Offres acceptées où l'utilisateur est client ou freelance : les « missions ». */
export async function getMissionsForUser(userId: string) {
  const rows = await db
    .select({ quote: s.quotes })
    .from(s.quotes)
    .innerJoin(s.projects, eq(s.projects.id, s.quotes.projectId))
    .where(and(eq(s.quotes.status, "accepted"), or(eq(s.projects.clientId, userId), eq(s.quotes.freelanceId, userId))))
    .orderBy(desc(s.quotes.createdAt));
  return rows.map((row) => toQuote(row.quote));
}

/**
 * Envoi d'une offre. Tout se passe dans une transaction :
 * place réservée sur le projet (plafond), crédits verrouillés puis débités, conversation ouverte.
 */
export async function submitQuote(input: {
  freelanceId: string;
  projectId: string;
  price: number;
  deliveryDays: number;
  message: string;
  type: QuoteType;
}): Promise<ActionResult> {
  const cost = QUOTE_COST[input.type];
  try {
    return await db.transaction(async (tx) => {
      const [project] = await tx.select().from(s.projects).where(eq(s.projects.id, input.projectId)).limit(1);
      if (!project || project.status !== "open") return { ok: false, message: "Ce projet n'accepte plus d'offres." };

      const [existing] = await tx
        .select({ id: s.quotes.id })
        .from(s.quotes)
        .where(and(eq(s.quotes.projectId, input.projectId), eq(s.quotes.freelanceId, input.freelanceId)))
        .limit(1);
      if (existing) return { ok: false, message: "Vous avez déjà envoyé une offre sur ce projet." };

      // Réserve une place : la condition sur quotes_count empêche de dépasser le plafond, même en concurrence.
      const reserved = await tx
        .update(s.projects)
        .set({ quotesCount: sql`${s.projects.quotesCount} + 1` })
        .where(and(eq(s.projects.id, project.id), sql`${s.projects.quotesCount} < ${s.projects.maxQuotes}`))
        .returning({ id: s.projects.id });
      if (!reserved.length) return { ok: false, message: "Ce projet a reçu le nombre maximum d'offres." };

      if (input.type === "premium") {
        const [premium] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(s.quotes)
          .where(and(eq(s.quotes.projectId, project.id), eq(s.quotes.type, "premium")));
        if ((premium?.n ?? 0) >= PREMIUM_LIMIT) {
          tx.rollback();
        }
      }

      await lockUser(tx, input.freelanceId);
      const balance = await getCreditBalance(input.freelanceId, tx);
      if (balance < cost) tx.rollback();

      const [quote] = await tx
        .insert(s.quotes)
        .values({
          projectId: project.id,
          freelanceId: input.freelanceId,
          price: input.price,
          currency: project.currency,
          deliveryDays: input.deliveryDays,
          message: input.message.trim(),
          type: input.type,
          status: "sent",
          creditsSpent: cost,
        })
        .returning();
      await tx.insert(s.creditLedger).values({
        userId: input.freelanceId,
        quoteId: quote.id,
        delta: -cost,
        reason: "quote_sent",
        note: `Offre ${input.type} · ${project.title}`,
        idempotencyKey: `quote:${quote.id}`,
      });

      const [conversation] = await tx
        .insert(s.conversations)
        .values({
          projectId: project.id,
          clientId: project.clientId,
          freelanceId: input.freelanceId,
          quoteId: quote.id,
          lastMessageAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: s.conversations.id });
      if (conversation) {
        await tx.insert(s.messages).values({
          conversationId: conversation.id,
          senderId: input.freelanceId,
          body: input.message.trim(),
        });
      }

      const [freelancer] = await tx.select({ name: s.user.name }).from(s.user).where(eq(s.user.id, input.freelanceId));
      await notify(
        tx,
        project.clientId,
        "new_quote",
        "Nouvelle offre reçue",
        `${freelancer?.name ?? "Un freelance"} a envoyé une offre ${input.type}.`,
        "/offres",
      );
      return { ok: true, message: "Offre envoyée. La conversation avec le client est ouverte." };
    });
  } catch (error) {
    // tx.rollback() lève une erreur : on la traduit selon la règle qui a échoué.
    if (error instanceof TransactionRollbackError) {
      if (input.type === "premium") {
        const [premium] = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(s.quotes)
          .where(and(eq(s.quotes.projectId, input.projectId), eq(s.quotes.type, "premium")));
        if ((premium?.n ?? 0) >= PREMIUM_LIMIT) {
          return { ok: false, message: `Cette mission a atteint la limite de ${PREMIUM_LIMIT} offres premium.` };
        }
      }
      return { ok: false, message: `Crédits insuffisants : ${cost} nécessaire${cost > 1 ? "s" : ""}.` };
    }
    if (isUniqueViolation(error)) return { ok: false, message: "Vous avez déjà envoyé une offre sur ce projet." };
    throw error;
  }
}

function isUniqueViolation(error: unknown) {
  const code = (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}

async function clientQuote(clientId: string, quoteId: string) {
  const [row] = await db
    .select({ quote: s.quotes, project: s.projects })
    .from(s.quotes)
    .innerJoin(s.projects, eq(s.projects.id, s.quotes.projectId))
    .where(eq(s.quotes.id, quoteId))
    .limit(1);
  if (!row || row.project.clientId !== clientId) return null;
  return row;
}

export async function markQuoteStudied(clientId: string, quoteId: string): Promise<ActionResult> {
  const row = await clientQuote(clientId, quoteId);
  if (!row) return { ok: false, message: "Action non autorisée." };
  if (row.quote.status !== "sent") return { ok: true, message: "Offre déjà étudiée." };
  await db.transaction(async (tx) => {
    await tx.update(s.quotes).set({ status: "studied", studiedAt: new Date() }).where(eq(s.quotes.id, quoteId));
    await notify(
      tx,
      row.quote.freelanceId,
      "quote_studied",
      "Offre étudiée",
      `Le client a lu votre offre pour « ${row.project.title} ».`,
      "/offres",
    );
  });
  return { ok: true, message: "Offre marquée comme étudiée." };
}

export async function acceptQuote(clientId: string, quoteId: string): Promise<ActionResult> {
  const row = await clientQuote(clientId, quoteId);
  if (!row) return { ok: false, message: "Action non autorisée." };
  if (row.project.status !== "open") return { ok: false, message: "Ce projet est déjà attribué ou fermé." };
  // Le projet passe à « attribué » seulement s'il est encore ouvert : deux acceptations simultanées n'en gardent qu'une.
  const accepted = await db.transaction(async (tx) => {
    const [awarded] = await tx
      .update(s.projects)
      .set({ status: "awarded", closedAt: new Date() })
      .where(and(eq(s.projects.id, row.project.id), eq(s.projects.status, "open")))
      .returning({ id: s.projects.id });
    if (!awarded) return false;
    await tx.update(s.quotes).set({ status: "accepted" }).where(eq(s.quotes.id, quoteId));
    await notify(
      tx,
      row.quote.freelanceId,
      "quote_accepted",
      "Offre acceptée",
      `Votre offre pour « ${row.project.title} » a été acceptée. Les coordonnées du client vous ont été envoyées par e-mail.`,
      "/offres",
    );
    return true;
  });
  if (!accepted) return { ok: false, message: "Ce projet est déjà attribué ou fermé." };
  return { ok: true, message: "Offre acceptée. Vous et le freelance avez reçu vos coordonnées par e-mail." };
}

/** Coordonnées des deux parties d'une offre acceptée, pour l'e-mail de mise en relation. */
export async function getMissionContacts(quoteId: string) {
  const [row] = await db
    .select({ quote: s.quotes, project: s.projects })
    .from(s.quotes)
    .innerJoin(s.projects, eq(s.projects.id, s.quotes.projectId))
    .where(and(eq(s.quotes.id, quoteId), eq(s.quotes.status, "accepted")))
    .limit(1);
  if (!row) return null;
  const [people, clientProfile, freelanceProfile] = await Promise.all([
    db
      .select({ id: s.user.id, name: s.user.name, email: s.user.email })
      .from(s.user)
      .where(inArray(s.user.id, [row.project.clientId, row.quote.freelanceId])),
    db.select().from(s.clientProfiles).where(eq(s.clientProfiles.userId, row.project.clientId)).limit(1),
    db.select().from(s.freelanceProfiles).where(eq(s.freelanceProfiles.userId, row.quote.freelanceId)).limit(1),
  ]);
  const client = people.find((p) => p.id === row.project.clientId);
  const freelance = people.find((p) => p.id === row.quote.freelanceId);
  if (!client || !freelance) return null;
  const cp = clientProfile[0];
  const fp = freelanceProfile[0];
  return {
    projectTitle: row.project.title,
    price: row.quote.price,
    currency: row.quote.currency,
    deliveryDays: row.quote.deliveryDays,
    client: { name: client.name, email: client.email, phone: cp?.phone, company: cp?.companyName, city: cp?.city, country: cp?.country },
    freelance: { name: freelance.name, email: freelance.email, phone: fp?.phone, city: fp?.city, country: fp?.country },
  };
}

// ---------- Fin de mission et commission ----------

/**
 * Le client déclare la mission terminée. Il a payé le freelance directement :
 * Taf Africa constate la fin de mission et demande au freelance sa commission de 4 %.
 */
export async function completeMission(clientId: string, quoteId: string): Promise<ActionResult> {
  const row = await clientQuote(clientId, quoteId);
  if (!row) return { ok: false, message: "Action non autorisée." };
  const { quote, project } = row;
  if (quote.status !== "accepted") return { ok: false, message: "Seule une offre acceptée peut être terminée." };
  if (quote.completedAt) return { ok: false, message: "Cette mission est déjà terminée." };
  const [openDispute] = await db
    .select({ id: s.disputes.id })
    .from(s.disputes)
    .where(and(eq(s.disputes.quoteId, quoteId), eq(s.disputes.status, "open")))
    .limit(1);
  if (openDispute) return { ok: false, message: "Un litige est en cours sur cette mission. Attendez sa résolution." };

  const amount = Math.round((quote.price * COMMISSION_RATE_BPS) / 10_000);
  try {
    await db.transaction(async (tx) => {
      const done = await tx
        .update(s.quotes)
        .set({ completedAt: new Date() })
        .where(and(eq(s.quotes.id, quoteId), sql`${s.quotes.completedAt} is null`))
        .returning({ id: s.quotes.id });
      if (!done.length) tx.rollback();
      await tx.insert(s.commissions).values({
        number: await nextNumber(tx, "COM", s.commissions),
        quoteId,
        projectId: project.id,
        freelanceId: quote.freelanceId,
        clientId,
        missionAmount: quote.price,
        rateBps: COMMISSION_RATE_BPS,
        amount,
        currency: quote.currency,
        status: "due",
        dueAt: daysFromNow(COMMISSION_DELAY_DAYS),
      });
      await notify(
        tx,
        quote.freelanceId,
        "commission",
        "Mission terminée",
        `Le client a clôturé « ${project.title} ». Commission Taf Africa de ${formatMoney(amount, quote.currency)} à régler sous ${COMMISSION_DELAY_DAYS} jours.`,
        "/factures",
      );
      await notify(tx, clientId, "review", "Mission terminée", "Laissez un avis au freelance pour aider les autres clients.", "/avis");
    });
  } catch (error) {
    if (error instanceof TransactionRollbackError) {
      return { ok: false, message: "Cette mission est déjà terminée." };
    }
    throw error;
  }
  return { ok: true, message: "Mission terminée. Vous pouvez maintenant laisser un avis." };
}

export async function getCommissionsForFreelance(freelanceId: string) {
  const rows = await db
    .select()
    .from(s.commissions)
    .where(eq(s.commissions.freelanceId, freelanceId))
    .orderBy(desc(s.commissions.createdAt));
  return rows.map(toCommission);
}

export async function getCommissionsForQuotes(quoteIds: string[]) {
  if (quoteIds.length === 0) return new Map<string, ReturnType<typeof toCommission>>();
  const rows = await db.select().from(s.commissions).where(inArray(s.commissions.quoteId, quoteIds));
  return new Map(rows.map((row) => [row.quoteId, toCommission(row)]));
}

export async function getAllCommissions() {
  const rows = await db.select().from(s.commissions).orderBy(desc(s.commissions.createdAt));
  return rows.map(toCommission);
}

export async function setCommissionStatus(
  adminId: string,
  commissionId: string,
  status: CommissionStatus,
  note?: string,
): Promise<ActionResult> {
  return db.transaction(async (tx) => {
    if (!(await isAdmin(tx, adminId))) return { ok: false, message: "Action réservée aux administrateurs." };
    const [commission] = await tx
      .update(s.commissions)
      .set({
        status,
        paidAt: status === "paid" ? new Date() : null,
        ...(note?.trim() ? { note: note.trim() } : {}),
      })
      .where(eq(s.commissions.id, commissionId))
      .returning();
    if (!commission) return { ok: false, message: "Commission introuvable." };
    if (status !== "due") {
      await notify(
        tx,
        commission.freelanceId,
        "commission",
        status === "paid" ? "Commission réglée" : "Commission annulée",
        status === "paid"
          ? `Merci, la commission ${commission.number} est réglée.`
          : `La commission ${commission.number} a été annulée par Taf Africa.`,
        "/factures",
      );
    }
    return { ok: true, message: "Commission mise à jour." };
  });
}

/**
 * Rappels des commissions impayées : uniquement des rappels, aucun blocage du compte.
 * Le premier à l'échéance, puis tous les 7 jours, 4 au maximum. Renvoie les rappels envoyés,
 * pour que l'appelant puisse aussi prévenir par e-mail.
 */
export async function sendCommissionReminders(at = new Date()) {
  const candidates = await db
    .select({ commission: s.commissions, title: s.projects.title, email: s.user.email, name: s.user.name })
    .from(s.commissions)
    .innerJoin(s.projects, eq(s.projects.id, s.commissions.projectId))
    .innerJoin(s.user, eq(s.user.id, s.commissions.freelanceId))
    .where(
      and(
        eq(s.commissions.status, "due"),
        lte(s.commissions.dueAt, at),
        sql`${s.commissions.remindersSent} < ${MAX_REMINDERS}`,
        or(
          sql`${s.commissions.lastReminderAt} is null`,
          lte(s.commissions.lastReminderAt, new Date(at.getTime() - REMINDER_INTERVAL_DAYS * DAY)),
        ),
      ),
    );
  const sent: { email: string; name: string; number: string; amount: number; currency: string; projectTitle: string }[] = [];
  for (const { commission, title, email, name } of candidates) {
    await db.transaction(async (tx) => {
      // La condition sur reminders_sent évite un double rappel si deux tâches tournent en même temps.
      const updated = await tx
        .update(s.commissions)
        .set({ remindersSent: sql`${s.commissions.remindersSent} + 1`, lastReminderAt: at })
        .where(and(eq(s.commissions.id, commission.id), eq(s.commissions.remindersSent, commission.remindersSent)))
        .returning({ id: s.commissions.id });
      if (!updated.length) return;
      await notify(
        tx,
        commission.freelanceId,
        "commission",
        "Rappel : commission à régler",
        `${formatMoney(commission.amount, commission.currency)} restent dus pour « ${title} » (${commission.number}).`,
        "/factures",
      );
      sent.push({ email, name, number: commission.number, amount: commission.amount, currency: commission.currency, projectTitle: title });
    });
  }
  return sent;
}

// ---------- Avis ----------

export async function getReviewsForUser(userId: string, role: "client" | "freelance" | "admin") {
  const rows = await db
    .select()
    .from(s.reviews)
    .where(role === "freelance" ? eq(s.reviews.freelanceId, userId) : eq(s.reviews.clientId, userId))
    .orderBy(desc(s.reviews.createdAt));
  return rows.map(toReview);
}

/** Missions terminées du client qui n'ont pas encore d'avis. */
export async function getMissionsToReview(clientId: string) {
  const rows = await db
    .select({ quote: s.quotes })
    .from(s.quotes)
    .innerJoin(s.projects, eq(s.projects.id, s.quotes.projectId))
    .leftJoin(s.reviews, eq(s.reviews.quoteId, s.quotes.id))
    .where(
      and(
        eq(s.projects.clientId, clientId),
        eq(s.quotes.status, "accepted"),
        sql`${s.quotes.completedAt} is not null`,
        sql`${s.reviews.id} is null`,
      ),
    );
  return rows.map((row) => toQuote(row.quote));
}

export async function submitReview(clientId: string, quoteId: string, rating: number, comment: string): Promise<ActionResult> {
  const row = await clientQuote(clientId, quoteId);
  if (!row) return { ok: false, message: "Action non autorisée." };
  if (!row.quote.completedAt) return { ok: false, message: "Terminez d'abord la mission pour laisser un avis." };
  const validRating = Math.min(5, Math.max(1, Math.round(rating)));
  try {
    await db.transaction(async (tx) => {
      await tx.insert(s.reviews).values({
        quoteId,
        projectId: row.project.id,
        clientId,
        freelanceId: row.quote.freelanceId,
        rating: validRating,
        comment: comment.trim(),
      });
      await notify(
        tx,
        row.quote.freelanceId,
        "review",
        "Nouvel avis",
        `Un client vous a attribué ${validRating}/5 sur « ${row.project.title} ».`,
        "/avis",
      );
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, message: "Vous avez déjà laissé un avis sur cette mission." };
    throw error;
  }
  return { ok: true, message: "Merci, votre avis est publié." };
}

// ---------- Litiges ----------

export async function openDispute(actorId: string, quoteId: string, reason: string, details?: string): Promise<ActionResult> {
  const [row] = await db
    .select({ quote: s.quotes, project: s.projects })
    .from(s.quotes)
    .innerJoin(s.projects, eq(s.projects.id, s.quotes.projectId))
    .where(eq(s.quotes.id, quoteId))
    .limit(1);
  if (!row || (row.project.clientId !== actorId && row.quote.freelanceId !== actorId)) {
    return { ok: false, message: "Action non autorisée." };
  }
  return db.transaction(async (tx) => {
    const [open] = await tx
      .select({ id: s.disputes.id })
      .from(s.disputes)
      .where(and(eq(s.disputes.quoteId, quoteId), eq(s.disputes.status, "open")))
      .limit(1);
    if (open) return { ok: false, message: "Un litige est déjà ouvert sur cette mission." };
    await tx.insert(s.disputes).values({
      quoteId,
      projectId: row.project.id,
      openedBy: actorId,
      reason: reason.trim(),
      details: details?.trim(),
      status: "open",
    });
    const admins = await tx.select({ id: s.user.id }).from(s.user).where(eq(s.user.role, "admin"));
    for (const admin of admins) {
      await notify(tx, admin.id, "dispute", "Litige ouvert", `${reason.trim()} · ${row.project.title}`, "/admin/disputes");
    }
    return { ok: true, message: "Litige transmis à la modération." };
  });
}

export async function getDisputesForUser(userId: string) {
  const rows = await db
    .select({ dispute: s.disputes })
    .from(s.disputes)
    .innerJoin(s.quotes, eq(s.quotes.id, s.disputes.quoteId))
    .innerJoin(s.projects, eq(s.projects.id, s.disputes.projectId))
    .where(or(eq(s.disputes.openedBy, userId), eq(s.quotes.freelanceId, userId), eq(s.projects.clientId, userId)))
    .orderBy(desc(s.disputes.createdAt));
  return rows.map((row) => toDispute(row.dispute));
}

export async function getAllDisputes() {
  const rows = await db.select().from(s.disputes).orderBy(desc(s.disputes.createdAt));
  return rows.map(toDispute);
}

export async function resolveDispute(adminId: string, disputeId: string, status: DisputeStatus): Promise<ActionResult> {
  return db.transaction(async (tx) => {
    if (!(await isAdmin(tx, adminId))) return { ok: false, message: "Action réservée aux administrateurs." };
    const [dispute] = await tx
      .update(s.disputes)
      .set({ status, resolvedAt: new Date() })
      .where(eq(s.disputes.id, disputeId))
      .returning();
    if (!dispute) return { ok: false, message: "Litige introuvable." };
    const label: Record<DisputeStatus, string> = {
      open: "rouvert",
      reviewing: "en cours d'examen",
      resolved: "résolu",
      rejected: "rejeté",
    };
    await notify(tx, dispute.openedBy, "dispute", "Litige traité", `Votre litige a été ${label[status]}.`, "/litiges");
    return { ok: true, message: "Litige traité." };
  });
}

export async function getPremiumQuoteCount(projectId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.quotes)
    .where(and(eq(s.quotes.projectId, projectId), eq(s.quotes.type, "premium")));
  return row?.n ?? 0;
}
