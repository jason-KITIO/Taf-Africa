import { after, NextResponse } from "next/server";
import { reconcilePayment } from "@/lib/data";
import { verifyWebhookSignature } from "@/lib/genuka";

/**
 * Webhook Genuka Pay. On vérifie la signature, on répond tout de suite (Genuka attend une réponse en 3 s),
 * puis on demande à Genuka l'état réel du paiement : le contenu du webhook sert seulement à savoir lequel vérifier.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("signature"))) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 401 });
  }
  let event: { event?: string; data?: { metadata?: { payment_id?: unknown } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }
  const paymentId = event.data?.metadata?.payment_id;
  if (event.event?.startsWith("transaction.") && typeof paymentId === "string") {
    after(async () => {
      try {
        await reconcilePayment(paymentId);
      } catch (error) {
        // La tâche quotidienne rattrapera ce paiement.
        console.error("[webhook genuka] vérification impossible :", error instanceof Error ? error.message : error);
      }
    });
  }
  return NextResponse.json({ received: true });
}
