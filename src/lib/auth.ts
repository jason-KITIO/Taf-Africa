import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth-server";
import { findUserById } from "./data/users";
import type { Role, User } from "./types";

/** Utilisateur connecté, lu une seule fois par requête. Un compte suspendu est traité comme déconnecté. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await findUserById(session.user.id);
  if (!user || user.banned) return null;
  return user;
});

export async function destroySession() {
  await auth.api.signOut({ headers: await headers() });
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  return user;
}

export async function requireRole(role: Role) {
  const user = await requireUser();
  if (user.role !== role && user.role !== "admin") redirect("/tableau-de-bord");
  return user;
}
