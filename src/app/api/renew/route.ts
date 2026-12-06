import { NextResponse } from "next/server";
import { reconcilePendingPayments, renewSubscriptions, sendCommissionReminders } from "@/lib/data";
import { sendCommissionReminderEmail } from "@/lib/email";

/**
 * Tâche quotidienne : rattrapage des paiements, renouvellement des abonnements, rappels de commission.
 * Protégée par CRON_SECRET. Vercel Cron l'appelle en GET (voir vercel.json) avec « Authorization: Bearer CRON_SECRET ».
 */
export async function GET(request: Request) {
  return runDailyJob(request);
}

export async function POST(request: Request) {
  return runDailyJob(request);
}

async function runDailyJob(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  // D'abord les paiements en suspens (webhook perdu) : une commission payée ne doit pas recevoir de rappel.
  const payments = await reconcilePendingPayments();
  const renewed = await renewSubscriptions();
  const reminders = await sendCommissionReminders();
  // Un e-mail qui échoue ne doit pas empêcher les autres : le rappel reste noté en base.
  const emails = await Promise.allSettled(
    reminders.map((reminder) =>
      sendCommissionReminderEmail({
        to: reminder.email,
        name: reminder.name,
        number: reminder.number,
        amount: reminder.amount,
        currency: reminder.currency,
        projectTitle: reminder.projectTitle,
      }),
    ),
  );
  const failed = emails.filter((result) => result.status === "rejected").length;
  return NextResponse.json({ payments, renewed, commissionReminders: reminders.length, emailsFailed: failed });
}
