import { DashboardShell } from "@/components/dashboard-shell";
import { PlanPicker } from "@/components/forms";
import { Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getCreditBalance, getPlans, getSubscription, getUserPlan } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AbonnementsPage() {
  const user = await requireUser();
  if (user.role !== "freelance") redirect("/tableau-de-bord");

  const [plans, currentPlan, subscription, credits] = await Promise.all([
    getPlans(),
    getUserPlan(user.id),
    getSubscription(user.id),
    getCreditBalance(user.id),
  ]);

  return (
    <DashboardShell
      user={{ name: user.name, role: user.role }}
      active="/abonnements"
      title="Abonnement et crédits"
      description="Une formule dure 30 jours. Une offre simple coûte 1 crédit, une offre premium 15."
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Formule actuelle" value={currentPlan.name} />
        <Stat label="Crédits disponibles" value={credits} />
        <Stat label="Fin de la formule" value={subscription ? formatDate(subscription.currentPeriodEnd) : "—"} />
      </div>

      <div className="mt-6">
        <h2 className="text-lg font-medium text-ink">{subscription ? "Renouveler ou changer de formule" : "Choisir une formule"}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Le paiement se fait en Mobile Money sur la page de Genuka Pay. Rien n&apos;est prélevé automatiquement : nous vous
          prévenons 3 jours avant la fin de votre formule.
        </p>
        <div className="mt-4">
          <PlanPicker plans={plans} currentCode={currentPlan.code} currentEnd={subscription?.currentPeriodEnd} />
        </div>
      </div>
    </DashboardShell>
  );
}
