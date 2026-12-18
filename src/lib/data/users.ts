import "server-only";
import { and, asc, desc, eq, ilike, inArray, ne, sql } from "drizzle-orm";
import type { ActionResult, ClientProfile, FreelanceProfile, PortfolioItem, Role, User } from "@/lib/types";
import {
  db,
  hydrateFreelanceProfiles,
  isoReq,
  notify,
  s,
  shortId,
  slugify,
  toClientProfile,
  toReview,
  toUser,
  upsertSkills,
  type Db,
} from "./core";

export async function findUserById(id: string): Promise<User | undefined> {
  const [row] = await db.select().from(s.user).where(eq(s.user.id, id)).limit(1);
  return row ? toUser(row) : undefined;
}

export async function findUserByEmail(email: string): Promise<User | undefined> {
  const [row] = await db
    .select()
    .from(s.user)
    .where(eq(s.user.email, email.trim().toLowerCase()))
    .limit(1);
  return row ? toUser(row) : undefined;
}

/** Utilisateurs par id, pour afficher des noms dans une liste sans requête par ligne. */
export async function getUsersByIds(ids: string[]): Promise<Map<string, User>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await db.select().from(s.user).where(inArray(s.user.id, unique));
  return new Map(rows.map((row) => [row.id, toUser(row)]));
}

export async function getAllUsers(): Promise<User[]> {
  const rows = await db.select().from(s.user).orderBy(desc(s.user.createdAt));
  return rows.map(toUser);
}

export async function getFreelanceProfile(userId: string): Promise<FreelanceProfile | undefined> {
  const rows = await db.select().from(s.freelanceProfiles).where(eq(s.freelanceProfiles.userId, userId)).limit(1);
  const [profile] = await hydrateFreelanceProfiles(rows);
  return profile;
}

export async function getFreelanceProfileBySlug(slug: string): Promise<FreelanceProfile | undefined> {
  const rows = await db.select().from(s.freelanceProfiles).where(eq(s.freelanceProfiles.slug, slug)).limit(1);
  const [profile] = await hydrateFreelanceProfiles(rows);
  return profile;
}

export async function getFreelanceProfilesByIds(ids: string[]): Promise<Map<string, FreelanceProfile>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await db.select().from(s.freelanceProfiles).where(inArray(s.freelanceProfiles.userId, unique));
  const profiles = await hydrateFreelanceProfiles(rows);
  return new Map(profiles.map((profile) => [profile.userId, profile]));
}

export async function getClientProfile(userId: string): Promise<ClientProfile | undefined> {
  const [row] = await db.select().from(s.clientProfiles).where(eq(s.clientProfiles.userId, userId)).limit(1);
  return row ? toClientProfile(row) : undefined;
}

export async function getClientProfilesByIds(ids: string[]): Promise<Map<string, ClientProfile>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await db.select().from(s.clientProfiles).where(inArray(s.clientProfiles.userId, unique));
  return new Map(rows.map((row) => [row.userId, toClientProfile(row)]));
}

export async function getPublicFreelances(): Promise<FreelanceProfile[]> {
  const rows = await db
    .select({ profile: s.freelanceProfiles })
    .from(s.freelanceProfiles)
    .innerJoin(s.user, eq(s.user.id, s.freelanceProfiles.userId))
    .where(and(eq(s.freelanceProfiles.isPublic, true), eq(s.user.banned, false)))
    .orderBy(desc(s.freelanceProfiles.verified), desc(s.freelanceProfiles.createdAt));
  return hydrateFreelanceProfiles(rows.map((row) => row.profile));
}

export async function getPortfolioFor(userId: string): Promise<PortfolioItem[]> {
  const rows = await db
    .select()
    .from(s.portfolioItems)
    .where(eq(s.portfolioItems.freelanceId, userId))
    .orderBy(asc(s.portfolioItems.sortOrder), desc(s.portfolioItems.createdAt));
  return rows.map((row) => ({
    id: row.id,
    freelanceId: row.freelanceId,
    title: row.title,
    description: row.description ?? "",
    imageUrl: row.imageUrl ?? undefined,
    link: row.link ?? undefined,
  }));
}

