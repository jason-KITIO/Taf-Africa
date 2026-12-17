import { NextResponse } from "next/server";
import { expireSubscriptions, reconcilePendingPayments, sendCommissionReminders, sendRenewalReminders } from "@/lib/data";
import { sendCommissionReminderEmail, sendRenewalReminderEmail, sendSubscriptionEndedEmail } from "@/lib/email";

/**
 * Tâche quotidienne : rattrapage des paiements, fin des formules non renouvelées, rappels de renouvellement et de commission.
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
  // Les paiements rattrapés ont pu prolonger des formules : on expire seulement après.
  const expired = await expireSubscriptions();
  const renewalReminders = await sendRenewalReminders();
  const reminders = await sendCommissionReminders();
  // Un e-mail qui échoue ne doit pas empêcher les autres : le rappel reste noté en base.
  const emails = await Promise.allSettled([
    ...expired
      .filter((item) => item.notify)
      .map((item) => sendSubscriptionEndedEmail({ to: item.email, name: item.name, planName: item.planName })),
    ...renewalReminders.map((item) => sendRenewalReminderEmail({ to: item.email, name: item.name, planName: item.planName, endsAt: item.endsAt })),
    ...reminders.map((reminder) =>
      sendCommissionReminderEmail({
        to: reminder.email,
        name: reminder.name,
        number: reminder.number,
        amount: reminder.amount,
        currency: reminder.currency,
        projectTitle: reminder.projectTitle,
      }),
    ),
  ]);
  const failed = emails.filter((result) => result.status === "rejected").length;
  return NextResponse.json({
    payments,
    expired: expired.length,
    renewalReminders: renewalReminders.length,
    commissionReminders: reminders.length,
    emailsFailed: failed,
  });
}
