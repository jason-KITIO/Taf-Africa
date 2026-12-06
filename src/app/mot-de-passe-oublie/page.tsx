import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/password-forms";
import { SiteFrame } from "@/components/site-frame";
import { getCurrentUser } from "@/lib/auth";

export const metadata = {
  title: "Mot de passe oublié",
  description: "Recevez un lien pour choisir un nouveau mot de passe Taf Africa.",
  robots: { index: false, follow: false },
};

export default async function MotDePasseOubliePage() {
  if (await getCurrentUser()) redirect("/tableau-de-bord");
  return (
    <SiteFrame>
      <AuthShell
        title="Un nouveau mot de passe en deux minutes."
        description="Indiquez l'adresse de votre compte. Vous recevrez un lien valable une heure."
        cues={[
          "Le lien n'est utilisable qu'une fois.",
          "Après le changement, vos autres sessions sont fermées.",
          "Rien reçu ? Regardez dans les indésirables, puis redemandez un lien.",
        ]}
        panelTitle="Mot de passe oublié"
        panelDescription="Nous vous envoyons un lien par e-mail."
      >
        <ForgotPasswordForm />
      </AuthShell>
    </SiteFrame>
  );
}
