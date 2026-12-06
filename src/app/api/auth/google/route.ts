import { NextResponse } from "next/server";
import { auth, encodeSignupIntent, SIGNUP_COOKIE } from "@/lib/auth-server";
import { APP_URL } from "@/lib/site";

/**
 * Démarre la connexion Google. Le rôle choisi (client ou freelance) et le code de parrainage
 * voyagent dans un cookie court, lu par better-auth à la création du compte.
 */
export async function GET(request: Request) {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.redirect(new URL("/connexion?error=google-config", APP_URL));
  }
  const url = new URL(request.url);
  const role = url.searchParams.get("role") === "freelance" ? "freelance" : "client";
  const ref = url.searchParams.get("ref") ?? undefined;

  const result = await auth.api.signInSocial({
    body: { provider: "google", callbackURL: "/tableau-de-bord", errorCallbackURL: "/connexion?error=google-auth" },
    headers: request.headers,
    asResponse: true,
  });
  const location = result.headers.get("location") ?? ((await result.clone().json()) as { url?: string }).url;
  if (!location) return NextResponse.redirect(new URL("/connexion?error=google-auth", APP_URL));

  const response = NextResponse.redirect(location);
  // Recopie les cookies d'état OAuth posés par better-auth.
  for (const cookie of result.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  response.cookies.set(SIGNUP_COOKIE, encodeSignupIntent({ role, ref }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}
