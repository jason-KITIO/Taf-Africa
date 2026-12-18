"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/data";

/** La cloche est dans l'en-tête de toutes les pages : on rafraîchit tout le site, pas seulement /notifications. */
function refresh() {
  revalidatePath("/", "layout");
}

export async function markNotificationReadAction(formData: FormData) {
  const user = await requireUser();
  await markNotificationRead(user.id, String(formData.get("notificationId") ?? ""));
  refresh();
}

export async function markAllNotificationsReadAction() {
  const user = await requireUser();
  await markAllNotificationsRead(user.id);
  refresh();
}

/** Clic dans l'aperçu de la cloche : la notification devient lue, puis on ouvre sa page (lien interne seulement). */
export async function openNotificationAction(formData: FormData) {
  const user = await requireUser();
  await markNotificationRead(user.id, String(formData.get("notificationId") ?? ""));
  const url = String(formData.get("url") ?? "");
  refresh();
  redirect(url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\") ? url : "/notifications");
}
