import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import { acceptQuoteAction, markQuoteStudiedAction } from "@/app/actions/quotes";
import { CompleteMissionForm } from "@/components/v2-forms";
import { Avatar, Card, EmptyState, StatusPill } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import {
  getClientProfilesByIds,
  getCommissionsForQuotes,
  getConversationsForUser,
  getFreelanceProfilesByIds,
  getProjectsByIds,
  getQuotesForClient,
  getQuotesForFreelance,
  getUserPlan,
  getUsersByIds,
} from "@/lib/data";
import { formatDate, formatMoney } from "@/lib/format";
import type { Quote } from "@/lib/types";

function quoteLabel(quote: Quote, viewer: "client" | "freelance" | "admin") {
  if (quote.completedAt) return { label: "Mission terminée", tone: "success" as const };
  switch (quote.status) {
    case "accepted":
      return { label: "Mission en cours", tone: "success" as const };
    case "studied":
      return { label: "Lue par le client", tone: "info" as const };
    case "rejected":
      return { label: "Refusée", tone: "danger" as const };
    case "withdrawn":
      return { label: "Retirée", tone: "neutral" as const };
    default:
      return viewer === "client" ? { label: "Nouvelle", tone: "warning" as const } : { label: "Envoyée", tone: "neutral" as const };
  }
}

export const dynamic = "force-dynamic";

export default async function OffresPage() {
  const user = await requireUser();
  const quotes = user.role === "client" ? await getQuotesForClient(user.id) : await getQuotesForFreelance(user.id);
  const projects = await getProjectsByIds(quotes.map((quote) => quote.projectId));
  const clientIds = [...projects.values()].map((project) => project.clientId);
  const [freelances, users, clients, commissions, conversations, viewerPlan] = await Promise.all([
    getFreelanceProfilesByIds(quotes.map((quote) => quote.freelanceId)),
    getUsersByIds([...quotes.map((quote) => quote.freelanceId), ...clientIds]),
    getClientProfilesByIds(clientIds),
    getCommissionsForQuotes(quotes.filter((quote) => quote.completedAt).map((quote) => quote.id)),
    getConversationsForUser(user.id),
    getUserPlan(user.id),
  ]);

  return (
    <DashboardShell
      user={{ name: user.name, role: user.role }}
      active="/offres"
      title={user.role === "client" ? "Offres reçues" : "Mes offres"}
      description={
        user.role === "client"
          ? "Étudiez chaque proposition. Vous réglez le freelance directement ; une fois le travail livré, déclarez la mission terminée."
          : "Suivez vos offres et les réponses des clients. Une mission terminée donne lieu à une commission de 4 %."
      }
    >
      {quotes.length === 0 ? (
        <EmptyState
          title="Aucune offre pour le moment"
          description="Quand une proposition sera envoyée, elle apparaîtra ici avec son statut et ses détails."
          action={
            <Link href="/projets" className="text-sm font-medium text-accent-deep hover:underline">
              Voir les projets disponibles
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {quotes.map((quote) => {
            const project = projects.get(quote.projectId);
            const freelance = freelances.get(quote.freelanceId);
            const freelancerUser = users.get(quote.freelanceId);
            const clientUser = project ? users.get(project.clientId) : undefined;
            const clientProfile = project ? clients.get(project.clientId) : undefined;
            // Une formule freelance payante révèle l'identité du client.
            const revealClient = viewerPlan.canSeeClient;
            const status = quoteLabel(quote, user.role);
            const commission = commissions.get(quote.id);
            const conversation = conversations.find(
              (item) => item.projectId === quote.projectId && item.freelanceId === quote.freelanceId,
            );

            return (
              <Card key={quote.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={status.tone}>{status.label}</StatusPill>
                      <StatusPill tone={quote.type === "premium" ? "warning" : "neutral"}>
                        {quote.type === "premium" ? "Premium · 15 crédits" : "Simple · 1 crédit"}
                      </StatusPill>
                    </div>
                    <h2 className="mt-3 text-lg font-medium text-ink">
                      {project?.title ?? "Projet"}
                    </h2>
                    <p className="mt-1 text-sm text-muted">Envoyée le {formatDate(quote.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="tnum text-lg font-display font-normal text-ink">
                      {formatMoney(quote.price, quote.currency)}
                    </p>
                    <p className="text-sm text-muted">{quote.deliveryDays} jours</p>
                  </div>
                </div>

                <p className="mt-4 rounded-panel bg-paper px-4 py-3 text-sm leading-relaxed text-ink-soft">
                  {quote.message}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={user.role === "client" ? freelancerUser?.name ?? "Freelance" : clientUser?.name ?? "Client"} />
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {user.role === "client"
                          ? freelancerUser?.name ?? "Freelance"
                          : revealClient
                            ? clientUser?.name ?? "Client"
                            : "Client masqué"}
                      </p>
                      <p className="text-xs text-muted">
                        {user.role === "client"
                          ? freelance?.title || "Freelance Taf Africa"
                          : revealClient
                            ? clientProfile?.companyName || "Client Taf Africa"
                            : "Abonnement requis pour voir le client"}
                      </p>
                      <p className="text-xs text-muted">
                        Pays :{" "}
                        {(user.role === "client" ? freelance?.country : clientProfile?.country) || "non renseigné"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {quote.studiedAt ? (
                      <span className="text-xs font-medium text-sky-700">
                        Lue par le client le {formatDate(quote.studiedAt)}
                      </span>
                    ) : null}
                    {conversation ? (
                      <Link
                        href={`/messagerie/${conversation.id}`}
                        className="rounded-ctl border border-line-strong px-4 py-2 text-sm font-medium text-ink press hover:border-ink/40"
                      >
                        Ouvrir le chat
                      </Link>
                    ) : null}
                    {user.role === "client" && quote.status === "sent" ? (
                      <form action={markQuoteStudiedAction}>
                        <input type="hidden" name="quoteId" value={quote.id} />
                        <button
                          type="submit"
                          className="rounded-ctl bg-ink px-4 py-2 text-sm font-medium text-paper press hover:bg-ink-soft"
                        >
                          Marquer comme étudiée
                        </button>
                      </form>
                    ) : null}
                    {user.role === "client" && quote.status === "accepted" && !quote.completedAt ? (
                      <CompleteMissionForm quoteId={quote.id} />
                    ) : null}
                    {user.role === "freelance" && commission ? (
                      <Link
                        href="/factures"
                        className="text-[15px] font-medium text-accent-deep underline-offset-4 hover:underline"
                      >
                        {commission.status === "due"
                          ? `Commission de ${formatMoney(commission.amount, commission.currency)} à régler`
                          : commission.status === "paid"
                            ? "Commission réglée"
                            : "Commission annulée"}
                      </Link>
                    ) : null}
                    {user.role === "client" && project?.status === "open" && quote.status !== "rejected" ? (
                      <form action={acceptQuoteAction}>
                        <input type="hidden" name="quoteId" value={quote.id} />
                        <button
                          type="submit"
                          className="rounded-ctl bg-accent-strong px-4 py-2 text-sm font-medium text-paper press hover:bg-accent-hover"
                        >
                          Accepter l&apos;offre
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
