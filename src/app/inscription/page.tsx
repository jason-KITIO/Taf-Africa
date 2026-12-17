import { AuthForm } from "@/components/forms";
import { AuthDivider, AuthShell, GoogleAuthLink } from "@/components/auth-shell";
import { SiteFrame } from "@/components/site-frame";
import { getCurrentUser } from "@/lib/auth";
import { getReferrerByCode } from "@/lib/data";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Inscription",
  description: "Créez votre compte client ou freelance sur Taf Africa.",
};

export default async function InscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; ref?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/tableau-de-bord");

  const { role, ref } = await searchParams;
  const defaultRole = role === "freelance" ? "freelance" : "client";
  const referrer = await getReferrerByCode(ref);
  const invitedBy = referrer?.firstName || "Votre parrain";

  return (
    <SiteFrame>
      <AuthShell
        title={referrer ? `${invitedBy} vous invite sur Taf Africa.` : "Créez votre compte Taf Africa."}
        description={
          referrer
            ? `Créez votre compte avec son lien : vous recevez 5 crédits de bienvenue, et ${invitedBy} en reçoit 5 aussi.`
            : "Client ou freelance, réunissez vos projets, vos offres et vos échanges dans un seul espace."
        }
        cues={
          referrer
            ? [
                "5 crédits offerts dès la création du compte. Une offre simple coûte 1 crédit.",
                "Consultez les profils et les missions sans frais.",
                "Publiez un besoin ou présentez votre profil freelance.",
              ]
            : [
                "Consultez les profils et les missions sans frais.",
                "Publiez un besoin ou présentez votre profil freelance.",
                "Candidatez avec des crédits ou un abonnement, puis payez en Mobile Money ou par carte.",
              ]
        }
        notice={
          referrer ? (
            <div className="flex items-center gap-5 rounded-card border border-line bg-surface p-5 sm:p-6">
              <span
                aria-hidden="true"
                className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-2xl text-accent-deep"
              >
                {invitedBy.charAt(0)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">Invitation de {invitedBy}</p>
                <p className="mt-0.5 font-display text-[28px] leading-tight tracking-[-0.03em] text-ink">
                  +5 crédits offerts
                </p>
                <p className="mt-1 text-sm text-ink-soft">
                  Ajoutés à votre compte dès l&apos;inscription. Code <span className="font-mono text-[13px] text-accent-deep">{referrer.code}</span>
                </p>
              </div>
            </div>
          ) : ref ? (
            <p className="rounded-card border border-line bg-surface px-5 py-4 text-sm text-ink-soft">
              Le code de parrainage <span className="font-mono text-[13px]">{ref.slice(0, 40)}</span> n&apos;existe pas. Vous pouvez quand même créer votre compte.
            </p>
          ) : null
        }
        panelTitle="Votre inscription"
        panelDescription="Choisissez votre rôle et renseignez vos informations."
        footer={
          <>
            <AuthDivider />
            <GoogleAuthLink label="S&apos;inscrire avec Google" role={defaultRole} refCode={referrer?.code} />
          </>
        }
      >
        <AuthForm mode="register" defaultRole={defaultRole} referralCode={referrer?.code ?? ""} />
      </AuthShell>
    </SiteFrame>
  );
}
