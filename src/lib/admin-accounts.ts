import "server-only";
import { auth } from "@/lib/auth-server";
import { findUserByEmail } from "@/lib/data/users";
import { db, notify, s } from "@/lib/data/core";
import { eq } from "drizzle-orm";
import type { ActionResult } from "@/lib/types";

/**
 * Un admin crée un compte client avec mot de passe. On passe par l'adaptateur interne de better-auth
 * plutôt que par signUpEmail, qui ouvrirait une session au nom du client dans le navigateur de l'admin.
 */
export async function createClientAccount(input: {
  name: string;
  email: string;
  password: string;
  companyName?: string;
}): Promise<ActionResult> {
  const email = input.email.trim().toLowerCase();
  if (await findUserByEmail(email)) return { ok: false, message: "Cette adresse e-mail est déjà utilisée." };
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser(
    { name: input.name.trim(), email, emailVerified: false },
    { method: "email-password" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(input.password),
  });
  // Le hook de création a déjà ouvert un profil client vide : on y met l'entreprise.
  if (input.companyName?.trim()) {
    await db
      .update(s.clientProfiles)
      .set({ companyName: input.companyName.trim() })
      .where(eq(s.clientProfiles.userId, user.id));
  }
  await notify(db, user.id, "system", "Compte client créé", "Votre compte client a été créé par l'administrateur.", "/tableau-de-bord");
  return { ok: true, message: `Client ${user.name} créé.` };
}
