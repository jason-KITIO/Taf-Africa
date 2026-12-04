import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  compact?: boolean;
};

/** La marque tirée par taste (« ring ») et le nom dans la face d'affichage, comme sur la landing. */
export function Logo({ className, compact = false }: LogoProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-display text-xl font-normal leading-none tracking-[-0.02em] text-ink",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[0.95em] shrink-0 text-accent">
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 5.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"
        />
      </svg>
      {compact ? null : <span>Taf Africa</span>}
    </span>
  );
}
