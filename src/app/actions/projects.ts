"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, requireUser } from "@/lib/auth";
import { addReport, createProject, getProjectById, setProjectStatus } from "@/lib/data";
import type { ActionResult } from "@/lib/types";
import { fieldErrors, projectSchema, reportSchema, uploadedFilesSchema } from "@/lib/validators";

export async function createProjectAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireRole("client");
  const parsed = projectSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    categorySlug: formData.get("categorySlug"),
    budgetMin: formData.get("budgetMin"),
    budgetMax: formData.get("budgetMax"),
    deadlineDays: formData.get("deadlineDays"),
    skills: formData.get("skills"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs du formulaire.", fieldErrors: fieldErrors(parsed.error) };
  }
  const data = parsed.data;
  if (data.budgetMax < data.budgetMin) {
    return { ok: false, message: "Le budget maximum doit être supérieur au minimum." };
  }
  const project = await createProject({
    clientId: user.id,
    title: data.title,
    description: data.description,
    categorySlug: data.categorySlug,
    budgetMin: data.budgetMin,
    budgetMax: data.budgetMax,
    deadlineDays: data.deadlineDays,
    skills: data.skills?.split(",").map((item) => item.trim()).filter(Boolean) ?? [],
    attachments: parseUploadedFiles(formData.get("attachments")),
  });
  if (!project) return { ok: false, message: "Impossible de créer le projet." };
  revalidatePath("/projets");
  redirect(`/projets/${project.slug}`);
}

/** Fichiers envoyés par le formulaire (JSON produit par le composant d'envoi). Ignorés s'ils sont invalides. */
function parseUploadedFiles(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed = uploadedFilesSchema.safeParse(JSON.parse(value));
    if (!parsed.success) return [];
    // N'accepte que des fichiers hébergés par UploadThing.
    return parsed.data.filter((file) => /^https:\/\/([a-z0-9-]+\.)?(ufs\.sh|utfs\.io)\//.test(file.url));
  } catch {
    return [];
  }
}

export async function closeProjectAction(formData: FormData) {
  const user = await requireUser();
  const projectId = String(formData.get("projectId") ?? "");
  const project = await getProjectById(projectId);
  // Seul le client propriétaire (ou un admin) peut fermer un projet.
  if (!project || (project.clientId !== user.id && user.role !== "admin")) return;
  const status = String(formData.get("status") ?? "closed") === "cancelled" ? "cancelled" : "closed";
  await setProjectStatus(project.id, status);
  revalidatePath("/projets");
  revalidatePath(`/projets/${project.slug}`);
}

export async function reportProjectAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = reportSchema.safeParse({
    reason: formData.get("reason"),
    details: formData.get("details"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez le motif du signalement.", fieldErrors: fieldErrors(parsed.error) };
  }
  const result = await addReport({
    reporterId: user.id,
    targetType: "project",
    targetId: String(formData.get("projectId") ?? ""),
    ...parsed.data,
  });
  if (result.ok) revalidatePath("/admin/reports");
  return result;
}
