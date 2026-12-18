"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createClientByAdminAction, createProjectByAdminAction, importClientsProjectsAction, type ImportState } from "@/app/actions/admin";
import { Field, inputClass, textareaClass } from "@/components/ui";
import type { ActionResult } from "@/lib/types";
import { cn } from "@/lib/utils";

const initialState: ActionResult = { ok: true, message: "" };

type AdminClientOption = { id: string; name: string; email: string };
type AdminCategoryOption = { slug: string; name: string };

function SubmitButton({
  children,
  disabled,
}: {
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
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
      className={cn(
        "rounded-panel border px-3.5 py-2.5 text-sm font-medium",
        state.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-red-200 bg-red-50 text-red-700",
      )}
    >
      {state.message}
    </p>
  );
}

export function AdminClientForm() {
  const [state, formAction, pending] = useActionState(createClientByAdminAction, initialState);

  return (
    <ActionForm action={formAction} pending={pending} resetKey={state.ok && state.message ? state : null} className="space-y-4">
      <Notice state={state} />
      <Field label="Nom complet" error={state.fieldErrors?.name}>
        <input name="name" className={inputClass} placeholder="Jean Traoré" required />
      </Field>
      <Field label="Adresse e-mail" error={state.fieldErrors?.email}>
        <input name="email" type="email" className={inputClass} placeholder="client@exemple.com" required />
      </Field>
      <Field label="Mot de passe initial" error={state.fieldErrors?.password}>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          className={inputClass}
          placeholder="Au moins 8 caractères"
          required
        />
      </Field>
      <Field label="Entreprise" hint="Facultatif.">
        <input name="companyName" className={inputClass} placeholder="Nom de l'entreprise" />
      </Field>
      <SubmitButton>Créer le client</SubmitButton>
    </ActionForm>
  );
}

export function AdminProjectForm({
  clients,
  categories,
}: {
  clients: AdminClientOption[];
  categories: AdminCategoryOption[];
}) {
  const [state, formAction, pending] = useActionState(createProjectByAdminAction, initialState);

  return (
    <ActionForm action={formAction} pending={pending} resetKey={state.ok && state.message ? state : null} className="space-y-4">
      <Notice state={state} />
      <Field label="Client" error={state.fieldErrors?.clientId}>
        <select name="clientId" className={inputClass} defaultValue="" required>
          <option value="" disabled>
            {clients.length ? "Choisir un client" : "Aucun client disponible"}
          </option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name} — {client.email}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Titre du projet" error={state.fieldErrors?.title}>
        <input name="title" className={inputClass} placeholder="Refonte d'un site vitrine" required />
      </Field>
      <Field label="Description" error={state.fieldErrors?.description}>
        <textarea name="description" className={textareaClass} rows={5} required />
      </Field>
      <Field label="Catégorie" error={state.fieldErrors?.categorySlug}>
        <select name="categorySlug" className={inputClass} defaultValue={categories[0]?.slug ?? ""} required>
          {categories.map((category) => (
            <option key={category.slug} value={category.slug}>
              {category.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Budget minimum (€)" error={state.fieldErrors?.budgetMin}>
          <input name="budgetMin" type="number" min="0" className={inputClass} defaultValue={500} required />
        </Field>
        <Field label="Budget maximum (€)" error={state.fieldErrors?.budgetMax}>
          <input name="budgetMax" type="number" min="0" className={inputClass} defaultValue={2000} required />
        </Field>
      </div>
      <Field label="Délai (jours)" error={state.fieldErrors?.deadlineDays}>
        <input name="deadlineDays" type="number" min="1" max="365" className={inputClass} defaultValue={21} required />
      </Field>
      <Field label="Compétences" hint="Séparées par des virgules.">
        <input name="skills" className={inputClass} placeholder="Next.js, TypeScript, Figma" />
      </Field>
      <SubmitButton disabled={clients.length === 0}>Créer le projet</SubmitButton>
    </ActionForm>
  );
}

export function AdminImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importClientsProjectsAction, initialState);
  return (
    <ActionForm action={action} pending={pending} className="space-y-4">
      {state.message ? (
        <div
          role="status"
          className={cn(
            "rounded-panel border px-3.5 py-2.5 text-sm",
            state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900",
          )}
        >
          <p className="font-medium">{state.message}</p>
          {state.report?.errors.length ? (
            <ul className="mt-2 max-h-56 list-disc space-y-1 overflow-auto pl-5">
              {state.report.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <Field label="Fichier CSV">
        <input name="file" type="file" accept=".csv,text/csv" className={inputClass} required />
      </Field>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input name="dryRun" type="checkbox" defaultChecked className="size-4 accent-[var(--color-accent-strong)]" />
        Vérifier sans importer
      </label>
      <SubmitButton>Lancer</SubmitButton>
    </ActionForm>
  );
}
