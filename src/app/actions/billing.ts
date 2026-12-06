"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, requireUser } from "@/lib/auth";
import { cancelSubscription, startCommissionPayment, startSubscriptionPayment } from "@/lib/data";
import type { ActionResult } from "@/lib/types";
import { fieldErrors, payCommissionSchema, subscriptionSchema } from "@/lib/validators";

/** Ouvre la page de paiement Genuka. La formule s'active seulement quand Genuka confirme le paiement. */
export async function subscribeAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("freelance");
  const parsed = subscriptionSchema.safeParse({ planCode: formData.get("planCode") });
  if (!parsed.success) {
    return { ok: false, message: "Choisissez une formule.", fieldErrors: fieldErrors(parsed.error) };
  }
  const result = await startSubscriptionPayment(user, parsed.data.planCode);
  if (!result.ok) return { ok: false, message: result.message };
  redirect(result.url);
}

export async function payCommissionAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireRole("freelance");
  const parsed = payCommissionSchema.safeParse({ commissionId: formData.get("commissionId") });
  if (!parsed.success) return { ok: false, message: "Commission introuvable." };
  const result = await startCommissionPayment(user, parsed.data.commissionId);
  if (!result.ok) return { ok: false, message: result.message };
  redirect(result.url);
}

export async function cancelSubscriptionAction() {
  const user = await requireUser();
  await cancelSubscription(user.id);
  revalidatePath("/abonnements");
}
