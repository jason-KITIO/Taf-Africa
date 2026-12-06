"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/data";

export async function markNotificationReadAction(formData: FormData) {
  const user = await requireUser();
  await markNotificationRead(user.id, String(formData.get("notificationId") ?? ""));
  revalidatePath("/notifications");
}

export async function markAllNotificationsReadAction() {
  const user = await requireUser();
  await markAllNotificationsRead(user.id);
  revalidatePath("/notifications");
}