export async function getReviewsForFreelance(freelanceId: string) {
  const rows = await db
    .select()
    .from(s.reviews)
    .where(eq(s.reviews.freelanceId, freelanceId))
    .orderBy(desc(s.reviews.createdAt));
  return rows.map(toReview);
}

/**
 * Crée le profil d'un nouveau compte, applique le parrainage et envoie la notification de bienvenue.
 * Appelé par better-auth juste après la création de l'utilisateur (e-mail ou Google).
 */
export async function setupNewAccount(input: {
  userId: string;
  name: string;
  role: Role;
  referralCode?: string;
  country?: string;
}) {
  await db.transaction(async (tx) => {
    if (input.role === "freelance") {
      await tx
        .insert(s.freelanceProfiles)
        .values({
          userId: input.userId,
          slug: `${slugify(input.name)}-${shortId()}`,
          title: "",
          bio: "",
          city: "",
          country: input.country ?? "",
          languages: ["Français"],
          dailyRate: 0,
        })
        .onConflictDoNothing();
    } else {
      await tx
        .insert(s.clientProfiles)
        .values({ userId: input.userId, companyName: "", city: "", country: input.country ?? "" })
        .onConflictDoNothing();
    }

    const code = input.referralCode?.trim().toUpperCase();
    if (code) {
      const [referrer] = await tx
        .select({ id: s.user.id })
        .from(s.user)
        .where(and(eq(s.user.referralCode, code), ne(s.user.id, input.userId)))
        .limit(1);
      if (referrer) {
        const inserted = await tx
          .insert(s.referrals)
          .values({ referrerId: referrer.id, invitedId: input.userId, code, bonus: 5 })
          .onConflictDoNothing()
          .returning({ id: s.referrals.id });
        if (inserted.length) {
          await tx.insert(s.creditLedger).values([
            { userId: referrer.id, delta: 5, reason: "referral_bonus", note: "Bonus de parrainage", idempotencyKey: `referral:${input.userId}:referrer` },
            { userId: input.userId, delta: 5, reason: "referral_bonus", note: "Bonus de parrainage", idempotencyKey: `referral:${input.userId}:invited` },
          ]);
          await notify(
            tx,
            referrer.id,
            "referral",
            "Parrainage validé",
            `${input.name.trim()} a rejoint Taf Africa avec votre code. 5 crédits ajoutés.`,
            "/parrainage",
          );
        }
      }
    }

    await notify(
      tx,
      input.userId,
      "system",
      "Bienvenue sur Taf Africa",
      "Votre compte est prêt. Complétez votre profil pour commencer.",
      "/profil",
    );
  });
}

export async function updateProfile(input: {
  userId: string;
  name: string;
  title?: string;
  bio?: string;
  city?: string;
  country?: string;
  phone?: string;
  companyName?: string;
  dailyRate?: number;
  languages?: string[];
  skills?: string[];
  emailAlerts?: boolean;
  isPublic?: boolean;
}): Promise<ActionResult> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(s.user)
      .set({ name: input.name.trim() })
      .where(eq(s.user.id, input.userId))
      .returning({ id: s.user.id });
    if (!updated.length) return { ok: false, message: "Compte introuvable." };

    const freelance = await tx
      .update(s.freelanceProfiles)
      .set({
        title: input.title ?? "",
        bio: input.bio ?? "",
        city: input.city ?? "",
        country: input.country ?? "",
        phone: input.phone ?? "",
        dailyRate: input.dailyRate ?? 0,
        languages: input.languages?.length ? input.languages : ["Français"],
        emailAlerts: input.emailAlerts ?? true,
        isPublic: input.isPublic ?? true,
      })
      .where(eq(s.freelanceProfiles.userId, input.userId))
      .returning({ id: s.freelanceProfiles.userId });
    if (freelance.length) {
      const skillIds = await upsertSkills(input.skills ?? [], tx);
      await tx.delete(s.freelanceSkills).where(eq(s.freelanceSkills.freelanceId, input.userId));
      if (skillIds.length) {
        await tx.insert(s.freelanceSkills).values(skillIds.map((skillId) => ({ freelanceId: input.userId, skillId })));
      }
    }

    await tx
      .update(s.clientProfiles)
      .set({
        companyName: input.companyName ?? "",
        city: input.city ?? "",
        country: input.country ?? "",
        phone: input.phone ?? "",
      })
      .where(eq(s.clientProfiles.userId, input.userId));
    return { ok: true, message: "Profil mis à jour." };
  });
}

