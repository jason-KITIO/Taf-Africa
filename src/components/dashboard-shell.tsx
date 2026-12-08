import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeaderAuth } from "@/components/site-header-auth";
import { Avatar } from "@/components/ui";
import { logoutAction } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth";
import { getCreditBalance } from "@/lib/data";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/types";

type NavItem = { label: string; href: string };

// Projets, Messagerie et Notifications vivent dans la barre du haut : le rail ne les répète pas.
// Deux groupes séparés par un filet : le travail en cours, puis le compte.
const work: Record<Role, NavItem[]> = {
  client: [
    { label: "Vue d'ensemble", href: "/tableau-de-bord" },
    { label: "Offres reçues", href: "/offres" },
  ],
  freelance: [
    { label: "Vue d'ensemble", href: "/tableau-de-bord" },
    { label: "Mes offres", href: "/offres" },
    { label: "Crédits", href: "/abonnements" },
  ],
  admin: [
    { label: "Vue d'ensemble", href: "/tableau-de-bord" },
    { label: "Création", href: "/admin/creation" },
    { label: "Utilisateurs", href: "/admin/users" },
    { label: "Projets", href: "/admin/projects" },
    { label: "Signalements", href: "/admin/reports" },
    { label: "Abonnements", href: "/admin/payments" },
    { label: "Vérifications", href: "/admin/verifications" },
    { label: "Commissions", href: "/admin/commissions" },
    { label: "Litiges", href: "/admin/disputes" },
  ],
};

const account: Record<Role, NavItem[]> = {
  client: [
    { label: "Profil", href: "/profil" },
    { label: "Factures", href: "/factures" },
    { label: "Avis", href: "/avis" },
    { label: "Litiges", href: "/litiges" },
    { label: "Parrainage", href: "/parrainage" },
  ],
  freelance: [
    { label: "Profil", href: "/profil" },
    { label: "Factures", href: "/factures" },
    { label: "Avis", href: "/avis" },
    { label: "Litiges", href: "/litiges" },
    { label: "Parrainage", href: "/parrainage" },
  ],
  admin: [{ label: "Profil", href: "/profil" }],
};

const roleLabel: Record<Role, string> = {
  client: "Client",
  freelance: "Freelance",
  admin: "Administration",
};

function RailLink({ item, active }: { item: NavItem; active?: string }) {
  const current = active === item.href;
  return (
    <Link
      href={item.href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-ctl px-3 text-[15px] font-medium transition-colors duration-150",
        current ? "bg-ink text-paper" : "text-ink-soft hover:bg-ink/5 hover:text-ink",
      )}
    >
      {item.label}
    </Link>
  );
}

export async function DashboardShell({
  user,
  active,
  title,
  description,
  actions,
  children,
}: {
  user: { name: string; role: Role };
  active?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const me = user.role === "freelance" ? await getCurrentUser() : null;
  const credits = me ? await getCreditBalance(me.id) : null;
  const groups = [work[user.role], account[user.role]];

  return (
    <div className="flex min-h-full flex-col">
      <SiteHeaderAuth />

      {/* Téléphone et tablette : le rail devient une rangée d'onglets qui défile */}
      <nav aria-label="Mon espace" className="border-b border-line bg-paper lg:hidden">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-5 py-2 sm:px-8 [scrollbar-width:none]">
          {groups.flat().map((item) => (
            <RailLink key={item.href} item={item} active={active} />
          ))}
        </div>
      </nav>

      <main className="flex-1 bg-paper">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-8 sm:px-8 sm:py-10 lg:grid-cols-[232px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24">
              <div className="flex items-center gap-3 px-3">
                <Avatar name={user.name} />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-medium text-ink">{user.name}</p>
                  <p className="text-[13px] text-muted">
                    {roleLabel[user.role]}
                    {credits !== null ? `, ${credits} crédits` : ""}
                  </p>
                </div>
              </div>

              <nav aria-label="Mon espace" className="mt-6">
                {groups.map((group, index) => (
                  <div key={index} className={cn("flex flex-col gap-0.5", index > 0 && "mt-3 border-t border-line pt-3")}>
                    {group.map((item) => (
                      <RailLink key={item.href} item={item} active={active} />
                    ))}
                  </div>
                ))}
              </nav>

              <form action={logoutAction} className="mt-3 border-t border-line pt-3">
                <button
                  type="submit"
                  className="flex min-h-11 w-full items-center rounded-ctl px-3 text-left text-[15px] font-medium text-muted transition-colors duration-150 hover:bg-ink/5 hover:text-ink"
                >
                  Se déconnecter
                </button>
              </form>
            </div>
          </aside>

          <div className="min-w-0">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <h1 className="text-[32px] leading-[1.08] text-ink sm:text-[40px]">{title}</h1>
                {description ? <p className="mt-2 text-base leading-relaxed text-ink-soft">{description}</p> : null}
              </div>
              {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
            </div>
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
