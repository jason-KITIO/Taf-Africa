import { DashboardShell } from "@/components/dashboard-shell";
import { PayCommissionButton } from "@/components/payment-forms";
import { EmptyState, Panel, StatusPill } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import {
  COMMISSION_DELAY_DAYS,
  getCommissionsForFreelance,
  getInvoicesForUser,
  getPaymentsForUser,
  getProjectsByIds,
} from "@/lib/data";
import { formatDate, formatMoney } from "@/lib/format";
import type { Commission } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Factures", robots: { index: false, follow: false } };

const providerLabel: Record<string, string> = {
  orange_money: "Orange Money",
  mtn_momo: "MTN MoMo",
  wave: "Wave",
  moov_money: "Moov Money",
  card: "Carte bancaire",
  genuka: "Genuka Pay",
};

function commissionState(commission: Commission) {
  if (commission.status === "paid") return { label: "Réglée", tone: "success" as const };
  if (commission.status === "waived") return { label: "Annulée", tone: "neutral" as const };
  if (new Date(commission.dueAt).getTime() < Date.now()) return { label: "En retard", tone: "danger" as const };
  return { label: "À régler", tone: "warning" as const };
}

export default async function FacturesPage() {
  const user = await requireUser();
  const [invoices, payments, commissions] = await Promise.all([
    getInvoicesForUser(user.id),
    getPaymentsForUser(user.id),
    user.role === "freelance" ? getCommissionsForFreelance(user.id) : Promise.resolve([]),
  ]);
  const projects = await getProjectsByIds(commissions.map((item) => item.projectId));
  const due = commissions.filter((item) => item.status === "due");
  const dueTotal = due.reduce((total, item) => total + item.amount, 0);

  return (
    <DashboardShell
      user={{ name: user.name, role: user.role }}
      active="/factures"
      title="Factures"
      description={
        user.role === "freelance"
          ? "Vos factures d'abonnement et la commission de 4 % due sur chaque mission terminée."
          : "Les factures de vos abonnements."
      }
    >
      <div className="space-y-6">
        {user.role === "freelance" ? (
          <Panel title="Commissions Taf Africa">
            <div className="px-5 py-5">
              <p className="text-base text-ink-soft">
                Le client vous règle directement. Quand il déclare la mission terminée, Taf Africa vous demande
                4 % du montant convenu, à régler sous {COMMISSION_DELAY_DAYS} jours.
              </p>
              {due.length > 0 ? (
                <p className="mt-3 text-base text-ink">
                  Reste à régler :{" "}
                  <span className="tnum font-medium">{formatMoney(dueTotal, due[0].currency)}</span>. Réglez chaque
                  commission en ligne, par Mobile Money ou par carte.
                </p>
              ) : null}
            </div>
            {commissions.length === 0 ? (
              <p className="px-5 py-5 text-base text-ink-soft">Aucune mission terminée pour le moment.</p>
            ) : (
              commissions.map((commission) => {
                const project = projects.get(commission.projectId);
                const state = commissionState(commission);
                return (
                  <div
                    key={commission.id}
                    className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-medium text-ink">{project?.title ?? "Mission"}</p>
                      <p className="text-[13px] text-muted">
                        {commission.number}, mission de {formatMoney(commission.missionAmount, commission.currency)},{" "}
                        {commission.status === "paid" && commission.paidAt
                          ? `réglée le ${formatDate(commission.paidAt)}`
                          : `échéance le ${formatDate(commission.dueAt)}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 sm:justify-end">
                      <span className="tnum text-base text-ink">{formatMoney(commission.amount, commission.currency)}</span>
                      <StatusPill tone={state.tone}>{state.label}</StatusPill>
                      {commission.status === "due" ? <PayCommissionButton commissionId={commission.id} /> : null}
                    </div>
                  </div>
                );
              })
            )}
          </Panel>
        ) : null}

        <Panel title="Abonnements">
          {invoices.length === 0 ? (
            <div className="px-5 py-5">
              <EmptyState title="Aucune facture" description="Une facture est émise à chaque activation de formule." />
            </div>
          ) : (
            invoices.map((invoice) => {
              const payment = payments.find((item) => item.id === invoice.paymentId);
              return (
                <div
                  key={invoice.id}
                  className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6"
                >
                  <div className="min-w-0">
                    <p className="tnum text-base font-medium text-ink">{invoice.number}</p>
                    <p className="text-[13px] text-muted">
                      Émise le {formatDate(invoice.issuedAt)}
                      {payment ? `, payée par ${providerLabel[payment.provider] ?? payment.provider}` : ""}
                    </p>
                  </div>
                  <span className="tnum text-base text-ink sm:text-right">
                    {formatMoney(invoice.amount, invoice.currency)}
                  </span>
                </div>
              );
            })
          )}
        </Panel>
      </div>
    </DashboardShell>
  );
}