export async function addPortfolioItem(input: {
  userId: string;
  title: string;
  description: string;
  link?: string;
  imageUrl?: string;
}) {
  const [profile] = await db
    .select({ id: s.freelanceProfiles.userId })
    .from(s.freelanceProfiles)
    .where(eq(s.freelanceProfiles.userId, input.userId))
    .limit(1);
  if (!profile) return null;
  const [row] = await db
    .insert(s.portfolioItems)
    .values({
      freelanceId: input.userId,
      title: input.title.trim(),
      description: input.description.trim(),
      link: input.link?.trim() || null,
      imageUrl: input.imageUrl || null,
    })
    .returning();
  return row;
}

export async function setUserBanned(userId: string, banned: boolean): Promise<ActionResult> {
  const rows = await db.update(s.user).set({ banned }).where(eq(s.user.id, userId)).returning({ id: s.user.id });
  if (!rows.length) return { ok: false, message: "Utilisateur introuvable." };
  if (banned) await db.delete(s.session).where(eq(s.session.userId, userId));
  return { ok: true, message: banned ? "Utilisateur suspendu." : "Utilisateur réactivé." };
}

async function isAdmin(conn: Db, userId: string) {
  const [row] = await conn.select({ role: s.user.role }).from(s.user).where(eq(s.user.id, userId)).limit(1);
  return row?.role === "admin";
}

export { isAdmin };

export async function setIdentityVerified(adminId: string, userId: string, verified: boolean): Promise<ActionResult> {
  return db.transaction(async (tx) => {
    if (!(await isAdmin(tx, adminId))) return { ok: false, message: "Action réservée aux administrateurs." };
    const rows = await tx
      .update(s.user)
      .set({ identityVerified: verified })
      .where(eq(s.user.id, userId))
      .returning({ id: s.user.id });
    if (!rows.length) return { ok: false, message: "Utilisateur introuvable." };
    await tx.update(s.freelanceProfiles).set({ verified }).where(eq(s.freelanceProfiles.userId, userId));
    await notify(
      tx,
      userId,
      "system",
      verified ? "Identité vérifiée" : "Vérification retirée",
      verified ? "Votre badge de profil vérifié est actif." : "Votre badge de profil vérifié a été retiré.",
      "/profil",
    );
    return { ok: true, message: verified ? "Profil vérifié." : "Vérification retirée." };
  });
}

/** Parrain d'un code d'invitation, pour la page d'inscription. Seul le prénom est montré. */
export async function getReferrerByCode(code: string | undefined) {
  const clean = code?.trim().toUpperCase();
  if (!clean || clean.length > 40) return undefined;
  const [row] = await db
    .select({ name: s.user.name, banned: s.user.banned })
    .from(s.user)
    .where(eq(s.user.referralCode, clean))
    .limit(1);
  if (!row || row.banned) return undefined;
  const first = row.name.trim().split(/\s+/)[0] ?? "";
  return { firstName: first.charAt(0).toUpperCase() + first.slice(1), code: clean };
}

export async function getReferralStats(userId: string) {
  const [user] = await db.select({ code: s.user.referralCode }).from(s.user).where(eq(s.user.id, userId)).limit(1);
  const rows = await db
    .select()
    .from(s.referrals)
    .where(eq(s.referrals.referrerId, userId))
    .orderBy(desc(s.referrals.createdAt));
  const referrals = rows.map((row) => ({
    id: row.id,
    referrerId: row.referrerId,
    invitedId: row.invitedId,
    code: row.code,
    bonus: row.bonus,
    createdAt: isoReq(row.createdAt),
  }));
  return {
    code: user?.code ?? "",
    invited: referrals.length,
    bonus: referrals.reduce((total, item) => total + item.bonus, 0),
    referrals,
  };
}

