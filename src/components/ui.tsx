import Link from "next/link";
import { cn } from "@/lib/utils";

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-card border border-line bg-surface p-5", className)}>
      {children}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 border-b border-line pb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="text-[13px] font-medium text-muted">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-2 text-[32px] leading-[1.1] text-ink sm:text-[44px]">
          {title}
        </h1>
        {description ? <p className="mt-3 text-base leading-relaxed text-ink-soft">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="text-xl leading-tight text-ink">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  className,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  className?: string;
}) {
  const variants = {
    primary: "border-accent-strong bg-accent-strong text-white hover:border-accent-hover hover:bg-accent-hover",
    secondary: "border-line-strong bg-surface text-ink hover:border-ink",
    ghost: "border-transparent text-ink hover:bg-ink/5",
    danger: "border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
  };
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl border px-5 text-[15px] font-medium press",
        variants[variant],
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function StatusPill({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  const tones = {
    neutral: "bg-ink/5 text-ink-soft",
    success: "bg-emerald-50 text-emerald-700",
    warning: "bg-accent-soft text-accent-strong",
    danger: "bg-red-50 text-red-700",
    info: "bg-sky-50 text-sky-700",
  };
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
}) {
  return (
    <Card className="p-4">
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="tnum mt-2 font-display text-[28px] leading-none text-ink">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-start gap-3 bg-paper p-8">
      <p className="text-base font-medium text-ink">{title}</p>
      <p className="max-w-lg text-base leading-relaxed text-ink-soft">{description}</p>
      {action}
    </Card>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-medium text-accent-deep",
        className,
      )}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      <span className="mt-1.5 block">{children}</span>
      {hint ? <span className="mt-1.5 block text-[13px] text-muted">{hint}</span> : null}
      {error ? <span className="mt-1.5 block text-[13px] font-medium text-red-700">{error}</span> : null}
    </label>
  );
}

export const inputClass =
  "min-h-12 w-full rounded-ctl border border-line-strong bg-surface px-3.5 py-2.5 text-base text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted/70 focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-soft)]";

export const textareaClass = `${inputClass} min-h-28 resize-y`;

/**
 * Jauge de places : un projet accepte un nombre limité d'offres (maxQuotes).
 * Un segment par place, pris en framboise, libres en sable. L'élément signature de /projets et du dashboard.
 */
export function SlotMeter({
  taken,
  max,
  className,
}: {
  taken: number;
  max: number;
  className?: string;
}) {
  const used = Math.min(taken, max);
  const free = Math.max(0, max - used);
  const label = free === 0 ? "Complet" : `${free} place${free > 1 ? "s" : ""} libre${free > 1 ? "s" : ""}`;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5", className)}>
      <span
        role="img"
        aria-label={`${used} offre${used > 1 ? "s" : ""} reçue${used > 1 ? "s" : ""} sur ${max}`}
        className="flex gap-1"
      >
        {Array.from({ length: max }, (_, i) => (
          <span
            key={i}
            className={cn("h-2.5 w-2.5 rounded-[3px]", i < used ? "bg-accent-strong" : "bg-sand")}
          />
        ))}
      </span>
      <span className={cn("tnum whitespace-nowrap text-[13px] font-medium", free === 0 ? "text-muted" : "text-ink")}>{label}</span>
    </div>
  );
}

/** Panneau blanc à un filet, avec un titre et des lignes séparées par des filets. */
export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-card border border-line bg-surface", className)}>
      {title ? (
        <div className="flex min-h-14 items-center justify-between gap-4 border-b border-line px-5">
          <h2 className="text-lg leading-tight text-ink">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

/** Lien texte unique de l'interface (taste : un seul style de lien). */
export function TextLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center text-[15px] font-medium text-accent-deep underline-offset-4 hover:underline",
        className,
      )}
    >
      {children}
    </Link>
  );
}
