export function AuthShell({
  title,
  description,
  cues,
  panelTitle,
  panelDescription,
  children,
  footer,
  notice,
}: {
  notice?: React.ReactNode;
  title: string;
  description: string;
  cues: string[];
  panelTitle: string;
  panelDescription: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="bg-paper">
      <div className="mx-auto grid w-full max-w-6xl gap-x-20 gap-y-12 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:py-20">
        <section className="min-w-0 lg:col-start-1 lg:row-start-1">
          <h1 className="max-w-2xl text-[40px] leading-[1.02] tracking-[-0.04em] text-ink sm:text-[56px]">
            {title}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
            {description}
          </p>
          {notice ? <div className="mt-8 max-w-xl">{notice}</div> : null}
        </section>

        <section className="min-w-0 self-start rounded-card border border-line bg-surface p-6 sm:p-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h2 className="text-2xl leading-tight text-ink">
            {panelTitle}
          </h2>
          <p className="mt-1.5 text-base leading-relaxed text-ink-soft">
            {panelDescription}
          </p>
          <div className="mt-7">{children}</div>
          {footer ? <div className="mt-7 border-t border-line pt-6">{footer}</div> : null}
        </section>

        <section className="min-w-0 lg:col-start-1 lg:row-start-2">
          <ul className="space-y-3 border-t border-line pt-7">
            {cues.map((cue) => (
              <li key={cue} className="flex gap-3 text-base leading-relaxed text-ink">
                <span
                  className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-accent"
                  aria-hidden="true"
                />
                <span>{cue}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function AuthDivider() {
  return (
    <div className="flex items-center gap-3">
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
      <span className="text-[13px] font-medium text-muted">
        ou
      </span>
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
    </div>
  );
}

export function GoogleAuthLink({ label, role, refCode }: { label: string; role?: "client" | "freelance"; refCode?: string }) {
  const params = new URLSearchParams();
  if (role) params.set("role", role);
  if (refCode) params.set("ref", refCode);
  const query = params.toString();
  return (
    <a
      href={`/api/auth/google${query ? `?${query}` : ""}`}
      className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-ctl border border-line-strong bg-surface px-5 text-[15px] font-medium text-ink press hover:border-ink"
    >
      <span>{label}</span>
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4"
        aria-hidden="true"
      >
        <path d="M4 10h11" />
        <path d="m11 6 4 4-4 4" />
      </svg>
    </a>
  );
}

/** Visible seulement si SHOW_DEMO_ACCOUNTS=1 (développement) : ces comptes ont un mot de passe connu. */
export function DemoAccounts() {
  if (process.env.SHOW_DEMO_ACCOUNTS !== "1") return null;
  return (
    <div className="mt-5 rounded-panel border border-line bg-paper px-4 py-3.5">
      <p className="text-[13px] font-medium text-ink">Comptes de démonstration</p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">
        Mot de passe : <strong className="font-medium text-ink">demo1234</strong>
      </p>
      <ul className="mt-2.5 space-y-1 text-xs leading-relaxed text-ink-soft">
        <li>client@taf-africa.com — Espace client</li>
        <li>freelance@taf-africa.com — Espace freelance</li>
        <li>admin@taf-africa.com — Administration</li>
      </ul>
    </div>
  );
}
