"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Bell, Close, Menu } from "@/components/icons";

type HeaderUser = { name: string; role: "client" | "freelance" | "admin" } | null;

export function SiteHeader({ user = null, unread = 0 }: { user?: HeaderUser; unread?: number }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const navLinks = user
    ? [
        { label: "Tableau de bord", href: "/tableau-de-bord" },
        { label: "Projets", href: "/projets" },
        { label: "Freelances", href: "/freelances" },
        { label: "Messagerie", href: "/messagerie" },
      ]
    : [
        { label: "Étapes", href: "/#etapes" },
        { label: "Projets", href: "/projets" },
        { label: "Freelances", href: "/freelances" },
      ];

  const primaryHref = !user
    ? "/inscription?role=client"
    : user.role === "client"
      ? "/projets/nouveau"
      : "/projets";
  const primaryLabel = !user ? "Publier un projet" : user.role === "client" ? "Publier un projet" : "Trouver une mission";

  return (
    // Barre unique : opaque, un filet dessous dès le premier rendu, identique à toute profondeur (taste, system.md Nav)
    <header className="sticky top-0 z-50 w-full border-b border-line bg-paper">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:h-[72px] sm:px-8">
        {/* La landing est une page statique : un lien classique, pas de navigation client */}
        <a href="/" className="flex min-h-11 items-center" aria-label="Taf Africa, accueil">
          <Logo />
        </a>

        <nav className="hidden items-center gap-0.5 lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
              className="relative rounded-ctl px-3.5 py-2 text-[15px] font-medium text-ink-soft transition-colors duration-150 hover:text-ink aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-3.5 aria-[current=page]:after:-bottom-[17px] aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {user ? (
            <Link
              href="/notifications"
              aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"}
              aria-current={pathname === "/notifications" ? "page" : undefined}
              className="relative inline-flex size-11 items-center justify-center rounded-ctl text-ink press hover:bg-ink/5 aria-[current=page]:bg-ink/5"
            >
              <Bell className="size-[22px]" />
              {unread ? (
                <span className="tnum absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent-strong px-1 text-[13px] font-medium leading-none ring-2 ring-paper text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </Link>
          ) : null}
          {user ? (
            <Link
              href="/profil"
              className="hidden min-h-11 items-center rounded-ctl px-4 text-[15px] font-medium text-ink press hover:bg-ink/5 sm:inline-flex"
            >
              {user.name.split(" ")[0]}
            </Link>
          ) : (
            <Link
              href="/connexion"
              className="hidden min-h-11 items-center rounded-ctl px-4 text-[15px] font-medium text-ink press hover:bg-ink/5 sm:inline-flex"
            >
              Connexion
            </Link>
          )}
          <Link
            href={primaryHref}
            className="hidden min-h-11 items-center rounded-ctl bg-accent-strong px-5 text-[15px] font-medium text-white press hover:bg-accent-hover sm:inline-flex"
          >
            {primaryLabel}
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={open}
            className="inline-flex size-11 items-center justify-center rounded-ctl border border-line-strong bg-surface text-ink press lg:hidden"
          >
            {open ? <Close className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden">
          <div className="border-t border-line bg-paper px-5 pb-5 pt-2 sm:px-8">
            <nav className="flex flex-col">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-14 items-center border-b border-line text-lg text-ink"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href={user ? "/profil" : "/connexion"}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center justify-center rounded-ctl border border-line-strong text-base font-medium text-ink press"
              >
                {user ? "Mon profil" : "Connexion"}
              </Link>
              <Link
                href={primaryHref}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center justify-center rounded-ctl bg-accent-strong text-base font-medium text-white press"
              >
                {primaryLabel}
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
