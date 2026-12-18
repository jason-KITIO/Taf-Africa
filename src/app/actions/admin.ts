"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClientAccount } from "@/lib/admin-accounts";
import { importClientsAndProjects, type ImportReport } from "@/lib/import";
import {
  adjustCredits,
  createProject,
  findUserById,
  expireSubscriptions,
  resolveReport,
  setProjectStatus,
  setUserBanned,
} from "@/lib/data";
import type { ActionResult } from "@/lib/types";
import { adminClientSchema, adminProjectSchema, fieldErrors } from "@/lib/validators";
export async function resolveReportAction(formData: FormData) {
  const admin = await requireRole("admin");
  const status = String(formData.get("status") ?? "resolved");
  await resolveReport(
    String(formData.get("reportId") ?? ""),
    status === "dismissed" || status === "reviewing" ? status : "resolved",
    admin.id,
  );
  revalidatePath("/admin/reports");
}

export async function toggleBanAction(formData: FormData) {
  const admin = await requireRole("admin");
  const userId = String(formData.get("userId") ?? "");
  if (userId === admin.id) return;
  await setUserBanned(userId, String(formData.get("banned") ?? "true") === "true");
  revalidatePath("/admin/users");
}

export async function moderateProjectAction(formData: FormData) {
  await requireRole("admin");
  await setProjectStatus(
    String(formData.get("projectId") ?? ""),
    String(formData.get("status") ?? "hidden") === "open" ? "open" : "hidden",
  );
  revalidatePath("/admin/projects");
  revalidatePath("/projets");
}

export async function adjustCreditsAction(formData: FormData) {
  await requireRole("admin");
  const delta = Math.trunc(Number(formData.get("delta") ?? 0));
  if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 10_000) return;
  await adjustCredits(
    String(formData.get("userId") ?? ""),
    delta,
    String(formData.get("note") ?? "Ajustement administrateur"),
  );
  revalidatePath("/admin/users");
}

/** Même travail que la tâche quotidienne pour les fins de période, sans les e-mails. */
export async function expireSubscriptionsAction() {
  await requireRole("admin");
  await expireSubscriptions();
  revalidatePath("/admin/payments");
  revalidatePath("/abonnements");
}

export async function createClientByAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = adminClientSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    companyName: String(formData.get("companyName") ?? "") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs du client.", fieldErrors: fieldErrors(parsed.error) };
  }
  const result = await createClientAccount(parsed.data);
  if (result.ok) {
    revalidatePath("/admin/users");
    revalidatePath("/admin/creation");
  }
  return result;
}

export async function createProjectByAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = adminProjectSchema.safeParse({
    clientId: formData.get("clientId"),
    title: formData.get("title"),
    description: formData.get("description"),
    categorySlug: formData.get("categorySlug"),
    budgetMin: formData.get("budgetMin"),
    budgetMax: formData.get("budgetMax"),
    deadlineDays: formData.get("deadlineDays"),
    skills: formData.get("skills"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs du projet.", fieldErrors: fieldErrors(parsed.error) };
  }
  const data = parsed.data;
  if (data.budgetMax < data.budgetMin) {
    return { ok: false, message: "Le budget maximum doit être supérieur au minimum." };
  }
  const client = await findUserById(data.clientId);
  if (!client || client.role !== "client") return { ok: false, message: "Client introuvable." };

  const project = await createProject({
    clientId: client.id,
    title: data.title,
    description: data.description,
    categorySlug: data.categorySlug,
    budgetMin: data.budgetMin,
    budgetMax: data.budgetMax,
    deadlineDays: data.deadlineDays,
    skills: data.skills?.split(",").map((item) => item.trim()).filter(Boolean) ?? [],
    attachments: [],
  });
  if (!project) return { ok: false, message: "Impossible de créer le projet." };

  revalidatePath("/admin/projects");
  revalidatePath("/admin/creation");
  revalidatePath("/projets");
  return { ok: true, message: `Projet ${project.title} créé.` };
}

export type ImportState = ActionResult & { report?: ImportReport };

/** Import d'un fichier CSV de clients et de projets. « Vérifier sans importer » ne crée rien. */
export async function importClientsProjectsAction(_state: ImportState, formData: FormData): Promise<ImportState> {
  await requireRole("admin");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choisissez un fichier CSV." };
  if (file.size > 1_000_000) return { ok: false, message: "Fichier trop lourd : 1 Mo au maximum." };
  if (!/\.(csv|txt)$/i.test(file.name)) return { ok: false, message: "Le fichier doit être au format CSV." };
  const dryRun = formData.get("dryRun") === "on";
  const report = await importClientsAndProjects(await file.text(), { dryRun });
  if (!dryRun && (report.clientsCreated || report.projectsCreated)) {
    revalidatePath("/admin/users");
    revalidatePath("/admin/projects");
    revalidatePath("/projets");
  }
  const summary = `${report.clientsCreated} client${report.clientsCreated > 1 ? "s" : ""} ${dryRun ? "à créer" : "créé" + (report.clientsCreated > 1 ? "s" : "")}, ${report.clientsReused} déjà inscrit${report.clientsReused > 1 ? "s" : ""}, ${report.projectsCreated} projet${report.projectsCreated > 1 ? "s" : ""} ${dryRun ? "à publier" : "publié" + (report.projectsCreated > 1 ? "s" : "")}, ${report.projectsSkipped} déjà présent${report.projectsSkipped > 1 ? "s" : ""}.`;
  return {
    ok: report.errors.length === 0,
    message: `${dryRun ? "Vérification : " : "Import terminé : "}${summary}${report.errors.length ? ` ${report.errors.length} ligne${report.errors.length > 1 ? "s" : ""} en erreur.` : ""}`,
    report,
  };
}
