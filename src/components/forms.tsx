"use client";

import { ActionForm, useActionPending } from "@/components/action-form";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { loginAction, registerAction } from "@/app/actions/auth";
import { addPortfolioAction, updateProfileAction } from "@/app/actions/profile";
import { createProjectAction, reportProjectAction } from "@/app/actions/projects";
import { submitQuoteAction } from "@/app/actions/quotes";
import { sendMessageAction } from "@/app/actions/messages";
import { subscribeAction } from "@/app/actions/billing";
import type { ActionResult, Plan, Role } from "@/lib/types";
import { Field, inputClass, textareaClass } from "@/components/ui";
import { COUNTRIES } from "@/lib/countries";
import { formatDate, formatMoney } from "@/lib/format";
import { planPriceEur, toFcfa } from "@/lib/money";
import { cn } from "@/lib/utils";

const initialState: ActionResult = { ok: true, message: "" };

export const authInputClass =
  "min-h-12 w-full rounded-ctl border border-line-strong bg-surface px-4 py-3 text-base text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted/70 focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-soft)]";

export function SubmitButton({
  children,
  className,
  disabled,
  variant = "primary",
  pendingLabel = "Traitement…",
}: {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  variant?: "primary" | "secondary";
  pendingLabel?: string;
}) {
  const status = useFormStatus();
  const actionPending = useActionPending();
  const pending = status.pending || actionPending;
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl px-5 text-[15px] font-medium press disabled:cursor-wait disabled:opacity-60",
        variant === "primary"
          ? "bg-accent-strong text-white hover:bg-accent-hover"
          : "border border-line-strong bg-surface text-ink hover:border-ink",
        className,
      )}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function Notice({ state }: { state: ActionResult }) {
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

export function AuthForm({
  mode,
  defaultRole = "client",
  referralCode = "",
}: {
  mode: "login" | "register";
  defaultRole?: "client" | "freelance";
  referralCode?: string;
}) {
  const [state, formAction, pending] = useActionState(
    mode === "login" ? loginAction : registerAction,
    initialState,
  );

  return (
    <ActionForm action={formAction} pending={pending} className="space-y-5">
      <Notice state={state} />
      {mode === "register" ? (
        <label className="block">
          <span className="text-sm font-medium text-ink">Nom complet</span>
          <span className="mt-2 block">
            <input
              name="name"
              className={authInputClass}
              placeholder="Amina Diallo"
              autoComplete="name"
              required
            />
          </span>
          {state.fieldErrors?.name ? (
            <span className="mt-1.5 block text-xs font-medium text-red-600">
              {state.fieldErrors.name}
            </span>
          ) : null}
        </label>
      ) : null}
      {mode === "register" ? (
        <label className="block">
          <span className="text-sm font-medium text-ink">Pays</span>
          <span className="mt-2 block">
            <select name="country" className={authInputClass} defaultValue="" required>
              <option value="" disabled>
                Choisissez votre pays
              </option>
              {COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>
          </span>
          {state.fieldErrors?.country ? (
            <span className="mt-1.5 block text-xs font-medium text-red-600">{state.fieldErrors.country}</span>
          ) : null}
        </label>
      ) : null}
      <label className="block">
        <span className="text-sm font-medium text-ink">Adresse e-mail</span>
        <span className="mt-2 block">
          <input
            name="email"
            type="email"
            className={authInputClass}
            placeholder="vous@exemple.com"
            autoComplete="email"
            required
          />
        </span>
        {state.fieldErrors?.email ? (
          <span className="mt-1.5 block text-xs font-medium text-red-600">
            {state.fieldErrors.email}
          </span>
        ) : null}
      </label>
      <label className="block">
        <span className="text-sm font-medium text-ink">Mot de passe</span>
        <span className="mt-2 block">
          <input
            name="password"
            type="password"
            className={authInputClass}
            placeholder={mode === "login" ? "Votre mot de passe" : "Au moins 8 caractères"}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
          />
        </span>
        {state.fieldErrors?.password ? (
          <span className="mt-1.5 block text-xs font-medium text-red-600">
            {state.fieldErrors.password}
          </span>
        ) : null}
      </label>
      {mode === "login" ? (
        <p className="-mt-2 text-right">
          <Link href="/mot-de-passe-oublie" className="text-sm font-medium text-accent-deep hover:underline">
            Mot de passe oublié ?
          </Link>
        </p>
      ) : null}
      {mode === "register" ? (
        <fieldset>
          <legend className="text-sm font-medium text-ink">Je suis</legend>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <label className="cursor-pointer">
              <input
                type="radio"
                name="role"
                value="client"
                defaultChecked={defaultRole === "client"}
                className="peer sr-only"
              />
              <span className="block rounded-panel border border-line-strong bg-paper px-3 py-3 transition hover:border-ink/40 peer-checked:border-accent-strong peer-checked:bg-accent-soft/50 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-strong">
                <span className="block text-sm font-medium text-ink">Client</span>
                <span className="mt-0.5 block text-xs leading-snug text-muted">
                  Je publie des projets
                </span>
              </span>
            </label>
            <label className="cursor-pointer">
              <input
                type="radio"
                name="role"
                value="freelance"
                defaultChecked={defaultRole === "freelance"}
                className="peer sr-only"
              />
              <span className="block rounded-panel border border-line-strong bg-paper px-3 py-3 transition hover:border-ink/40 peer-checked:border-accent-strong peer-checked:bg-accent-soft/50 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-strong">
                <span className="block text-sm font-medium text-ink">Freelance</span>
                <span className="mt-0.5 block text-xs leading-snug text-muted">
                  Je réponds aux projets
                </span>
              </span>
            </label>
          </div>
          {state.fieldErrors?.role ? (
            <span className="mt-1.5 block text-xs font-medium text-red-600">
              {state.fieldErrors.role}
            </span>
          ) : null}
        </fieldset>
      ) : null}
      {mode === "register" && referralCode ? (
        <input type="hidden" name="referralCode" value={referralCode} />
      ) : null}
      <SubmitButton className="w-full min-h-12">
        <span>{mode === "login" ? "Se connecter" : "Créer mon compte"}</span>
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
      </SubmitButton>
      <p className="border-t border-line pt-5 text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            Pas encore de compte ?{" "}
            <Link href="/inscription" className="font-medium text-accent-deep hover:underline">
              S&apos;inscrire
            </Link>
          </>
        ) : (
          <>
            Déjà inscrit ?{" "}
            <Link href="/connexion" className="font-medium text-accent-deep hover:underline">
              Se connecter
            </Link>
          </>
        )}
      </p>
    </ActionForm>
  );
}

