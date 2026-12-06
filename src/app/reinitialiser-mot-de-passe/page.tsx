import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ResetPasswordForm } from "@/components/password-forms";
import { SiteFrame } from "@/components/site-frame";

export const metadata = {
  title: "Nouveau mot de passe",
  robots: { index: false, follow: false },
};

export default async function ReinitialiserPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  const valid = Boolean(token) && !error;
  return (
    <SiteFrame>
      <AuthShell
        title="Choisissez un nouveau mot de passe."
        description="Au moins 8 caractères. Évitez un mot de passe déjà utilisé ailleurs."
        cues={["Vos autres sessions seront fermées.", "Vous vous reconnecterez ensuite avec le nouveau mot de passe."]}
        panelTitle="Nouveau mot de passe"
        panelDescription={valid ? "Saisissez-le deux fois." : "Ce lien n'est plus valable."}
      >
        {valid ? (
          <ResetPasswordForm token={token!} />
        ) : (
          <p className="text-base text-ink-soft">
            Le lien a expiré ou a déjà servi.{" "}
            <Link href="/mot-de-passe-oublie" className="font-medium text-accent-deep hover:underline">
              Demander un nouveau lien
            </Link>
          </p>
        )}
      </AuthShell>
    </SiteFrame>
  );
}
