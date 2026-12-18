"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Bell, Chat, Close, Menu } from "@/components/icons";
import { markAllNotificationsReadAction, openNotificationAction } from "@/app/actions/notifications";

type HeaderUser = { name: string; role: "client" | "freelance" | "admin" } | null;

export type NotificationPreview = {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string;
  unread: boolean;
  when: string;
};

export function SiteHeader({
  user = null,
  unread = 0,
  notifications = [],
}: {
  user?: HeaderUser;
  unread?: number;
  notifications?: NotificationPreview[];
}) {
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
          {user ? <NotificationBell unread={unread} notifications={notifications} /> : null}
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

/**
 * Cloche : un clic ouvre l'aperçu des dernières notifications (messages compris) au lieu de changer de page.
 * Fermeture au clic dehors, avec Échap et à chaque changement de page.
 */
function NotificationBell({ unread, notifications }: { unread: number; notifications: NotificationPreview[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // Fermer à chaque navigation, y compris celle déclenchée depuis le panneau.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"}
        className="relative inline-flex size-11 items-center justify-center rounded-ctl text-ink press hover:bg-ink/5 aria-expanded:bg-ink/5"
      >
        <Bell className="size-[22px]" />
        {unread ? (
          <span className="tnum absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent-strong px-1 text-[13px] font-medium leading-none text-white ring-2 ring-paper">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Aperçu des notifications"
          className="fixed inset-x-3 top-[60px] z-50 overflow-hidden rounded-card border border-line bg-surface shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[380px]"
        >
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4">
            <p className="flex items-center gap-2 whitespace-nowrap text-[15px] font-medium text-ink">
              Notifications
              {unread ? (
                <span className="tnum rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-strong">
                  {unread} non lue{unread > 1 ? "s" : ""}
                </span>
              ) : null}
            </p>
            {unread ? (
              <form action={markAllNotificationsReadAction}>
                <button type="submit" className="min-h-9 whitespace-nowrap rounded-ctl px-2 text-[13px] font-medium text-accent-deep hover:bg-ink/5">
                  Tout marquer lu
                </button>
              </form>
            ) : null}
          </div>

          {notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">
              Rien de nouveau. Les messages, offres et paiements apparaîtront ici.
            </p>
          ) : (
            <ul className="max-h-[min(420px,calc(100dvh-160px))] divide-y divide-line overflow-y-auto">
              {notifications.map((item) => {
                const isMessage = item.type === "new_message";
                return (
                  <li key={item.id}>
                    <form action={openNotificationAction}>
                      <input type="hidden" name="notificationId" value={item.id} />
                      <input type="hidden" name="url" value={item.url} />
                      <button
                        type="submit"
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-paper focus-visible:bg-paper"
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${isMessage ? "bg-accent-soft text-accent-strong" : "bg-ink/5 text-ink-soft"}`}
                        >
                          {isMessage ? <Chat className="size-4" /> : <Bell className="size-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className={`truncate text-[15px] ${item.unread ? "font-medium text-ink" : "text-ink-soft"}`}>
                              {item.title}
                            </span>
                            <span className="shrink-0 text-xs text-muted">{item.when}</span>
                          </span>
                          {item.body ? (
                            <span className="mt-0.5 line-clamp-2 block text-sm text-muted">
                              {isMessage ? `« ${item.body} »` : item.body}
                            </span>
                          ) : null}
                        </span>
                        {item.unread ? (
                          <span className="mt-2 size-2 shrink-0 rounded-full bg-accent-strong" aria-label="Non lue" />
                        ) : null}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="grid grid-cols-2 border-t border-line text-center text-sm font-medium">
            <Link href="/messagerie" className="flex min-h-11 items-center justify-center text-ink hover:bg-paper">
              Messagerie
            </Link>
            <Link href="/notifications" className="flex min-h-11 items-center justify-center border-l border-line text-ink hover:bg-paper">
              Voir tout
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
