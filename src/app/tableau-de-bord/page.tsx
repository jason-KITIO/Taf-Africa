import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import { Panel, SlotMeter, StatusPill, TextLink } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { VerifyEmailNotice } from "@/components/verify-email-notice";
import {
  getCountriesByUserIds,
  findUserById,
  getAdminStats,
  getCommissionsForFreelance,
  getConversationSummaries,
  getConversationsForUser,
  getCreditBalance,
  getCreditEntries,
  getProjectById,
  getProjectsForClient,
  getPublicProjects,
  getQuotesForClient,
  getQuotesForFreelance,
  getUserPlan,
  getUsersByIds,
} from "@/lib/data";
import { formatDate, formatMoney } from "@/lib/format";
import { projectState } from "@/lib/project-status";
import type { Project, Quote, QuoteStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tableau de bord", robots: { index: false, follow: false } };

function plural(n: number, one: string, many: string, none?: string) {
  if (n === 0 && none) return none;
  return `${n} ${n > 1 ? many : one}`;
}

const quoteStatus: Record<QuoteStatus, { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" }> = {
  sent: { label: "Envoyée", tone: "neutral" },
  studied: { label: "Lue", tone: "info" },
  accepted: { label: "Acceptée", tone: "success" },
  rejected: { label: "Refusée", tone: "danger" },
  withdrawn: { label: "Retirée", tone: "neutral" },
};

function ProjectRow({ project, showStatus }: { project: Project; showStatus?: boolean }) {
  return (
    <Link
      href={`/projets/${project.slug}`}
      className="group grid gap-3 px-5 py-4 transition-colors duration-150 hover:bg-paper sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate text-base font-medium text-ink group-hover:underline group-hover:underline-offset-4">
            {project.title}
          </p>
          {showStatus && !projectState(project).acceptsQuotes ? (
            <StatusPill tone={projectState(project).tone}>{projectState(project).label}</StatusPill>
          ) : null}
        </div>
        <SlotMeter taken={project.quotesCount} max={project.maxQuotes} className="mt-2" />
      </div>
      <p className="tnum text-base text-ink sm:text-right">
        {formatMoney(project.budgetMax, project.currency)}
        <span className="block text-[13px] text-muted">{project.deadlineDays} jours</span>
      </p>
    </Link>
  );
}

async function QuoteRow({ quote, viewer }: { quote: Quote; viewer: "client" | "freelance" }) {
  const [project, freelance] = await Promise.all([getProjectById(quote.projectId), findUserById(quote.freelanceId)]);
  const countries = await getCountriesByUserIds([quote.freelanceId, project?.clientId ?? ""]);
  const otherCountry = countries.get(viewer === "client" ? quote.freelanceId : project?.clientId ?? "");
  const status = viewer === "client" && quote.status === "sent" ? { label: "Nouvelle", tone: "warning" as const } : quoteStatus[quote.status];
  return (
    <div className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
      <div className="min-w-0">
        <p className="truncate text-base font-medium text-ink">
          {viewer === "client" ? freelance?.name ?? "Freelance" : project?.title ?? "Projet"}
        </p>
        <p className="truncate text-[13px] text-muted">
          {viewer === "client" ? project?.title : `Envoyée le ${formatDate(quote.createdAt)}`}
          {otherCountry ? ` · ${viewer === "client" ? "freelance" : "client"} : ${otherCountry}` : ""}
        </p>
      </div>
      <div className="flex items-center gap-3 sm:justify-end">
        <span className="tnum text-base text-ink">{formatMoney(quote.price, quote.currency)}</span>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </div>
    </div>
  );
}

async function Conversations({ userId }: { userId: string }) {
  const conversations = (await getConversationsForUser(userId)).slice(0, 4);
  const [users, summaries] = await Promise.all([
    getUsersByIds(conversations.map((item) => (item.clientId === userId ? item.freelanceId : item.clientId))),
    getConversationSummaries(conversations.map((item) => item.id), userId),
  ]);
  return (
    <Panel title="Messages" action={<TextLink href="/messagerie">Tout voir</TextLink>}>
      {conversations.length === 0 ? (
        <p className="px-5 py-5 text-base text-ink-soft">
          Une conversation s&apos;ouvre dès qu&apos;une offre est envoyée.
        </p>
      ) : (
        conversations.map((conversation) => {
          const otherId = conversation.clientId === userId ? conversation.freelanceId : conversation.clientId;
          const other = users.get(otherId);
          const last = summaries.get(conversation.id)?.last;
          const unread = last && last.senderId !== userId && !last.readAt;
          return (
            <Link
              key={conversation.id}
              href={`/messagerie/${conversation.id}`}
              className="flex items-start gap-3 px-5 py-4 transition-colors duration-150 hover:bg-paper"
            >
              <span
                aria-hidden="true"
                className={`mt-2 size-2 shrink-0 rounded-full ${unread ? "bg-accent-strong" : "bg-transparent"}`}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-base font-medium text-ink">{other?.name ?? "Membre"}</span>
                  <span className="shrink-0 text-[13px] text-muted">{formatDate(conversation.lastMessageAt)}</span>
                </span>
                <span className="mt-0.5 block truncate text-[15px] text-ink-soft">
                  {last ? last.body : "Pas encore de message"}
                </span>
                {unread ? <span className="sr-only">Non lu</span> : null}
              </span>
            </Link>
          );
        })
      )}
    </Panel>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const firstName = user.name.split(" ")[0];
  const verifyNotice = user.emailVerified ? null : <VerifyEmailNotice email={user.email} />;

  if (user.role === "client") {
    const [projects, quotes] = await Promise.all([getProjectsForClient(user.id), getQuotesForClient(user.id)]);
    const open = projects.filter((project) => project.status === "open");
    const toRead = quotes.filter((quote) => quote.status === "sent");
    const summary =
      projects.length === 0
        ? "Vous n'avez encore rien publié. Décrivez votre besoin : la publication est gratuite."
        : `${plural(open.length, "projet ouvert", "projets ouverts", "aucun projet ouvert")}, ${plural(toRead.length, "offre à lire", "offres à lire", "aucune offre à lire")}.`;

    return (
      <DashboardShell user={{ name: user.name, role: user.role }} active="/tableau-de-bord" title={`Bonjour ${firstName}`} description={summary}>
        <div className="space-y-6">
          {verifyNotice}
          <Panel title="Vos projets" action={projects.length ? <TextLink href="/projets/nouveau">Publier un autre projet</TextLink> : null}>
            {projects.length === 0 ? (
              <div className="px-5 py-6">
                <p className="max-w-lg text-base text-ink-soft">
                  Un projet reçoit entre 5 et 10 offres au maximum. Vous comparez les prix et les délais, puis vous choisissez.
                </p>
                <TextLink href="/projets/nouveau" className="mt-2">Publier un projet</TextLink>
              </div>
            ) : (
              projects.slice(0, 5).map((project) => <ProjectRow key={project.id} project={project} showStatus />)
            )}
          </Panel>

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
            <Panel title="Offres à lire" action={<TextLink href="/offres">Toutes les offres</TextLink>}>
              {toRead.length === 0 ? (
                <p className="px-5 py-5 text-base text-ink-soft">Aucune offre en attente de lecture.</p>
              ) : (
                toRead.slice(0, 4).map((quote) => <QuoteRow key={quote.id} quote={quote} viewer="client" />)
              )}
            </Panel>
            <Conversations userId={user.id} />
          </div>
        </div>
      </DashboardShell>
    );
  }

  if (user.role === "freelance") {
    const [plan, credits, quotes, publicProjects, allEntries, commissions] = await Promise.all([
      getUserPlan(user.id),
      getCreditBalance(user.id),
      getQuotesForFreelance(user.id),
      getPublicProjects(),
      getCreditEntries(user.id),
      getCommissionsForFreelance(user.id),
    ]);
    const accepted = quotes.filter((quote) => quote.status === "accepted").length;
    const projects = publicProjects
      .filter((project) => project.quotesCount < project.maxQuotes && !quotes.some((quote) => quote.projectId === project.id))
      .slice(0, 4);
    const entries = allEntries.slice(0, 4);
    const dueCommissions = commissions.filter((item) => item.status === "due");
    const dueTotal = dueCommissions.reduce((total, item) => total + item.amount, 0);

    return (
      <DashboardShell
        user={{ name: user.name, role: user.role }}
        active="/tableau-de-bord"
        title={`Bonjour ${firstName}`}
        description={`${plural(credits, "crédit disponible", "crédits disponibles")}, ${plural(quotes.length, "offre envoyée", "offres envoyées")}, ${plural(accepted, "acceptée", "acceptées", "aucune acceptée")}.`}
      >
        <div className="space-y-6">
          {verifyNotice}
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
            <Panel title="Projets où il reste de la place" action={<TextLink href="/projets">Tous les projets</TextLink>}>
              {projects.length === 0 ? (
                <p className="px-5 py-5 text-base text-ink-soft">Vous avez répondu à tous les projets ouverts. Revenez plus tard.</p>
              ) : (
                projects.map((project) => <ProjectRow key={project.id} project={project} />)
              )}
            </Panel>

            <div className="space-y-6">
            {dueCommissions.length > 0 ? (
              <Panel title="Commission à régler">
                <div className="px-5 py-5">
                  <p className="tnum font-display text-[32px] leading-none text-ink">
                    {formatMoney(dueTotal, dueCommissions[0].currency)}
                  </p>
                  <p className="mt-3 text-base text-ink-soft">
                    4 % sur {plural(dueCommissions.length, "mission terminée", "missions terminées")}.
                  </p>
                  <TextLink href="/factures" className="mt-2">Voir le détail</TextLink>
                </div>
              </Panel>
            ) : null}
            <Panel title="Crédits">
              <div className="px-5 py-5">
                <p className="tnum font-display text-[56px] leading-none text-ink">{credits}</p>
                <p className="mt-3 text-base text-ink-soft">
                  {plan.code !== "none" ? `Formule ${plan.name}, ${plan.monthlyCredits} crédits tous les 30 jours.` : "Aucune formule active."}
                </p>
                <p className="mt-1 text-[13px] text-muted">Offre simple : 1 crédit. Offre premium : 15 crédits.</p>
                <TextLink href="/abonnements" className="mt-2">Changer de formule</TextLink>
              </div>
              {entries.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <span className="min-w-0 truncate text-[15px] text-ink-soft">{entry.note}</span>
                  <span className={`tnum shrink-0 text-[15px] font-medium ${entry.delta > 0 ? "text-emerald-700" : "text-ink"}`}>
                    {entry.delta > 0 ? "+" : ""}
                    {entry.delta}
                  </span>
                </div>
              ))}
            </Panel>
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
            <Panel title="Vos offres" action={<TextLink href="/offres">Toutes vos offres</TextLink>}>
              {quotes.length === 0 ? (
                <p className="px-5 py-5 text-base text-ink-soft">Vous n&apos;avez pas encore envoyé d&apos;offre.</p>
              ) : (
                quotes.slice(0, 4).map((quote) => <QuoteRow key={quote.id} quote={quote} viewer="freelance" />)
              )}
            </Panel>
            <Conversations userId={user.id} />
          </div>
        </div>
      </DashboardShell>
    );
  }

  const stats = await getAdminStats();
  const links = [
    { href: "/admin/users", label: "Utilisateurs", value: stats.users },
    { href: "/admin/projects", label: "Projets", value: stats.projects },
    { href: "/admin/reports", label: "Signalements" },
    { href: "/admin/verifications", label: "Vérifications" },
    { href: "/admin/disputes", label: "Litiges" },
    { href: "/admin/payments", label: "Abonnements" },
  ];

  return (
    <DashboardShell
      user={{ name: user.name, role: user.role }}
      active="/tableau-de-bord"
      title={`Bonjour ${firstName}`}
      description={`${plural(stats.users, "compte", "comptes")}, ${plural(stats.projects, "projet", "projets")} sur la plateforme.`}
    >
      <Panel title="Administration">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="flex min-h-14 items-center justify-between gap-4 px-5 transition-colors duration-150 hover:bg-paper">
            <span className="text-base font-medium text-ink">{link.label}</span>
            {"value" in link ? <span className="tnum text-base text-muted">{link.value}</span> : null}
          </Link>
        ))}
      </Panel>
    </DashboardShell>
  );
}
