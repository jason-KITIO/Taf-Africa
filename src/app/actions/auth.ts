"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { destroySession } from "@/lib/auth";
import { auth, encodeSignupIntent, SIGNUP_COOKIE } from "@/lib/auth-server";
import type { ActionResult } from "@/lib/types";
import {
  fieldErrors,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validators";

function authErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof APIError)) throw error;
  const code = (error.body as { code?: string } | undefined)?.code ?? "";
  if (code.includes("INVALID_EMAIL_OR_PASSWORD") || code.includes("INVALID_PASSWORD")) {
    return "E-mail ou mot de passe incorrect.";
  }
  if (code.includes("USER_ALREADY_EXISTS")) return "Cette adresse e-mail est déjà utilisée.";
  if (code.includes("PASSWORD_TOO_SHORT")) return "Utilisez au moins 8 caractères.";
  if (code.includes("INVALID_TOKEN")) return "Ce lien n'est plus valable. Demandez-en un nouveau.";
  if (code.includes("FAILED_TO_CREATE_SESSION")) return "Ce compte est suspendu. Contactez l'équipe Taf Africa.";
  if (error.statusCode === 429) return "Trop de tentatives. Réessayez dans quelques minutes.";
  return fallback;
}

export async function loginAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs du formulaire.", fieldErrors: fieldErrors(parsed.error) };
  }
  try {
    await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    return { ok: false, message: authErrorMessage(error, "Connexion impossible pour le moment.") };
  }
  revalidatePath("/");
  redirect("/tableau-de-bord");
}

export async function registerAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
    country: formData.get("country"),
    referralCode: formData.get("referralCode") ?? undefined,
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs du formulaire.", fieldErrors: fieldErrors(parsed.error) };
  }
  // Le rôle passe par un cookie lu côté serveur à la création du compte, jamais par le corps de la requête.
  const requestHeaders = new Headers(await headers());
  const intent = encodeSignupIntent({ role: parsed.data.role, ref: parsed.data.referralCode, country: parsed.data.country });
  const cookie = requestHeaders.get("cookie");
  requestHeaders.set("cookie", `${cookie ? `${cookie}; ` : ""}${SIGNUP_COOKIE}=${intent}`);
  try {
    await auth.api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        callbackURL: "/tableau-de-bord",
      },
      headers: requestHeaders,
    });
  } catch (error) {
    return { ok: false, message: authErrorMessage(error, "Inscription impossible pour le moment.") };
  }
  revalidatePath("/");
  redirect("/tableau-de-bord?bienvenue=1");
}

export async function logoutAction() {
  await destroySession();
  revalidatePath("/");
  redirect("/");
}

export async function forgotPasswordAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez l'adresse e-mail.", fieldErrors: fieldErrors(parsed.error) };
  }
  try {
    await auth.api.requestPasswordReset({
      body: { email: parsed.data.email, redirectTo: "/reinitialiser-mot-de-passe" },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError && error.statusCode === 429) {
      return { ok: false, message: "Trop de demandes. Réessayez dans quelques minutes." };
    }
    if (!(error instanceof APIError)) throw error;
  }
  // Même réponse que le compte existe ou non : on ne révèle pas les adresses inscrites.
  return {
    ok: true,
    message: "Si un compte existe pour cette adresse, un lien vient d'être envoyé. Pensez à regarder vos indésirables.",
  };
}

export async function resetPasswordAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Vérifiez les champs du formulaire.", fieldErrors: fieldErrors(parsed.error) };
  }
  try {
    await auth.api.resetPassword({ body: { token: parsed.data.token, newPassword: parsed.data.password } });
  } catch (error) {
    return { ok: false, message: authErrorMessage(error, "Impossible de changer le mot de passe.") };
  }
  redirect("/connexion?reinitialise=1");
}

export async function resendVerificationAction(_state?: ActionResult): Promise<ActionResult> {
  void _state;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, message: "Connectez-vous d'abord." };
  try {
    await auth.api.sendVerificationEmail({
      body: { email: session.user.email, callbackURL: "/tableau-de-bord?email-confirme=1" },
      headers: await headers(),
    });
  } catch (error) {
    return { ok: false, message: authErrorMessage(error, "Envoi impossible pour le moment.") };
  }
  return { ok: true, message: "E-mail de confirmation renvoyé." };
}
