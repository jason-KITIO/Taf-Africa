import "server-only";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import type {
  ClientProfile,
  Commission,
  Conversation,
  CreditEntry,
  Dispute,
  FreelanceProfile,
  Message,
  NotificationItem,
  Payment,
  Plan,
  PlanCode,
  Project,
  Quote,
  Report,
  Review,
  User,
} from "@/lib/types";

export { db, s };

/** Une transaction Drizzle, ou la base elle-même : les helpers acceptent les deux. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Db = typeof db | Tx;

export const DAY = 86_400_000;

export function iso(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function isoReq(value: Date | string | null | undefined): string {
  return iso(value) ?? new Date(0).toISOString();
}

export function daysFromNow(days: number) {
  return new Date(Date.now() + days * DAY);
}

export function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "element"
  );
}

export function shortId() {
  return randomUUID().slice(0, 4);
}

export function makeReferralCode(name: string) {
  return `${slugify(name).slice(0, 8) || "taf"}-${shortId()}`.toUpperCase();
}

/** Uuid valide ? Évite une erreur Postgres quand une URL contient un slug à la place d'un id. */
export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

// ---------- Textes des formules (non stockés en base) ----------

const PLAN_COPY: Record<string, { description: string; features: string[] }> = {
  pro: {
    description: "Pour les freelances qui répondent régulièrement à des appels d'offres.",
    features: ["80 crédits / 30 jours", "Coordonnées client visibles", "Offres premium", "Factures"],
  },
  pro_max: {
    description: "Pour aller plus vite avec un volume de réponses confortable.",
    features: ["200 crédits / 30 jours", "Coordonnées client visibles", "Offres premium", "Priorité de visibilité"],
  },
  agence: {
    description: "Pour les équipes qui gèrent plusieurs profils et plusieurs projets.",
    features: ["400 crédits / 30 jours", "Profils d'équipe", "Coordonnées client visibles", "Factures illimitées"],
  },
};

export const NO_PLAN: Plan = {
  code: "none",
  name: "Sans formule",
  priceCents: 0,
  priceXaf: 0,
  monthlyCredits: 0,
  canSeeClient: false,
  isFeatured: false,
  description: "Aucune formule active.",
  features: [],
};

// ---------- Conversions ligne -> type applicatif ----------

export function toUser(row: typeof s.user.$inferSelect): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    role: row.role,
    image: row.image ?? undefined,
    banned: row.banned,
    identityVerified: row.identityVerified,
    referralCode: row.referralCode ?? "",
    createdAt: isoReq(row.createdAt),
  };
}

export function toPlan(row: typeof s.plans.$inferSelect): Plan {
  const copy = PLAN_COPY[row.code] ?? { description: "", features: [] };
  return {
    code: row.code as PlanCode,
    name: row.name,
    priceCents: row.priceCents,
    priceXaf: row.priceXaf,
    monthlyCredits: row.monthlyCredits,
    canSeeClient: row.canSeeClient,
    isFeatured: row.isFeatured,
    ...copy,
  };
}

export function toClientProfile(row: typeof s.clientProfiles.$inferSelect): ClientProfile {
  return {
    userId: row.userId,
    companyName: row.companyName ?? "",
    city: row.city ?? "",
    country: row.country ?? "",
    phone: row.phone ?? undefined,
  };
}

export function toFreelanceProfile(
  row: typeof s.freelanceProfiles.$inferSelect,
  skills: string[],
): FreelanceProfile {
  return {
    userId: row.userId,
    slug: row.slug,
    title: row.title ?? "",
    bio: row.bio ?? "",
    city: row.city ?? "",
    country: row.country ?? "",
    phone: row.phone ?? undefined,
    languages: row.languages,
    dailyRate: row.dailyRate ?? 0,
    rateCurrency: row.rateCurrency,
    emailAlerts: row.emailAlerts,
    isPublic: row.isPublic,
    verified: row.verified,
    skills,
  };
}

