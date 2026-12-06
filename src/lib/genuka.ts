import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Client Genuka Pay (https://pay.genuka.com/fr/docs).
 * Chaque requête est signée : HMAC-SHA256(secret, timestamp + MÉTHODE + chemin + corps brut), en hexadécimal.
 * Sandbox et production partagent la même URL : c'est la clé (pk_test_ / pk_live_) qui choisit l'environnement.
 */
const BASE_URL = (process.env.GENUKA_BASE_URL ?? "https://api-pay.genuka.com").replace(/\/$/, "");

export type GenukaCurrency = "XAF" | "XOF";
export type CheckoutStatus = "CREATED" | "INITIATED" | "PROCESSING" | "SUCCESS" | "FAILED" | "EXPIRED" | "CANCELLED";

export interface GenukaCheckout {
  id: string;
  token: string;
  amount: number;
  currency: string;
  status: CheckoutStatus;
  urls: { checkout: string; return?: string | null; cancel?: string | null };
  expires_at: string;
  metadata?: Record<string, unknown> | null;
  payins?: { track_id?: string; status?: string; amount?: number; currency?: string }[];
}

export class GenukaError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GenukaError";
  }
}

export function isGenukaConfigured() {
  return Boolean(process.env.GENUKA_PUBLIC_KEY && process.env.GENUKA_SECRET_KEY);
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const publicKey = process.env.GENUKA_PUBLIC_KEY;
  const secretKey = process.env.GENUKA_SECRET_KEY;
  if (!publicKey || !secretKey) throw new GenukaError("Genuka Pay n'est pas configuré.", 500);

  const raw = body === undefined ? "" : JSON.stringify(body);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", secretKey).update(timestamp + method + path + raw).digest("hex");

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(raw ? { "Content-Type": "application/json" } : {}),
      "X-Public-Key": publicKey,
      "X-Timestamp": timestamp,
      "X-Signature": signature,
    },
    body: raw || undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Réponse non JSON : on garde le message générique.
  }
  if (!response.ok) {
    const message = (json as { message?: string } | null)?.message ?? `HTTP ${response.status}`;
    throw new GenukaError(`Genuka Pay : ${message}`, response.status);
  }
  return ((json as { data?: T } | null)?.data ?? json) as T;
}

/** Ouvre une page de paiement hébergée. Le client y choisit son pays et son opérateur. */
export function createCheckout(input: {
  amount: number;
  currency: GenukaCurrency;
  description: string;
  payerName?: string;
  payerEmail?: string;
  returnUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
}) {
  return request<GenukaCheckout>("POST", "/api/v1/checkout", {
    amount: input.amount,
    currency: input.currency,
    description: input.description.slice(0, 255),
    payer_name: input.payerName,
    payer_email: input.payerEmail,
    return_url: input.returnUrl,
    cancel_url: input.cancelUrl,
    metadata: input.metadata,
  });
}

export function getCheckout(token: string) {
  return request<GenukaCheckout>("GET", `/api/v1/checkout/${encodeURIComponent(token)}`);
}

/** Vérifie l'en-tête `Signature` d'un webhook : HMAC-SHA256 hexadécimal du corps brut, clé = secret de l'endpoint. */
export function verifyWebhookSignature(rawBody: string, signature: string | null) {
  const secret = process.env.GENUKA_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
