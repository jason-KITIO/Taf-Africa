"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { acceptQuote, getMissionContacts, markQuoteStudied, submitQuote } from "@/lib/data";
import { sendMissionContactEmails } from "@/lib/email";
import type { ActionResult } from "@/lib/types";
import { fieldErrors, quoteSchema } from "@/lib/validators";

export async function submitQuoteAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireRole("freelance");
  const parsed = quoteSchema.safeParse({
    price: formData.get("price"),
    deliveryDays: formData.get("deliveryDays"),
    message: formData.get("message"),
    type: formData.get("type"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs de votre offre.", fieldErrors: fieldErrors(parsed.error) };
  }
  const result = await submitQuote({
    freelanceId: user.id,
    projectId: String(formData.get("projectId") ?? ""),
    ...parsed.data,
  });
  if (result.ok) {
    revalidatePath("/offres");
    revalidatePath("/messagerie");
    revalidatePath("/projets");
  }
  return result;
}

export async function markQuoteStudiedAction(formData: FormData) {
  const user = await requireRole("client");
  await markQuoteStudied(user.id, String(formData.get("quoteId") ?? ""));
  revalidatePath("/offres");
}

export async function acceptQuoteAction(formData: FormData) {
  const user = await requireRole("client");
  const quoteId = String(formData.get("quoteId") ?? "");
  const result = await acceptQuote(user.id, quoteId);
  if (result.ok) {
    // Mise en relation : chacun reçoit les coordonnées de l'autre. Un échec d'envoi n'annule pas l'acceptation.
    try {
      const contacts = await getMissionContacts(quoteId);
      if (contacts) await sendMissionContactEmails(contacts);
    } catch (error) {
      console.error("[offre acceptée] e-mails de coordonnées non envoyés :", error instanceof Error ? error.message : error);
    }
  }
  revalidatePath("/offres");
  revalidatePath("/projets");
}
