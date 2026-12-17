"use client";

import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState } from "react";
import { forgotPasswordAction, resetPasswordAction } from "@/app/actions/auth";
import { authInputClass, Notice, SubmitButton } from "@/components/forms";
import type { ActionResult } from "@/lib/types";

const initialState: ActionResult = { ok: true, message: "" };

function FieldError({ message }: { message?: string }) {
  return message ? <span className="mt-1.5 block text-[13px] font-medium text-red-700">{message}</span> : null;
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initialState);
  return (
    <ActionForm action={action} pending={pending} className="space-y-5">
      <Notice state={state} />
      <label className="block">
        <span className="text-sm font-medium text-ink">Adresse e-mail du compte</span>
        <span className="mt-2 block">
          <input name="email" type="email" className={authInputClass} placeholder="vous@exemple.com" autoComplete="email" required />
        </span>
        <FieldError message={state.fieldErrors?.email} />
      </label>
      <SubmitButton className="min-h-12 w-full">Recevoir le lien</SubmitButton>
      <p className="border-t border-line pt-5 text-center text-sm text-muted">
        <Link href="/connexion" className="font-medium text-accent-deep hover:underline">
          Retour à la connexion
        </Link>
      </p>
    </ActionForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initialState);
  return (
    <ActionForm action={action} pending={pending} className="space-y-5">
      <Notice state={state} />
      <input type="hidden" name="token" value={token} />
      <label className="block">
        <span className="text-sm font-medium text-ink">Nouveau mot de passe</span>
        <span className="mt-2 block">
          <input name="password" type="password" className={authInputClass} placeholder="Au moins 8 caractères" autoComplete="new-password" minLength={8} required />
        </span>
        <FieldError message={state.fieldErrors?.password} />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-ink">Confirmez le mot de passe</span>
        <span className="mt-2 block">
          <input name="confirm" type="password" className={authInputClass} autoComplete="new-password" minLength={8} required />
        </span>
        <FieldError message={state.fieldErrors?.confirm} />
      </label>
      <SubmitButton className="min-h-12 w-full">Changer le mot de passe</SubmitButton>
    </ActionForm>
  );
}
