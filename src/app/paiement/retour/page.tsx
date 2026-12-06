import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getPaymentForUser, reconcilePayment, type PaymentOutcome } from "@/lib/data";
import { formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paiement", robots: { index: false, follow: false } };

const copy: Record<PaymentOutcome, { title: string; body: string }> = {
  succeeded: { title: "Paiement reçu", body: "Merci. C'est enregistré sur votre compte." },
  pending: {
    title: "Paiement en cours de confirmation",
    body: "Si vous avez validé le paiement sur votre téléphone, il sera confirmé dans quelques instants. Actualisez la page dans une minute.",
  },
  failed: { title: "Paiement non abouti", body: "Aucun montant n'a été validé. Vous pouvez réessayer." },
};

export default async function PaiementRetourPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requireUser();
  const { id } = await searchParams;
  const found = id ? await getPaymentForUser(id, user.id) : undefined;
  if (!found) notFound();

  // Les paramètres ajoutés par Genuka à l'adresse de retour ne servent pas : on redemande l'état à Genuka.
  let outcome: PaymentOutcome;
  try {
    outcome = await reconcilePayment(found.payment.id);
  } catch {
    outcome = found.payment.status === "succeeded" ? "succeeded" : "pending";
  }
  const isSubscription = found.payment.kind === "subscription";
  const what = isSubscription ? `Formule ${found.planName ?? ""}`.trim() : `Commission ${found.commissionNumber ?? ""}`.trim();
  const next = isSubscription
    ? outcome === "failed" ? { href: "/abonnements", label: "Réessayer le paiement" } : { href: "/tableau-de-bord", label: "Aller au tableau de bord" }
    : { href: "/factures", label: outcome === "failed" ? "Réessayer le paiement" : "Voir mes factures" };

  return (
    <DashboardShell user={{ name: user.name, role: user.role }} active="/factures" title="Paiement">
      <Card>
        <h2 className="text-2xl leading-tight text-ink">{copy[outcome].title}</h2>
        <p className="mt-2 text-base text-ink-soft">
          {what} · <span className="tnum">{formatMoney(found.payment.amount, found.payment.currency)}</span>
        </p>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-soft">{copy[outcome].body}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={next.href}
            className="inline-flex min-h-11 items-center rounded-ctl bg-accent-strong px-5 text-[15px] font-medium text-white hover:bg-accent-hover"
          >
            {next.label}
          </Link>
          {outcome === "pending" ? (
            <Link
              href={`/paiement/retour?id=${found.payment.id}`}
              className="inline-flex min-h-11 items-center rounded-ctl border border-line-strong px-5 text-[15px] font-medium text-ink hover:border-ink"
            >
              Actualiser
            </Link>
          ) : null}
        </div>
      </Card>
    </DashboardShell>
  );
}