export function ProfileForm({
  user,
  values,
}: {
  user: { name: string; role: Role };
  values: {
    title: string;
    bio: string;
    city: string;
    country: string;
    phone: string;
    companyName: string;
    dailyRate: number;
    languages: string[];
    skills: string[];
    emailAlerts: boolean;
    isPublic: boolean;
  };
}) {
  const [state, formAction, pending] = useActionState(updateProfileAction, initialState);
  return (
    <ActionForm action={formAction} pending={pending} className="space-y-5">
      <Notice state={state} />
      <Field label="Nom complet" error={state.fieldErrors?.name}>
        <input name="name" className={inputClass} defaultValue={user.name} required />
      </Field>
      {user.role === "freelance" ? (
        <>
          <Field label="Titre du profil" error={state.fieldErrors?.title}>
            <input name="title" className={inputClass} defaultValue={values.title} placeholder="Développeur fullstack Next.js" />
          </Field>
          <Field label="Bio" hint="Ce que vous faites et comment vous travaillez.">
            <textarea name="bio" className={textareaClass} defaultValue={values.bio} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Compétences" hint="Séparées par des virgules.">
              <input name="skills" className={inputClass} defaultValue={values.skills.join(", ")} />
            </Field>
            <Field label="Langues" hint="Séparées par des virgules.">
              <input name="languages" className={inputClass} defaultValue={values.languages.join(", ")} />
            </Field>
          </div>
          <Field label="Tarif journalier (€)" error={state.fieldErrors?.dailyRate}>
            <input name="dailyRate" type="number" min="0" className={inputClass} defaultValue={values.dailyRate} />
          </Field>
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input name="emailAlerts" type="checkbox" defaultChecked={values.emailAlerts} className="size-4 accent-accent-strong" />
              Alertes e-mail par compétence
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input name="isPublic" type="checkbox" defaultChecked={values.isPublic} className="size-4 accent-accent-strong" />
              Profil visible dans l&apos;annuaire
            </label>
          </div>
        </>
      ) : null}
      {user.role === "client" ? (
        <Field label="Nom de l'entreprise">
          <input name="companyName" className={inputClass} defaultValue={values.companyName} />
        </Field>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Ville">
          <input name="city" className={inputClass} defaultValue={values.city} />
        </Field>
        <Field label="Pays">
          <select name="country" className={inputClass} defaultValue={values.country}>
            <option value="">Non renseigné</option>
            {(COUNTRIES as readonly string[]).includes(values.country) || !values.country ? null : (
              <option value={values.country}>{values.country}</option>
            )}
            {COUNTRIES.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Téléphone">
          <input name="phone" className={inputClass} defaultValue={values.phone} />
        </Field>
      </div>
      <SubmitButton>Enregistrer le profil</SubmitButton>
    </ActionForm>
  );
}

export function PortfolioForm() {
  const [state, formAction, pending] = useActionState(addPortfolioAction, initialState);
  return (
    <ActionForm action={formAction} pending={pending} resetKey={state.ok && state.message ? state : null} className="space-y-4">
      <Notice state={state} />
      <Field label="Titre de la réalisation">
        <input name="title" className={inputClass} placeholder="Refonte d'une boutique e-commerce" required />
      </Field>
      <Field label="Description courte">
        <textarea name="description" className={textareaClass} required />
      </Field>
      <Field label="Lien (facultatif)">
        <input name="link" className={inputClass} placeholder="https://…" />
      </Field>
      <SubmitButton variant="secondary">Ajouter au portfolio</SubmitButton>
    </ActionForm>
  );
}

export function ProjectForm({
  categories,
  skills,
}: {
  categories: { name: string; slug: string }[];
  skills: string[];
}) {
  const [state, formAction, pending] = useActionState(createProjectAction, initialState);
  return (
    <ActionForm action={formAction} pending={pending} className="space-y-5">
      <Notice state={state} />
      <Field label="Titre du projet" error={state.fieldErrors?.title}>
        <input name="title" className={inputClass} placeholder="Refonte e-commerce pour une marque de mode" required />
      </Field>
      <Field label="Description" error={state.fieldErrors?.description}>
        <textarea name="description" className={textareaClass} placeholder="Décrivez le contexte, les objectifs et les livrables." required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Catégorie" error={state.fieldErrors?.categorySlug}>
          <select name="categorySlug" className={inputClass} required>
            <option value="">Choisir une catégorie</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Délai souhaité (jours)" error={state.fieldErrors?.deadlineDays}>
          <input name="deadlineDays" type="number" min="1" className={inputClass} defaultValue={21} required />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Budget minimum (€)" error={state.fieldErrors?.budgetMin}>
          <input name="budgetMin" type="number" min="0" className={inputClass} defaultValue={500} required />
        </Field>
        <Field label="Budget maximum (€)" error={state.fieldErrors?.budgetMax}>
          <input name="budgetMax" type="number" min="0" className={inputClass} defaultValue={1500} required />
        </Field>
      </div>
      <Field label="Compétences recherchées" hint="Séparées par des virgules.">
        <input name="skills" list="skills-list" className={inputClass} placeholder="Next.js, TypeScript, UI Design" />
        <datalist id="skills-list">
          {skills.map((skill) => (
            <option key={skill} value={skill} />
          ))}
        </datalist>
      </Field>
      <Field label="Fichiers joints" hint="Noms des fichiers, séparés par des virgules.">
        <input name="attachmentNames" className={inputClass} placeholder="brief.pdf, maquettes.fig" />
      </Field>
      <SubmitButton>Publier le projet</SubmitButton>
    </ActionForm>
  );
}

export function QuoteForm({
  projectId,
  credits,
  premiumCount,
}: {
  projectId: string;
  credits: number;
  premiumCount: number;
}) {
  const [state, formAction, pending] = useActionState(submitQuoteAction, initialState);
  const [type, setType] = useState<"simple" | "premium">("simple");
  const cost = type === "premium" ? 15 : 1;
  const enough = credits >= cost;
  return (
    <ActionForm action={formAction} pending={pending} className="space-y-5">
      <Notice state={state} />
      <input type="hidden" name="projectId" value={projectId} />
      <Field label="Type d'offre">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={cn("cursor-pointer rounded-panel border p-4 transition", type === "simple" ? "border-accent-strong bg-accent-soft/40" : "border-line bg-paper")}>
            <input
              type="radio"
              name="type"
              value="simple"
              checked={type === "simple"}
              onChange={() => setType("simple")}
              className="sr-only"
            />
            <span className="block text-sm font-medium text-ink">Simple · 1 crédit</span>
            <span className="mt-1 block text-xs text-muted">Illimité, sans mise en avant.</span>
          </label>
          <label className={cn("cursor-pointer rounded-panel border p-4 transition", type === "premium" ? "border-accent-strong bg-accent-soft/40" : "border-line bg-paper")}>
            <input
              type="radio"
              name="type"
              value="premium"
              checked={type === "premium"}
              onChange={() => setType("premium")}
              className="sr-only"
            />
            <span className="block text-sm font-medium text-ink">Premium · 15 crédits</span>
            <span className="mt-1 block text-xs text-muted">
              {4 - premiumCount} restant{4 - premiumCount > 1 ? "s" : ""} sur 4.
            </span>
          </label>
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Prix proposé (€)" error={state.fieldErrors?.price}>
          <input name="price" type="number" min="1000" className={inputClass} required />
        </Field>
        <Field label="Délai de livraison (jours)" error={state.fieldErrors?.deliveryDays}>
          <input name="deliveryDays" type="number" min="1" className={inputClass} defaultValue={14} required />
        </Field>
      </div>
      <Field label="Votre message" error={state.fieldErrors?.message}>
        <textarea name="message" className={textareaClass} placeholder="Expliquez votre approche et ce que vous livrerez." required />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-sand/60 px-4 py-3">
        <p className="text-sm text-muted">
          Solde : <strong className="tnum text-ink">{credits} crédits</strong> · cette offre coûte{" "}
          <strong className="tnum text-ink">{cost} crédit{cost > 1 ? "s" : ""}</strong>
        </p>
        {!enough ? (
          <Link href="/abonnements" className="text-sm font-medium text-accent-deep hover:underline">
            Recharger mes crédits
          </Link>
        ) : null}
      </div>
      <SubmitButton disabled={!enough}>Envoyer l&apos;offre et ouvrir le chat</SubmitButton>
    </ActionForm>
  );
}

export function MessageForm({ conversationId }: { conversationId: string }) {
  const [state, formAction, pending] = useActionState(sendMessageAction, initialState);
  return (
    <ActionForm action={formAction} pending={pending} resetKey={state.ok && state.message ? state : null} className="space-y-3">
      <Notice state={state} />
      <input type="hidden" name="conversationId" value={conversationId} />
      <textarea
        name="body"
        className={textareaClass}
        placeholder="Écrivez votre message. Les coordonnées directes sont bloquées."
        required
      />
      <SubmitButton>Envoyer le message</SubmitButton>
    </ActionForm>
  );
}

/**
 * Les formules, chacune avec son bouton de paiement : un clic ouvre directement la page Genuka Pay pour cette formule.
 * Sur la formule en cours, le bouton renouvelle (30 jours de plus à la suite de la date de fin).
 */
export function PlanPicker({
  plans,
  currentCode,
  currentEnd,
}: {
  plans: Plan[];
  currentCode: string;
  currentEnd?: string;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {plans.map((plan) => (
        <PlanCard
          key={plan.code}
          plan={plan}
          isCurrent={plan.code === currentCode}
          hasOtherPlan={Boolean(currentEnd) && plan.code !== currentCode}
          currentEnd={currentEnd}
        />
      ))}
    </div>
  );
}

function PlanCard({
  plan,
  isCurrent,
  hasOtherPlan,
  currentEnd,
}: {
  plan: Plan;
  isCurrent: boolean;
  hasOtherPlan: boolean;
  currentEnd?: string;
}) {
  const [state, formAction, pending] = useActionState(subscribeAction, initialState);
  const eur = planPriceEur(plan);
  const fcfa = formatMoney(toFcfa(eur, "EUR"), "XAF");
  return (
    <ActionForm
      action={formAction}
      pending={pending}
      className={cn(
        "flex flex-col rounded-card border bg-surface p-5",
        isCurrent || plan.isFeatured ? "border-accent-strong" : "border-line",
      )}
    >
      <input type="hidden" name="planCode" value={plan.code} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-normal text-ink">{plan.name}</h3>
        {isCurrent ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Votre formule</span>
        ) : plan.isFeatured ? (
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-deep">Populaire</span>
        ) : null}
      </div>
      <p className="tnum mt-3 font-display text-2xl font-normal text-ink">
        {formatMoney(eur, "EUR")}
        <span className="ml-1 text-sm font-medium text-muted">/ 30 jours</span>
      </p>
      <p className="tnum mt-1 text-[13px] text-muted">soit {fcfa}, payés en Mobile Money</p>
      <p className="mt-2 text-sm text-muted">{plan.description}</p>
      <ul className="mt-4 space-y-2 text-sm text-ink-soft">
        {plan.features.map((feature) => (
          <li key={feature} className="flex gap-2">
            <span className="text-accent-deep">•</span>
            {feature}
          </li>
        ))}
      </ul>
      <div className="mt-auto space-y-2 pt-5">
        <Notice state={state} />
        <SubmitButton className="w-full" variant={isCurrent || plan.isFeatured ? "primary" : "secondary"} pendingLabel="Ouverture du paiement…">
          {isCurrent ? `Renouveler · ${fcfa}` : `Choisir · ${fcfa}`}
        </SubmitButton>
        {isCurrent && currentEnd ? (
          <p className="text-[13px] leading-snug text-muted">30 jours de plus après le {formatDate(currentEnd)}, crédits restants gardés.</p>
        ) : hasOtherPlan ? (
          <p className="text-[13px] leading-snug text-muted">Remplace votre formule actuelle dès le paiement. Vos crédits restants sont remplacés par ceux de cette formule.</p>
        ) : null}
      </div>
    </ActionForm>
  );
}

export function ReportForm({ projectId }: { projectId: string }) {
  const [state, formAction, pending] = useActionState(reportProjectAction, initialState);
  return (
    <ActionForm action={formAction} pending={pending} resetKey={state.ok && state.message ? state : null} className="space-y-4">
      <Notice state={state} />
      <input type="hidden" name="projectId" value={projectId} />
      <Field label="Motif" error={state.fieldErrors?.reason}>
        <select name="reason" className={inputClass} required>
          <option value="">Choisir un motif</option>
          <option value="Projet fictif ou trompeur">Projet fictif ou trompeur</option>
          <option value="Contenu dupliqué">Contenu dupliqué</option>
          <option value="Coordonnées interdites">Coordonnées interdites</option>
          <option value="Autre problème">Autre problème</option>
        </select>
      </Field>
      <Field label="Détails (facultatif)">
        <textarea name="details" className={textareaClass} />
      </Field>
      <SubmitButton variant="secondary">Signaler ce projet</SubmitButton>
    </ActionForm>
  );
}
