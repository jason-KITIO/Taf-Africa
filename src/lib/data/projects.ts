import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { ActionResult, Category, Project, ProjectStatus } from "@/lib/types";
import { db, hydrateProjects, isUuid, notify, s, shortId, slugify, upsertSkills } from "./core";

export async function getCategories(): Promise<Category[]> {
  const rows = await db.select().from(s.categories).orderBy(asc(s.categories.sortOrder), asc(s.categories.name));
  const slugById = new Map(rows.map((row) => [row.id, row.slug]));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentSlug: row.parentId ? slugById.get(row.parentId) : undefined,
    sortOrder: row.sortOrder,
  }));
}

export async function getProjectById(idOrSlug: string): Promise<Project | undefined> {
  const rows = await db
    .select()
    .from(s.projects)
    .where(isUuid(idOrSlug) ? eq(s.projects.id, idOrSlug) : eq(s.projects.slug, idOrSlug))
    .limit(1);
  const [project] = await hydrateProjects(rows);
  return project;
}

export async function getProjectsByIds(ids: string[]): Promise<Map<string, Project>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await db.select().from(s.projects).where(inArray(s.projects.id, unique));
  const projects = await hydrateProjects(rows);
  return new Map(projects.map((project) => [project.id, project]));
}

export async function getPublicProjects(): Promise<Project[]> {
  const rows = await db
    .select()
    .from(s.projects)
    .where(eq(s.projects.status, "open"))
    .orderBy(desc(s.projects.publishedAt));
  return hydrateProjects(rows);
}

export async function getProjectsForClient(userId: string): Promise<Project[]> {
  const rows = await db
    .select()
    .from(s.projects)
    .where(eq(s.projects.clientId, userId))
    .orderBy(desc(s.projects.publishedAt));
  return hydrateProjects(rows);
}

export async function getAllProjects(): Promise<Project[]> {
  const rows = await db.select().from(s.projects).orderBy(desc(s.projects.publishedAt)).limit(500);
  return hydrateProjects(rows);
}

export async function createProject(input: {
  clientId: string;
  title: string;
  description: string;
  categorySlug: string;
  budgetMin: number;
  budgetMax: number;
  deadlineDays: number;
  skills: string[];
  attachments: { name: string; url: string; size?: number }[];
}): Promise<Project | null> {
  const created = await db.transaction(async (tx) => {
    const [category] = await tx
      .select({ id: s.categories.id })
      .from(s.categories)
      .where(eq(s.categories.slug, input.categorySlug))
      .limit(1);
    if (!category) return null;
    const [row] = await tx
      .insert(s.projects)
      .values({
        clientId: input.clientId,
        categoryId: category.id,
        slug: `${slugify(input.title)}-${shortId()}`,
        title: input.title.trim(),
        description: input.description.trim(),
        budgetMin: input.budgetMin,
        budgetMax: input.budgetMax,
        currency: "XAF",
        deadlineDays: input.deadlineDays,
        status: "open",
        maxQuotes: 10,
      })
      .returning();
    const skillIds = await upsertSkills(input.skills, tx);
    if (skillIds.length) {
      await tx.insert(s.projectSkills).values(skillIds.map((skillId) => ({ projectId: row.id, skillId })));
    }
    if (input.attachments.length) {
      await tx.insert(s.projectAttachments).values(
        input.attachments.map((file) => ({ projectId: row.id, fileName: file.name, url: file.url, sizeBytes: file.size })),
      );
    }
    // Alerte les freelances dont une compétence correspond au projet.
    if (skillIds.length) {
      const matches = await tx
        .selectDistinct({ userId: s.freelanceProfiles.userId })
        .from(s.freelanceSkills)
        .innerJoin(s.freelanceProfiles, eq(s.freelanceProfiles.userId, s.freelanceSkills.freelanceId))
        .where(and(inArray(s.freelanceSkills.skillId, skillIds), eq(s.freelanceProfiles.emailAlerts, true)));
      for (const match of matches) {
        await notify(tx, match.userId, "new_project", "Nouveau projet correspondant", row.title, `/projets/${row.slug}`);
      }
    }
    return row;
  });
  if (!created) return null;
  const [project] = await hydrateProjects([created]);
  return project;
}

export async function setProjectStatus(projectId: string, status: ProjectStatus): Promise<ActionResult> {
  const rows = await db
    .update(s.projects)
    .set({ status, closedAt: status === "open" ? null : new Date() })
    .where(eq(s.projects.id, projectId))
    .returning({ id: s.projects.id });
  if (!rows.length) return { ok: false, message: "Projet introuvable." };
  return { ok: true, message: "Statut du projet mis à jour." };
}

export async function incrementProjectViews(projectId: string) {
  await db
    .update(s.projects)
    .set({ viewsCount: sql`${s.projects.viewsCount} + 1` })
    .where(eq(s.projects.id, projectId));
}

export async function getSkillNames(): Promise<string[]> {
  const rows = await db.select({ name: s.skills.name }).from(s.skills).orderBy(asc(s.skills.name));
  return rows.map((row) => row.name);
}
