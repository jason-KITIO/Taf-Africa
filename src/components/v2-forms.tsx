"use client";

import { ActionForm, useActionPending } from "@/components/action-form";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  completeMissionAction,
  openDisputeAction,
  submitReviewAction,
} from "@/app/actions/v2";
import { Field, inputClass, textareaClass } from "@/components/ui";
import type { ActionResult, Quote } from "@/lib/types";

const initialState: ActionResult = { ok: true, message: "" };

function SubmitButton({ children }: { children: React.ReactNode }) {
  const status = useFormStatus();
  const actionPending = useActionPending();
  const pending = status.pending || actionPending;
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center justify-center rounded-ctl bg-accent-strong px-5 py-2.5 text-sm font-medium text-paper press hover:bg-accent-hover disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Traitement…" : children}
    </button>
  );
}

function Notice({ state }: { state: ActionResult }) {
  if (!state.message) return null;
  return (
    <p
      className={
        state.ok
          ? "rounded-panel border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700"
          : "rounded-panel border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
      }
    >
      {state.message}
    </p>
  );
}

export function CompleteMissionForm({ quoteId }: { quoteId: string }) {
  const [state, action] = useActionState(completeMissionAction, initialState);
  return (
    <form action={action} className="space-y-2">
      <Notice state={state} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <SubmitButton>Mission terminée</SubmitButton>
    </form>
  );
}

export function ReviewForm({ quote }: { quote: Quote }) {
  const [state, action, pending] = useActionState(submitReviewAction, initialState);
  return (
    <ActionForm action={action} pending={pending} resetKey={state.ok && state.message ? state : null} className="space-y-3">
      <Notice state={state} />
      <input type="hidden" name="quoteId" value={quote.id} />
      <Field label="Note" error={state.fieldErrors?.rating}>
        <select name="rating" className={inputClass} defaultValue="5">
          {[5, 4, 3, 2, 1].map((rating) => (
            <option key={rating} value={rating}>{rating} / 5</option>
          ))}
        </select>
      </Field>
      <Field label="Votre avis" error={state.fieldErrors?.comment}>
        <textarea
          name="comment"
          className={textareaClass}
          rows={4}
          placeholder="Livraison, communication, qualité du travail…"
          required
        />
      </Field>
      <SubmitButton>Publier mon avis</SubmitButton>
    </ActionForm>
  );
}

export function DisputeForm({ quoteId }: { quoteId: string }) {
  const [state, action, pending] = useActionState(openDisputeAction, initialState);
  return (
    <ActionForm action={action} pending={pending} resetKey={state.ok && state.message ? state : null} className="space-y-3">
      <Notice state={state} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <Field label="Motif" error={state.fieldErrors?.reason}>
        <input name="reason" className={inputClass} placeholder="Livraison non conforme" required />
      </Field>
      <Field label="Détails" error={state.fieldErrors?.details}>
        <textarea name="details" className={textareaClass} rows={3} placeholder="Expliquez le problème" />
      </Field>
      <SubmitButton>Ouvrir un litige</SubmitButton>
    </ActionForm>
  );
}
