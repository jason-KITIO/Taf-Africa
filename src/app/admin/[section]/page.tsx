import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import {
  adjustCreditsAction,
  moderateProjectAction,
  expireSubscriptionsAction,
  resolveReportAction,
  toggleBanAction,
} from "@/app/actions/admin";
import { resolveDisputeAction, setCommissionStatusAction, verifyProfileAction } from "@/app/actions/v2";
import { AdminClientForm, AdminImportForm, AdminProjectForm } from "@/components/admin-forms";
import { Avatar, Card, EmptyState, Stat, StatusPill } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import {
  getAdminStats,
  getAllCommissions,
  getAllDisputes,
  getAllPayments,
  getAllProjects,
  getAllReports,
  getAllUsers,
  getCategories,
  getCreditBalances,
  getFreelanceProfilesByIds,
  getProjectsByIds,
  getUsersByIds,
} from "@/lib/data";
import { formatDate, formatMoney } from "@/lib/format";
import { projectState } from "@/lib/project-status";

export const dynamic = "force-dynamic";

const sections = {
  creation: { title: "Création", description: "Créer des clients et publier des projets pour eux." },
  users: { title: "Utilisateurs", description: "Comptes, rôles, suspension et solde de crédits." },
  projects: { title: "Projets", description: "Visibility, clos et modération des annonces." },
  reports: { title: "Signalements", description: "Traitement des alertes de la communauté." },
  payments: { title: "Abonnements", description: "Abonnements, factures et renouvellements des freelances." },
  verifications: { title: "Vérifications", description: "Badges d'identité des freelances." },
  commissions: { title: "Commissions", description: "Commissions de 4 % dues par les freelances sur les missions terminées." },
  disputes: { title: "Litiges", description: "Désaccords entre clients et freelances sur une mission." },
} as const;

type Section = keyof typeof sections;

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!(section in sections)) notFound();
  const activeSection = section as Section;
  const user = await requireRole("admin");
  const stats = await getAdminStats();

  return (
    <DashboardShell
      user={{ name: user.name, role: user.role }}
      active={`/admin/${activeSection}`}
      title={sections[activeSection].title}
      description={sections[activeSection].description}
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Utilisateurs" value={stats.users} />
        <Stat label="Projets" value={stats.projects} />
        <Stat label="Signalements ouverts" value={stats.openReports} />
        <Stat label="Volume encaissé" value={formatMoney(stats.revenue, "XAF")} />
      </div>

      <div className="mt-6">
        {activeSection === "creation" ? <CreationSection /> : null}
        {activeSection === "users" ? <UsersSection currentAdminId={user.id} /> : null}
        {activeSection === "projects" ? <ProjectsSection /> : null}
        {activeSection === "reports" ? <ReportsSection /> : null}
        {activeSection === "payments" ? <PaymentsSection /> : null}
        {activeSection === "verifications" ? <VerificationsSection /> : null}
        {activeSection === "commissions" ? <CommissionsSection /> : null}
        {activeSection === "disputes" ? <DisputesSection /> : null}
      </div>
    </DashboardShell>
  );
}

async function CreationSection() {
  const [allUsers, allCategories] = await Promise.all([getAllUsers(), getCategories()]);
  const clients = allUsers
    .filter((user) => user.role === "client")
    .map((user) => ({ id: user.id, name: user.name, email: user.email }));
  const categories = allCategories.map((category) => ({ slug: category.slug, name: category.name }));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="text-base font-medium text-ink">Créer un client</h2>
        <p className="mt-1 text-sm text-muted">Le client pourra se connecter avec le mot de passe choisi.</p>
        <div className="mt-4">
          <AdminClientForm />
        </div>
      </Card>
      <Card>
        <h2 className="text-base font-medium text-ink">Créer un projet</h2>
        <p className="mt-1 text-sm text-muted">Le projet est publié au nom du client sélectionné.</p>
        <div className="mt-4">
          <AdminProjectForm clients={clients} categories={categories} />
        </div>
      </Card>
      <Card className="lg:col-span-2">
        <h2 className="text-base font-medium text-ink">Importer des clients et des projets</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Un fichier CSV (Excel : « Enregistrer sous », CSV séparateur point-virgule). Une ligne par projet avec son
          client ; une ligne sans titre de projet crée seulement le client. Budgets en euros. Les clients importés
          choisissent leur mot de passe avec « Mot de passe oublié ». Relancer le même fichier ne crée pas de doublon. Les colonnes client_date_creation et projet_date_creation (AAAA-MM-JJ) sont facultatives : vides, la date du jour est prise.
        </p>
        <p className="mt-2 text-sm">
          <a href="/modeles/import-clients-projets.csv" download className="font-medium text-accent-deep hover:underline">
            Télécharger le modèle
          </a>
          <span className="text-muted"> · Catégories acceptées : {categories.map((category) => category.slug).join(", ")}</span>
        </p>
        <div className="mt-4 max-w-xl">
          <AdminImportForm />
        </div>
      </Card>
    </div>
  );
}

