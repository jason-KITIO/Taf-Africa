import "server-only";
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { ActionResult, Message } from "@/lib/types";
import { db, notify, s, toConversation, toMessage, toNotification } from "./core";

export async function getConversationById(id: string) {
  const [row] = await db.select().from(s.conversations).where(eq(s.conversations.id, id)).limit(1);
  return row ? toConversation(row) : undefined;
}

export async function getConversationsForUser(userId: string) {
  const rows = await db
    .select()
    .from(s.conversations)
    .where(or(eq(s.conversations.clientId, userId), eq(s.conversations.freelanceId, userId)))
    .orderBy(desc(s.conversations.lastMessageAt));
  return rows.map(toConversation);
}

/** Conversation d'un freelance sur un projet (une seule par paire). */
export async function getConversationFor(projectId: string, freelanceId: string) {
  const [row] = await db
    .select()
    .from(s.conversations)
    .where(and(eq(s.conversations.projectId, projectId), eq(s.conversations.freelanceId, freelanceId)))
    .limit(1);
  return row ? toConversation(row) : undefined;
}

export async function getMessagesForConversation(conversationId: string) {
  const rows = await db
    .select()
    .from(s.messages)
    .where(eq(s.messages.conversationId, conversationId))
    .orderBy(asc(s.messages.createdAt));
  return rows.map(toMessage);
}

/** Dernier message et nombre de non-lus de chaque conversation, pour les listes. */
export async function getConversationSummaries(conversationIds: string[], userId: string) {
  const result = new Map<string, { last?: Message; unread: number }>();
  if (conversationIds.length === 0) return result;
  const [lasts, unread] = await Promise.all([
    db
      .selectDistinctOn([s.messages.conversationId])
      .from(s.messages)
      .where(inArray(s.messages.conversationId, conversationIds))
      .orderBy(s.messages.conversationId, desc(s.messages.createdAt)),
    db
      .select({ id: s.messages.conversationId, n: sql<number>`count(*)::int` })
      .from(s.messages)
      .where(
        and(
          inArray(s.messages.conversationId, conversationIds),
          ne(s.messages.senderId, userId),
          isNull(s.messages.readAt),
        ),
      )
      .groupBy(s.messages.conversationId),
  ]);
  for (const id of conversationIds) result.set(id, { unread: 0 });
  for (const row of lasts) result.get(row.conversationId)!.last = toMessage(row);
  for (const row of unread) result.get(row.id)!.unread = row.n;
  return result;
}

export function containsContactDetails(body: string) {
  return /(?:[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|whatsapp|wa\.me|t[eé]l[eé]phone|\+?\d[\d\s().-]{7,}\d)/i.test(body);
}

export async function sendMessage(input: { conversationId: string; senderId: string; body: string }): Promise<ActionResult> {
  const conversation = await getConversationById(input.conversationId);
  if (!conversation) return { ok: false, message: "Conversation introuvable." };
  if (conversation.clientId !== input.senderId && conversation.freelanceId !== input.senderId) {
    return { ok: false, message: "Action non autorisée." };
  }
  if (containsContactDetails(input.body)) {
    return { ok: false, message: "Les coordonnées directes sont interdites pour protéger la communauté." };
  }
  await db.transaction(async (tx) => {
    const [message] = await tx
      .insert(s.messages)
      .values({ conversationId: input.conversationId, senderId: input.senderId, body: input.body.trim() })
      .returning();
    await tx
      .update(s.conversations)
      .set({ lastMessageAt: message.createdAt })
      .where(eq(s.conversations.id, input.conversationId));
    const recipientId = input.senderId === conversation.clientId ? conversation.freelanceId : conversation.clientId;
    await notify(tx, recipientId, "new_message", "Nouveau message", input.body.slice(0, 90), `/messagerie/${conversation.id}`);
  });
  return { ok: true, message: "Message envoyé." };
}

export async function markConversationRead(userId: string, conversationId: string) {
  await db
    .update(s.messages)
    .set({ readAt: new Date() })
    .where(
      and(eq(s.messages.conversationId, conversationId), ne(s.messages.senderId, userId), isNull(s.messages.readAt)),
    );
}

// ---------- Notifications ----------

export async function getNotificationsForUser(userId: string, limit = 100) {
  const rows = await db
    .select()
    .from(s.notifications)
    .where(eq(s.notifications.userId, userId))
    .orderBy(desc(s.notifications.createdAt))
    .limit(limit);
  return rows.map(toNotification);
}

export async function getUnreadNotificationCount(userId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.notifications)
    .where(and(eq(s.notifications.userId, userId), isNull(s.notifications.readAt)));
  return row?.n ?? 0;
}

export async function markNotificationRead(userId: string, notificationId: string) {
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(s.notifications.id, notificationId), eq(s.notifications.userId, userId)));
}

export async function markAllNotificationsRead(userId: string) {
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(s.notifications.userId, userId), isNull(s.notifications.readAt)));
}
