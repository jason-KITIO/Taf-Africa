import { AuthForm } from "@/components/forms";
import {
  AuthDivider,
  AuthShell,
  DemoAccounts,
  GoogleAuthLink,
} from "@/components/auth-shell";
import { SiteFrame } from "@/components/site-frame";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Connexion",
  description: "Connectez-vous à votre espace Taf Africa.",
};

const notices: Record<string, { ok: boolean; text: string }> = {
  reinitialise: { ok: true, text: "Mot de passe changé. Connectez-vous avec le nouveau." },
  "google-config": { ok: false, text: "La connexion Google n'est pas encore configurée." },
  "google-auth": { ok: false, text: "La connexion Google a échoué. Réessayez ou utilisez votre e-mail." },
};

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ reinitialise?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/tableau-de-bord");
  const params = await searchParams;
  const notice = params.reinitialise ? notices.reinitialise : params.error ? notices[params.error] ?? notices["google-auth"] : null;

  return (
    <SiteFrame>
      <AuthShell
        title="Reprenez le fil de vos projets."
        description="Retrouvez vos offres, vos échanges et votre espace de travail Taf Africa."
        cues={[
          "Consultez les missions et les profils sans frais.",
          "Retrouvez vos offres, vos crédits et vos conversations au même endroit.",
          "Le paiement Mobile Money et par carte reste disponible pour vos abonnements.",
        ]}
        panelTitle="Votre compte"
        panelDescription="Connectez-vous avec votre adresse e-mail ou avec Google."
        footer={
          <>
            <AuthDivider />
            <GoogleAuthLink label="Continuer avec Google" />
            <DemoAccounts />
          </>
        }
      >
        {notice ? (
          <p
            role="status"
            className={`mb-5 rounded-panel border px-3.5 py-2.5 text-sm font-medium ${notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}
          >
            {notice.text}
          </p>
        ) : null}
        <AuthForm mode="login" />
      </AuthShell>
    </SiteFrame>
  );
}