async function UsersSection({ currentAdminId }: { currentAdminId: string }) {
  const [users, balances] = await Promise.all([getAllUsers(), getCreditBalances()]);
  return (
    <div className="space-y-3">
      {users.map((user) => {
        const balance = balances.get(user.id) ?? 0;
        return (
          <Card key={user.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <Avatar name={user.name} />
                <div>
                  <p className="font-medium text-ink">{user.name}</p>
                  <p className="text-sm text-muted">{user.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone={user.role === "admin" ? "info" : "neutral"}>{user.role}</StatusPill>
                {user.banned ? <StatusPill tone="danger">Suspendu</StatusPill> : null}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
              <p className="tnum text-sm text-muted">
                Solde : <strong className="text-ink">{balance} crédits</strong>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <form action={adjustCreditsAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="userId" value={user.id} />
                  <input name="delta" type="number" className="w-20 rounded-ctl border border-line bg-paper px-2.5 py-1.5 text-sm" defaultValue={10} />
                  <button type="submit" className="rounded-ctl border border-line-strong px-3.5 py-1.5 text-sm font-medium text-ink press">
                    Ajuster
                  </button>
                </form>
                {user.id !== currentAdminId ? (
                  <form action={toggleBanAction}>
                    <input type="hidden" name="userId" value={user.id} />
                    <input type="hidden" name="banned" value={user.banned ? "false" : "true"} />
                    <button type="submit" className="rounded-ctl border border-red-200 px-3.5 py-1.5 text-sm font-medium text-red-700 press">
                      {user.banned ? "Réactiver" : "Suspendre"}
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

async function ProjectsSection() {
  const projects = await getAllProjects();
  return (
    <div className="space-y-3">
      {projects.map((project) => (
        <Card key={project.id}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-medium text-ink">{project.title}</p>
              <p className="mt-1 text-sm text-muted">
                Publié le {formatDate(project.publishedAt)} · {project.quotesCount} offres · {project.viewsCount} vues
              </p>
            </div>
            <StatusPill tone={projectState(project).tone}>{projectState(project).label}</StatusPill>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <form action={moderateProjectAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="status" value={project.status === "hidden" ? "open" : "hidden"} />
              <button type="submit" className="rounded-ctl border border-line-strong px-3.5 py-1.5 text-sm font-medium text-ink press">
                {project.status === "hidden" ? "Réouvrir" : "Masquer"}
              </button>
            </form>
          </div>
        </Card>
      ))}
    </div>
  );
}

async function ReportsSection() {
  const reports = await getAllReports();
  if (reports.length === 0) {
    return <EmptyState title="Aucun signalement" description="Les signalements de la communauté apparaîtront ici." />;
  }
  return (
    <div className="space-y-3">
      {reports.map((report) => (
        <Card key={report.id}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-ink">{report.reason}</p>
                <StatusPill tone={report.status === "open" ? "warning" : "success"}>{report.status}</StatusPill>
              </div>
              <p className="mt-1 text-sm text-muted">
                {report.targetType} · {report.targetId} · {formatDate(report.createdAt)}
              </p>
              {report.details ? <p className="mt-2 text-sm text-ink-soft">{report.details}</p> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <form action={resolveReportAction}>
                <input type="hidden" name="reportId" value={report.id} />
                <input type="hidden" name="status" value="resolved" />
                <button type="submit" className="rounded-ctl bg-ink px-3.5 py-1.5 text-sm font-medium text-paper press">
                  Résoudre
                </button>
              </form>
              <form action={resolveReportAction}>
                <input type="hidden" name="reportId" value={report.id} />
                <input type="hidden" name="status" value="dismissed" />
                <button type="submit" className="rounded-ctl border border-line-strong px-3.5 py-1.5 text-sm font-medium text-ink press">
                  Rejeter
                </button>
              </form>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

async function VerificationsSection() {
  const users = (await getAllUsers()).filter((user) => user.role === "freelance");
  const profileMap = await getFreelanceProfilesByIds(users.map((user) => user.id));
  return (
    <div className="space-y-3">
      {users.map((user) => {
        const profile = profileMap.get(user.id);
        return (
          <Card key={user.id}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Avatar name={user.name} />
                <div>
                  <p className="font-medium text-ink">{user.name}</p>
                  <p className="text-sm text-muted">{profile?.title || "Profil incomplet"}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {user.identityVerified ? <StatusPill tone="success">Vérifié</StatusPill> : <StatusPill tone="warning">À vérifier</StatusPill>}
                <form action={verifyProfileAction}>
                  <input type="hidden" name="userId" value={user.id} />
                  <input type="hidden" name="verified" value={user.identityVerified ? "false" : "true"} />
                  <button type="submit" className="rounded-ctl border border-line-strong px-3.5 py-1.5 text-sm font-medium text-ink press">
                    {user.identityVerified ? "Retirer le badge" : "Vérifier"}
                  </button>
                </form>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

async function DisputesSection() {
  const disputes = await getAllDisputes();
  const disputeProjects = await getProjectsByIds(disputes.map((dispute) => dispute.projectId));
  if (disputes.length === 0) {
    return <EmptyState title="Aucun litige" description="Les litiges ouverts apparaîtront ici." />;
  }
  return (
    <div className="space-y-3">
      {disputes.map((dispute) => {
        const project = disputeProjects.get(dispute.projectId);
        const tone = dispute.status === "open" ? "warning" : dispute.status === "resolved" ? "success" : "neutral";
        return (
          <Card key={dispute.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-ink">{dispute.reason}</p>
                  <StatusPill tone={tone}>{dispute.status}</StatusPill>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {project?.title ?? "Mission"} · {formatDate(dispute.createdAt)}
                </p>
                {dispute.details ? <p className="mt-2 text-sm text-ink-soft">{dispute.details}</p> : null}
              </div>
              {dispute.status === "open" || dispute.status === "reviewing" ? (
                <div className="flex flex-wrap gap-2">
                  <form action={resolveDisputeAction}>
                    <input type="hidden" name="disputeId" value={dispute.id} />
                    <input type="hidden" name="status" value="resolved" />
                    <button type="submit" className="rounded-ctl bg-ink px-3.5 py-1.5 text-sm font-medium text-paper press">
                      Marquer résolu
                    </button>
                  </form>
                  <form action={resolveDisputeAction}>
                    <input type="hidden" name="disputeId" value={dispute.id} />
                    <input type="hidden" name="status" value="rejected" />
                    <button type="submit" className="rounded-ctl border border-red-200 px-3.5 py-1.5 text-sm font-medium text-red-700 press">
                      Rejeter
                    </button>
                  </form>
                </div>
              ) : null}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

const commissionTone = { due: "warning", paid: "success", waived: "neutral" } as const;
const commissionLabel = { due: "À régler", paid: "Réglée", waived: "Annulée" } as const;

function isOverdue(status: string, dueAt: string) {
  return status === "due" && new Date(dueAt).getTime() < Date.now();
}

async function CommissionsSection() {
  const commissions = await getAllCommissions();
  const [commissionProjects, freelancers] = await Promise.all([
    getProjectsByIds(commissions.map((item) => item.projectId)),
    getUsersByIds(commissions.map((item) => item.freelanceId)),
  ]);
  if (commissions.length === 0) {
    return (
      <EmptyState
        title="Aucune commission"
        description="Une commission apparaît quand un client déclare une mission terminée."
      />
    );
  }
  const due = commissions.filter((item) => item.status === "due");
  const dueTotal = due.reduce((total, item) => total + item.amount, 0);
  return (
    <div className="space-y-3">
      <p className="text-base text-ink-soft">
        {due.length} commission{due.length > 1 ? "s" : ""} à régler, {formatMoney(dueTotal, due[0]?.currency ?? "EUR")} au total.
        Le freelance règle en ligne depuis ses factures. Marquez une commission réglée seulement s&apos;il a payé autrement.
      </p>
      {commissions.map((commission) => {
        const project = commissionProjects.get(commission.projectId);
        const freelance = freelancers.get(commission.freelanceId);
        const overdue = isOverdue(commission.status, commission.dueAt);
        return (
          <Card key={commission.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="tnum font-medium text-ink">{commission.number}</p>
                  <StatusPill tone={overdue ? "danger" : commissionTone[commission.status]}>
                    {overdue ? "En retard" : commissionLabel[commission.status]}
                  </StatusPill>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {freelance?.name ?? "Freelance"}, « {project?.title ?? "Mission"} », mission de{" "}
                  {formatMoney(commission.missionAmount, commission.currency)}
                </p>
                <p className="mt-1 text-sm text-muted">
                  Échéance le {formatDate(commission.dueAt)}
                  {commission.remindersSent > 0 ? `, ${commission.remindersSent} rappel${commission.remindersSent > 1 ? "s" : ""} envoyé${commission.remindersSent > 1 ? "s" : ""}` : ""}
                  {commission.paidAt ? `, réglée le ${formatDate(commission.paidAt)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="tnum font-display text-lg text-ink">{formatMoney(commission.amount, commission.currency)}</p>
                {commission.status === "due" ? (
                  <>
                    <form action={setCommissionStatusAction}>
                      <input type="hidden" name="commissionId" value={commission.id} />
                      <input type="hidden" name="status" value="paid" />
                      <button type="submit" className="rounded-ctl bg-ink px-3.5 py-1.5 text-sm font-medium text-paper press">
                        Marquer réglée
                      </button>
                    </form>
                    <form action={setCommissionStatusAction}>
                      <input type="hidden" name="commissionId" value={commission.id} />
                      <input type="hidden" name="status" value="waived" />
                      <button type="submit" className="rounded-ctl border border-line-strong px-3.5 py-1.5 text-sm font-medium text-ink press">
                        Annuler
                      </button>
                    </form>
                  </>
                ) : (
                  <form action={setCommissionStatusAction}>
                    <input type="hidden" name="commissionId" value={commission.id} />
                    <input type="hidden" name="status" value="due" />
                    <button type="submit" className="rounded-ctl border border-line-strong px-3.5 py-1.5 text-sm font-medium text-ink press">
                      Remettre à régler
                    </button>
                  </form>
                )}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

async function PaymentsSection() {
  const payments = await getAllPayments();
  return (
    <div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-medium text-ink">Fins de formule</h2>
            <p className="mt-1 text-sm text-muted">Termine les formules arrivées à échéance sans nouveau paiement. La tâche quotidienne le fait déjà à 6 h.</p>
          </div>
          <form action={expireSubscriptionsAction}>
            <button type="submit" className="rounded-ctl bg-accent-strong px-4 py-2 text-sm font-medium text-paper press">
              Traiter les fins de formule
            </button>
          </form>
        </div>
      </Card>
      <div className="mt-4 space-y-3">
        {payments.map((payment) => (
          <Card key={payment.id}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="tnum font-medium text-ink">{formatMoney(payment.amount, payment.currency)}</p>
                <p className="mt-1 text-sm text-muted">
                  {payment.kind === "commission" ? "Commission" : payment.planCode ?? "Paiement"} · {payment.provider === "genuka" ? "Genuka Pay" : payment.provider.replace("_", " ")} · {payment.status === "succeeded" ? "payé" : payment.status === "pending" ? "en attente" : "échoué"} · {formatDate(payment.createdAt)}
                </p>
              </div>
              <StatusPill tone={payment.status === "succeeded" ? "success" : "warning"}>{payment.status}</StatusPill>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