export function toQuote(row: typeof s.quotes.$inferSelect): Quote {
  return {
    id: row.id,
    projectId: row.projectId,
    freelanceId: row.freelanceId,
    price: row.price,
    currency: row.currency,
    deliveryDays: row.deliveryDays,
    message: row.message,
    type: row.type,
    status: row.status,
    creditsSpent: row.creditsSpent,
    studiedAt: iso(row.studiedAt),
    completedAt: iso(row.completedAt),
    createdAt: isoReq(row.createdAt),
  };
}

export function toCommission(row: typeof s.commissions.$inferSelect): Commission {
  return {
    id: row.id,
    number: row.number,
    quoteId: row.quoteId,
    projectId: row.projectId,
    freelanceId: row.freelanceId,
    clientId: row.clientId,
    missionAmount: row.missionAmount,
    rate: row.rateBps / 10_000,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    dueAt: isoReq(row.dueAt),
    remindersSent: row.remindersSent,
    lastReminderAt: iso(row.lastReminderAt),
    paidAt: iso(row.paidAt),
    note: row.note ?? undefined,
    createdAt: isoReq(row.createdAt),
  };
}

export function toCreditEntry(row: typeof s.creditLedger.$inferSelect): CreditEntry {
  return {
    id: row.id,
    userId: row.userId,
    delta: row.delta,
    reason: row.reason,
    note: row.note ?? "",
    createdAt: isoReq(row.createdAt),
  };
}

export function toPayment(row: typeof s.payments.$inferSelect, planCode?: string): Payment {
  return {
    id: row.id,
    userId: row.userId,
    planCode: (planCode as Payment["planCode"]) ?? undefined,
    provider: row.provider === "stripe" ? "card" : row.provider,
    kind: row.kind,
    quoteId: row.quoteId ?? undefined,
    phone: row.phone ?? undefined,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    createdAt: isoReq(row.createdAt),
    paidAt: iso(row.paidAt),
  };
}

export function toConversation(row: typeof s.conversations.$inferSelect): Conversation {
  return {
    id: row.id,
    projectId: row.projectId,
    clientId: row.clientId,
    freelanceId: row.freelanceId,
    quoteId: row.quoteId ?? undefined,
    lastMessageAt: isoReq(row.lastMessageAt ?? row.createdAt),
    createdAt: isoReq(row.createdAt),
  };
}

export function toMessage(row: typeof s.messages.$inferSelect): Message {
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    body: row.body,
    containsContact: row.containsContact,
    readAt: iso(row.readAt),
    createdAt: isoReq(row.createdAt),
  };
}

export function toNotification(row: typeof s.notifications.$inferSelect): NotificationItem {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    title: row.title,
    body: row.body ?? "",
    url: row.url ?? "/tableau-de-bord",
    readAt: iso(row.readAt),
    createdAt: isoReq(row.createdAt),
  };
}

export function toReview(row: typeof s.reviews.$inferSelect): Review {
  return {
    id: row.id,
    quoteId: row.quoteId,
    projectId: row.projectId,
    clientId: row.clientId,
    freelanceId: row.freelanceId,
    rating: row.rating,
    comment: row.comment,
    createdAt: isoReq(row.createdAt),
  };
}

export function toDispute(row: typeof s.disputes.$inferSelect): Dispute {
  return {
    id: row.id,
    quoteId: row.quoteId,
    projectId: row.projectId,
    openedBy: row.openedBy,
    reason: row.reason,
    details: row.details ?? undefined,
    status: row.status,
    createdAt: isoReq(row.createdAt),
    resolvedAt: iso(row.resolvedAt),
  };
}

export function toReport(row: typeof s.reports.$inferSelect): Report {
  return {
    id: row.id,
    reporterId: row.reporterId,
    targetType: row.targetType,
    targetId: row.targetId,
    reason: row.reason,
    details: row.details ?? undefined,
    status: row.status,
    createdAt: isoReq(row.createdAt),
  };
}

// ---------- Projets : catégorie, compétences, pièces jointes ----------

