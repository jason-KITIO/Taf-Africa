"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClientAccount } from "@/lib/admin-accounts";
import {
  adjustCredits,
  createProject,
  findUserById,
  renewSubscriptions,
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

export async function renewSubscriptionsAction() {
  await requireRole("admin");
  await renewSubscriptions();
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
