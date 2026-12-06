"use client";

import { useActionState } from "react";
import { resendVerificationAction } from "@/app/actions/auth";
import type { ActionResult } from "@/lib/types";

const initial: ActionResult = { ok: true, message: "" };

/** Rappel discret tant que l'adresse e-mail n'est pas confirmée. */
export function VerifyEmailNotice({ email }: { email: string }) {
  const [state, action, pending] = useActionState(resendVerificationAction, initial);
  return (
    <div className="rounded-card border border-line bg-surface px-5 py-4">
      <p className="text-base text-ink">
        Confirmez votre adresse <span className="font-medium">{email}</span> avec le lien reçu par e-mail.
      </p>
      <form action={action} className="mt-1 flex flex-wrap items-center gap-x-4">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center text-[15px] font-medium text-accent-deep underline-offset-4 hover:underline disabled:opacity-60"
        >
          {pending ? "Envoi…" : "Renvoyer l'e-mail"}
        </button>
        {state.message ? (
          <span role="status" className={state.ok ? "text-[15px] text-ink-soft" : "text-[15px] text-red-700"}>
            {state.message}
          </span>
        ) : null}
      </form>
    </div>
  );
}
