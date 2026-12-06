import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import type { ActionResult, Report } from "@/lib/types";
import { db, s, toReport } from "./core";

export async function getAdminStats() {
  const [[users], [projects], [reports], [revenue]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(s.user),
    db.select({ n: sql<number>`count(*)::int` }).from(s.projects),
    db.select({ n: sql<number>`count(*)::int` }).from(s.reports).where(eq(s.reports.status, "open")),
    db
      .select({ n: sql<number>`coalesce(sum(${s.payments.amount}), 0)::int` })
      .from(s.payments)
      .where(eq(s.payments.status, "succeeded")),
  ]);
  return { users: users.n, projects: projects.n, openReports: reports.n, revenue: revenue.n };
}

export async function addReport(input: {
  reporterId: string;
  targetType: Report["targetType"];
  targetId: string;
  reason: string;
  details?: string;
}): Promise<ActionResult> {
  await db.insert(s.reports).values({
    reporterId: input.reporterId,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason.trim(),
    details: input.details?.trim(),
  });
  return { ok: true, message: "Signalement envoyé à l'équipe de modération." };
}

export async function resolveReport(reportId: string, status: Report["status"], adminId?: string): Promise<ActionResult> {
  const rows = await db
    .update(s.reports)
    .set({ status, resolvedBy: adminId, resolvedAt: status === "open" ? null : new Date() })
    .where(eq(s.reports.id, reportId))
    .returning({ id: s.reports.id });
  if (!rows.length) return { ok: false, message: "Signalement introuvable." };
  return { ok: true, message: "Signalement traité." };
}

export async function getAllReports() {
  const rows = await db.select().from(s.reports).orderBy(desc(s.reports.createdAt));
  return rows.map(toReport);
}
