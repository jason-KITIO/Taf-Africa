"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/lib/auth";
import {
  completeMission,
  openDispute,
  resolveDispute,
  setCommissionStatus,
  setIdentityVerified,
  submitReview,
} from "@/lib/data";
import type { ActionResult } from "@/lib/types";
import {
  commissionStatusSchema,
  disputeSchema,
  disputeStatusSchema,
  fieldErrors,
  reviewSchema,
} from "@/lib/validators";

/** Le client déclare la mission terminée : la commission de 4 % devient due par le freelance. */
export async function completeMissionAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const result = await completeMission(user.id, String(formData.get("quoteId") ?? ""));
  if (result.ok) {
    revalidatePath("/offres");
    revalidatePath("/avis");
    revalidatePath("/factures");
    revalidatePath("/tableau-de-bord");
  }
  return result;
}

export async function setCommissionStatusAction(formData: FormData) {
  const admin = await requireRole("admin");
  const parsed = commissionStatusSchema.safeParse(formData.get("status"));
  if (!parsed.success) return;
  await setCommissionStatus(
    admin.id,
    String(formData.get("commissionId") ?? ""),
    parsed.data,
    String(formData.get("note") ?? ""),
  );
  revalidatePath("/admin/commissions");
  revalidatePath("/factures");
}

export async function submitReviewAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = reviewSchema.safeParse({
    quoteId: formData.get("quoteId"),
    rating: formData.get("rating"),
    comment: formData.get("comment"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez votre avis.", fieldErrors: fieldErrors(parsed.error) };
  }
  const result = await submitReview(
    user.id,
    parsed.data.quoteId,
    parsed.data.rating,
    parsed.data.comment,
  );
  if (result.ok) {
    revalidatePath("/avis");
    revalidatePath("/freelances");
  }
  return result;
}

export async function openDisputeAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = disputeSchema.safeParse({
    quoteId: formData.get("quoteId"),
    reason: formData.get("reason"),
    details: formData.get("details") ?? undefined,
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez le motif du litige.", fieldErrors: fieldErrors(parsed.error) };
  }
  const result = await openDispute(
    user.id,
    parsed.data.quoteId,
    parsed.data.reason,
    parsed.data.details,
  );
  if (result.ok) revalidatePath("/litiges");
  return result;
}

export async function resolveDisputeAction(formData: FormData) {
  const admin = await requireRole("admin");
  const parsed = disputeStatusSchema.safeParse(formData.get("status"));
  await resolveDispute(
    admin.id,
    String(formData.get("disputeId") ?? ""),
    parsed.success ? parsed.data : "resolved",
  );
  revalidatePath("/admin/disputes");
  revalidatePath("/litiges");
}

export async function verifyProfileAction(formData: FormData) {
  const admin = await requireRole("admin");
  await setIdentityVerified(
    admin.id,
    String(formData.get("userId") ?? ""),
    String(formData.get("verified") ?? "false") === "true",
  );
  revalidatePath("/admin/verifications");
  revalidatePath("/freelances");
}