/** Complète des lignes `projects` avec le slug de catégorie, les compétences et les pièces jointes. */
export async function hydrateProjects(
  rows: (typeof s.projects.$inferSelect)[],
  conn: Db = db,
): Promise<Project[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const categoryIds = [...new Set(rows.map((row) => row.categoryId))];
  const [cats, skillRows, files] = await Promise.all([
    conn.select({ id: s.categories.id, slug: s.categories.slug }).from(s.categories).where(inArray(s.categories.id, categoryIds)),
    conn
      .select({ projectId: s.projectSkills.projectId, name: s.skills.name })
      .from(s.projectSkills)
      .innerJoin(s.skills, eq(s.skills.id, s.projectSkills.skillId))
      .where(inArray(s.projectSkills.projectId, ids)),
    conn
      .select({ projectId: s.projectAttachments.projectId, fileName: s.projectAttachments.fileName, url: s.projectAttachments.url })
      .from(s.projectAttachments)
      .where(inArray(s.projectAttachments.projectId, ids)),
  ]);
  const catSlug = new Map(cats.map((cat) => [cat.id, cat.slug]));
  return rows.map((row) => ({
    id: row.id,
    clientId: row.clientId,
    slug: row.slug,
    title: row.title,
    description: row.description,
    categorySlug: catSlug.get(row.categoryId) ?? "",
    budgetMin: row.budgetMin ?? 0,
    budgetMax: row.budgetMax ?? 0,
    currency: row.currency,
    deadlineDays: row.deadlineDays ?? 0,
    skills: skillRows.filter((item) => item.projectId === row.id).map((item) => item.name),
    attachmentNames: files.filter((item) => item.projectId === row.id).map((item) => item.fileName),
    attachments: files
      .filter((item) => item.projectId === row.id)
      .map((item) => ({ name: item.fileName, url: item.url })),
    status: row.status,
    maxQuotes: row.maxQuotes,
    quotesCount: row.quotesCount,
    viewsCount: row.viewsCount,
    publishedAt: isoReq(row.publishedAt),
    closedAt: iso(row.closedAt),
    createdAt: isoReq(row.createdAt),
  }));
}

/** Complète des profils freelance avec leurs compétences. */
export async function hydrateFreelanceProfiles(
  rows: (typeof s.freelanceProfiles.$inferSelect)[],
  conn: Db = db,
): Promise<FreelanceProfile[]> {
  if (rows.length === 0) return [];
  const skillRows = await conn
    .select({ freelanceId: s.freelanceSkills.freelanceId, name: s.skills.name })
    .from(s.freelanceSkills)
    .innerJoin(s.skills, eq(s.skills.id, s.freelanceSkills.skillId))
    .where(inArray(s.freelanceSkills.freelanceId, rows.map((row) => row.userId)));
  return rows.map((row) =>
    toFreelanceProfile(
      row,
      skillRows.filter((item) => item.freelanceId === row.userId).map((item) => item.name),
    ),
  );
}

/** Ids des compétences, créées au besoin (les compétences sont saisies librement). */
export async function upsertSkills(names: string[], conn: Db = db) {
  const clean = [...new Set(names.map((name) => name.trim()).filter(Boolean))].slice(0, 30);
  if (clean.length === 0) return [];
  await conn
    .insert(s.skills)
    .values(clean.map((name) => ({ name, slug: slugify(name) })))
    .onConflictDoNothing();
  const rows = await conn.select({ id: s.skills.id, name: s.skills.name }).from(s.skills).where(inArray(s.skills.name, clean));
  return rows.map((row) => row.id);
}

// ---------- Notifications ----------

export async function notify(
  conn: Db,
  userId: string,
  type: NotificationItem["type"],
  title: string,
  body: string,
  url: string,
) {
  await conn.insert(s.notifications).values({ userId, type, title, body, url });
}

/** Numéro séquentiel lisible (FA-2026-000001), calculé dans la transaction appelante. */
export async function nextNumber(conn: Db, prefix: string, table: typeof s.invoices | typeof s.commissions) {
  const year = new Date().getFullYear();
  const rows = await conn.select({ number: table.number }).from(table);
  const max = rows
    .map((row) => row.number)
    .filter((number) => number.startsWith(`${prefix}-${year}-`))
    .map((number) => Number(number.split("-").pop()))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}-${year}-${String(max + 1).padStart(6, "0")}`;
}
