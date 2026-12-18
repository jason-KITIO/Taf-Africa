import type { Metadata } from "next";
import { SHARE_IMAGE } from "@/lib/site";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFrame } from "@/components/site-frame";
import { QuoteForm, ReportForm } from "@/components/forms";
import { Avatar, ButtonLink, Card, SectionHeading, StatusPill } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import {
  findUserById,
  getClientProfile,
  getConversationFor,
  getCreditBalance,
  getPremiumQuoteCount,
  getProjectById,
  getQuotesForFreelance,
  getRecommendedFreelancers,
  getUserPlan,
  incrementProjectViews,
} from "@/lib/data";
import { formatDate, formatMoney } from "@/lib/format";
import { projectState } from "@/lib/project-status";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectById(slug);
  if (!project || project.status === "hidden") return { title: "Projet introuvable", robots: { index: false } };
  const free = Math.max(0, project.maxQuotes - project.quotesCount);
  const budget = `${formatMoney(project.budgetMin, project.currency)} à ${formatMoney(project.budgetMax, project.currency)}`;
  const summary = project.description.length > 140 ? `${project.description.slice(0, 137).trimEnd()}…` : project.description;
  const description = `${budget}, livraison en ${project.deadlineDays} jours. ${free ? `${free} place${free > 1 ? "s" : ""} d'offre libre${free > 1 ? "s" : ""}.` : "Complet."} ${summary}`;
  return {
    title: project.title,
    description,
    alternates: { canonical: `/projets/${project.slug}` },
    robots: project.status === "open" ? undefined : { index: false, follow: true },
    openGraph: { images: [SHARE_IMAGE], type: "article", title: project.title, description, url: `/projets/${project.slug}`, publishedTime: project.publishedAt },
    twitter: { card: "summary_large_image", title: project.title, description, images: [SHARE_IMAGE] },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await getProjectById(slug);
  if (!project || project.status === "hidden") notFound();
  const user = await getCurrentUser();
  if (user?.id !== project.clientId) await incrementProjectViews(project.id);

  const isFreelance = user?.role === "freelance";
  const [client, clientProfile, viewerPlan, myQuotes, credits, conversation, recommended, premiumCount] = await Promise.all([
    findUserById(project.clientId),
    getClientProfile(project.clientId),
    user ? getUserPlan(user.id) : Promise.resolve(null),
    isFreelance ? getQuotesForFreelance(user.id) : Promise.resolve([]),
    isFreelance ? getCreditBalance(user.id) : Promise.resolve(0),
    user ? getConversationFor(project.id, user.id) : Promise.resolve(undefined),
    getRecommendedFreelancers(project),
    isFreelance ? getPremiumQuoteCount(project.id) : Promise.resolve(0),
  ]);
  // Les coordonnées du client se débloquent avec une formule freelance payante.
  const revealClient = Boolean(user && (user.role === "admin" || (isFreelance && viewerPlan?.canSeeClient)));
  const myQuote = myQuotes.find((quote) => quote.projectId === project.id);
  const state = projectState(project);

  return (
    <SiteFrame>
      <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <Link href="/projets" className="text-sm font-medium text-muted transition hover:text-accent-deep">
          ← Tous les projets
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={state.tone}>{state.label}</StatusPill>
              <span className="text-sm text-muted">Publié le {formatDate(project.publishedAt)}</span>
              <span className="text-sm text-muted">· {project.viewsCount} vues</span>
            </div>
            <h1 className="mt-4 text-3xl font-display font-normal leading-tight tracking-[-0.03em] text-ink sm:text-4xl">
              {project.title}
            </h1>
            <p className="mt-5 text-base leading-relaxed text-ink-soft">{project.description}</p>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              <Card className="p-4">
                <p className="text-[13px] font-medium text-muted">Budget</p>
                <p className="tnum mt-1 text-lg font-display font-normal text-ink">
                  {formatMoney(project.budgetMin, project.currency)} – {formatMoney(project.budgetMax, project.currency)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-[13px] font-medium text-muted">Délai</p>
                <p className="tnum mt-1 text-lg font-display font-normal text-ink">{project.deadlineDays} jours</p>
              </Card>
              <Card className="p-4">
                <p className="text-[13px] font-medium text-muted">Offres reçues</p>
                <p className="tnum mt-1 text-lg font-display font-normal text-ink">
                  {project.quotesCount} / {project.maxQuotes}
                </p>
              </Card>
            </div>

            <div className="mt-8">
              <SectionHeading title="Compétences recherchées" />
              <div className="mt-3 flex flex-wrap gap-2">
                {project.skills.map((skill) => (
                  <span key={skill} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink-soft">
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            {project.attachmentNames.length > 0 ? (
              <div className="mt-8">
                <SectionHeading title="Fichiers joints" />
                <ul className="mt-3 space-y-2">
                  {project.attachmentNames.map((file) => (
                    <li key={file} className="flex items-center justify-between rounded-panel border border-line bg-surface px-4 py-3 text-sm">
                      <span className="font-medium text-ink">{file}</span>
                      <span className="text-muted">Démo</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-10 border-t border-line pt-8">
              <SectionHeading title="Freelances recommandés" description="Classement basé sur les compétences, la ville et la réputation." />
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {recommended.map((entry) => (
                  <Card key={entry.profile.userId} className="p-4">
                    <div className="flex items-center gap-2">
                      <Avatar name={entry.name} />
                      {entry.profile.verified ? <StatusPill tone="success">Vérifié</StatusPill> : null}
                    </div>
                    <Link href={`/freelances/${entry.profile.slug}`} className="mt-3 block font-medium text-ink hover:text-accent-deep">
                      {entry.name}
                    </Link>
                    <p className="mt-1 text-sm text-muted">
                      {entry.profile.title || "Freelance"}
                      {entry.profile.country ? ` · ${entry.profile.country}` : ""}
                    </p>
                    <p className="mt-2 text-xs text-muted">{entry.reason}{entry.reviewCount ? ` · ${entry.rating}/5` : ""}</p>
                  </Card>
                ))}
              </div>
            </div>

            <div className="mt-10 border-t border-line pt-8">
              <SectionHeading title="Client" description="Les coordonnées ne sont visibles qu'avec un abonnement actif." />
              <Card className="mt-4">
                <div className="flex items-center gap-3">
                  <Avatar name={client?.name ?? "Client"} />
                  <div>
                    <p className="font-medium text-ink">{client?.name ?? "Client Taf Africa"}</p>
                    <p className="text-sm text-muted">
                      {revealClient
                        ? `${clientProfile?.companyName || "Client"} · ${[clientProfile?.city, clientProfile?.country].filter(Boolean).join(", ") || "Afrique"}`
                        : `Pays : ${clientProfile?.country || "non renseigné"} · profil masqué`}
                    </p>
                  </div>
                </div>
                {revealClient ? (
                  <p className="mt-4 text-sm text-ink-soft">
                    {clientProfile?.phone || "Téléphone transmis par e-mail quand une offre est acceptée"}
                  </p>
                ) : (
                  <div className="mt-4 rounded-panel bg-sand/60 px-4 py-3 text-sm text-muted">
                    Activez une formule freelance pour voir les coordonnées du client. En attendant, échangez par la messagerie.
                  </div>
                )}
              </Card>
            </div>

            <div className="mt-10 border-t border-line pt-8">
              <SectionHeading title="Signaler ce projet" description="La modération examine chaque signalement." />
              <div className="mt-4 max-w-xl">
                <ReportForm projectId={project.id} />
              </div>
            </div>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <Card className="p-5">
              {!user ? (
                <>
                  <h2 className="text-lg font-medium text-ink">Prêt à répondre ?</h2>
                  <p className="mt-2 text-sm text-muted">Créez un compte freelance pour envoyer une offre avec vos crédits.</p>
                  <div className="mt-4 grid gap-2">
                    <ButtonLink href="/inscription?role=freelance" className="w-full">Créer un compte</ButtonLink>
                    <ButtonLink href="/connexion" variant="secondary" className="w-full">Se connecter</ButtonLink>
                  </div>
                </>
              ) : user.role === "client" ? (
                <>
                  <h2 className="text-lg font-medium text-ink">Votre annonce</h2>
                  <p className="mt-2 text-sm text-muted">
                    {project.status === "open" && !state.acceptsQuotes
                      ? `Vous avez reçu les ${project.maxQuotes} offres possibles. Choisissez celle qui vous convient pour attribuer le projet.`
                      : "Vous recevez les offres dans votre espace client."}
                  </p>
                  <ButtonLink href="/offres" className="mt-4 w-full">Voir les offres reçues</ButtonLink>
                </>
              ) : user.role === "admin" ? (
                <>
                  <h2 className="text-lg font-medium text-ink">Modération</h2>
                  <ButtonLink href="/admin/projects" className="mt-4 w-full">Gérer ce projet</ButtonLink>
                </>
              ) : myQuote ? (
                <>
                  <h2 className="text-lg font-medium text-ink">Offre envoyée</h2>
                  <p className="mt-2 text-sm text-muted">
                    Statut : {myQuote.status === "studied" ? "offre étudiée par le client" : myQuote.status}.
                  </p>
                  {conversation ? (
                    <ButtonLink href={`/messagerie/${conversation.id}`} className="mt-4 w-full">Ouvrir la conversation</ButtonLink>
                  ) : null}
                </>
              ) : !state.acceptsQuotes ? (
                <>
                  <h2 className="text-lg font-medium text-ink">{state.label}</h2>
                  <p className="mt-2 text-sm text-muted">
                    {project.status === "open"
                      ? `Ce projet a reçu ses ${project.maxQuotes} offres. Le client choisit maintenant son freelance.`
                      : "Ce projet n'accepte plus d'offres."}
                  </p>
                  <ButtonLink href="/projets" variant="secondary" className="mt-4 w-full">Voir d&apos;autres projets</ButtonLink>
                </>
              ) : (
                <QuoteForm projectId={project.id} credits={credits} premiumCount={premiumCount} />
              )}
            </Card>
          </aside>
        </div>
      </div>
    </SiteFrame>
  );
}
