/**
 * Monnaie du site : l'euro. Genuka Pay n'encaisse qu'en franc CFA (XAF ou XOF), dont la parité avec
 * l'euro est fixe : 1 € = 655,957 FCFA. Les montants sont affichés en euros et convertis au paiement.
 */
export const SITE_CURRENCY = "EUR";
export const XAF_PER_EUR = 655.957;

/** Montant à encaisser en FCFA pour un montant dans la devise donnée (FCFA arrondi à l'unité). */
export function toFcfa(amount: number, currency: string) {
  if (currency === "XAF" || currency === "XOF") return Math.round(amount);
  if (currency === "EUR") return Math.round(amount * XAF_PER_EUR);
  throw new Error(`Devise non convertible : ${currency}`);
}

/** Prix d'une formule en euros (stocké en centimes). */
export function planPriceEur(plan: { priceCents: number }) {
  return plan.priceCents / 100;
}
