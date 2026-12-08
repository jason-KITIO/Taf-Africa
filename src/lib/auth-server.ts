import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { isKnownCountry } from "@/lib/countries";
import { makeReferralCode } from "@/lib/data/core";
import { setupNewAccount } from "@/lib/data/users";
import { sendPasswordResetEmail, sendVerificationEmail } from "@/lib/email";
import { APP_URL } from "@/lib/site";

/**
 * Cookie posé juste avant une inscription (formulaire ou Google) pour transmettre le rôle choisi
 * et le code de parrainage. Le rôle n'est jamais lu dans le corps de la requête : `admin` est impossible.
 */
export const SIGNUP_COOKIE = "taf_signup";

export function encodeSignupIntent(intent: { role: "client" | "freelance"; ref?: string; country?: string }) {
  return Buffer.from(JSON.stringify(intent)).toString("base64url");
}

function readSignupIntent(cookieHeader: string | null | undefined) {
  const raw = cookieHeader
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SIGNUP_COOKIE}=`))
    ?.slice(SIGNUP_COOKIE.length + 1);
  try {
    const parsed = raw
      ? (JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { role?: string; ref?: string; country?: string })
      : {};
    return {
      role: parsed.role === "freelance" ? ("freelance" as const) : ("client" as const),
      ref: typeof parsed.ref === "string" ? parsed.ref.slice(0, 40) : undefined,
      country: isKnownCountry(parsed.country) ? parsed.country : undefined,
    };
  } catch {
    return { role: "client" as const, ref: undefined, country: undefined };
  }
}

const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          prompt: "select_account" as const,
        },
      }
    : undefined;

export const auth = betterAuth({
  appName: "Taf Africa",
  baseURL: APP_URL,
  secret: process.env.BETTER_AUTH_SECRET ?? process.env.AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "client", required: false },
      banned: { type: "boolean", input: false, defaultValue: false, required: false },
      identityVerified: { type: "boolean", input: false, defaultValue: false, required: false },
      referralCode: { type: "string", input: false, required: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendPasswordResetEmail(user.email, user.name, url);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail(user.email, user.name, url);
    },
  },
  socialProviders: google,
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => {
          const intent = readSignupIntent(ctx?.headers?.get("cookie") ?? ctx?.request?.headers.get("cookie"));
          return {
            data: {
              ...user,
              email: user.email.toLowerCase(),
              role: intent.role,
              referralCode: makeReferralCode(user.name),
            },
          };
        },
        after: async (user, ctx) => {
          const intent = readSignupIntent(ctx?.headers?.get("cookie") ?? ctx?.request?.headers.get("cookie"));
          const role = (user as { role?: string }).role === "freelance" ? "freelance" : "client";
          await setupNewAccount({ userId: user.id, name: user.name, role, referralCode: intent.ref, country: intent.country });
        },
      },
    },
    session: {
      create: {
        // Un compte suspendu ne peut plus ouvrir de session.
        before: async (session) => {
          const [row] = await db
            .select({ banned: schema.user.banned })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId))
            .limit(1);
          if (row?.banned) return false;
          return { data: session };
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