// ---------- Annuaire ----------

async function ratingsFor(ids: string[]) {
  if (ids.length === 0) return new Map<string, { rating: number; count: number }>();
  const rows = await db
    .select({
      freelanceId: s.reviews.freelanceId,
      avg: sql<number>`avg(${s.reviews.rating})::float`,
      count: sql<number>`count(*)::int`,
    })
    .from(s.reviews)
    .where(inArray(s.reviews.freelanceId, ids))
    .groupBy(s.reviews.freelanceId);
  return new Map(rows.map((row) => [row.freelanceId, { rating: Math.round(row.avg * 10) / 10, count: row.count }]));
}

async function directoryEntries(profiles: FreelanceProfile[]) {
  const ids = profiles.map((profile) => profile.userId);
  const [users, ratings] = await Promise.all([getUsersByIds(ids), ratingsFor(ids)]);
  return profiles.map((profile) => ({
    profile,
    name: users.get(profile.userId)?.name ?? "Freelance",
    rating: ratings.get(profile.userId)?.rating ?? 0,
    reviewCount: ratings.get(profile.userId)?.count ?? 0,
  }));
}

export async function getDirectoryFreelances(filters: {
  city?: string;
  skill?: string;
  language?: string;
  query?: string;
}) {
  const city = filters.city?.trim();
  const conditions = [eq(s.freelanceProfiles.isPublic, true), eq(s.user.banned, false)];
  if (city) conditions.push(ilike(s.freelanceProfiles.city, `%${city}%`));
  const rows = await db
    .select({ profile: s.freelanceProfiles })
    .from(s.freelanceProfiles)
    .innerJoin(s.user, eq(s.user.id, s.freelanceProfiles.userId))
    .where(and(...conditions));
  const skill = filters.skill?.trim().toLowerCase();
  const language = filters.language?.trim().toLowerCase();
  const query = filters.query?.trim().toLowerCase();
  const profiles = (await hydrateFreelanceProfiles(rows.map((row) => row.profile))).filter((profile) => {
    if (skill && !profile.skills.some((item) => item.toLowerCase().includes(skill))) return false;
    if (language && !profile.languages.some((item) => item.toLowerCase().includes(language))) return false;
    if (query) {
      const haystack = [profile.title, profile.bio, profile.city, profile.country, ...profile.skills].join(" ").toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  return (await directoryEntries(profiles)).sort((a, b) => {
    if (a.profile.verified !== b.profile.verified) return a.profile.verified ? -1 : 1;
    return b.rating - a.rating;
  });
}

export async function getRecommendedFreelancers(project: { clientId: string; skills: string[] }) {
  const [profiles, client] = await Promise.all([getPublicFreelances(), getClientProfile(project.clientId)]);
  const entries = await directoryEntries(profiles);
  return entries
    .map((entry) => {
      const skillMatches = entry.profile.skills.filter((skill) => project.skills.includes(skill)).length;
      const cityMatch = client?.city && entry.profile.city === client.city ? 2 : 0;
      const score = skillMatches * 5 + cityMatch + entry.rating + (entry.profile.verified ? 3 : 0);
      return {
        ...entry,
        score,
        reason: skillMatches > 0 ? `${skillMatches} compétence(s) correspondante(s)` : "Profil vérifié",
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}


/** Pays de chaque compte (profil client ou freelance), pour l'afficher à côté du nom. */
export async function getCountriesByUserIds(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const [clients, freelances] = await Promise.all([
    db
      .select({ id: s.clientProfiles.userId, country: s.clientProfiles.country })
      .from(s.clientProfiles)
      .where(inArray(s.clientProfiles.userId, unique)),
    db
      .select({ id: s.freelanceProfiles.userId, country: s.freelanceProfiles.country })
      .from(s.freelanceProfiles)
      .where(inArray(s.freelanceProfiles.userId, unique)),
  ]);
  const map = new Map<string, string>();
  for (const row of [...clients, ...freelances]) if (row.country?.trim()) map.set(row.id, row.country.trim());
  return map;
}
