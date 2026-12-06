import "server-only";
import { Resend } from "resend";
import { APP_URL } from "@/lib/site";

/**
 * E-mails transactionnels via Resend.
 * EMAIL_FROM doit utiliser un domaine vérifié dans Resend (par exemple « Taf Africa <bonjour@taf-africa.com> »).
 * Sans domaine vérifié, l'expéditeur de test onboarding@resend.dev n'écrit qu'à l'adresse du compte Resend.
 */
const FROM = process.env.EMAIL_FROM ?? "Taf Africa <onboarding@resend.dev>";
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

function escape(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

/** Gabarit sobre, lisible sur téléphone et dans les clients mail qui bloquent les images. */
function layout({ heading, paragraphs, cta }: { heading: string; paragraphs: string[]; cta?: { label: string; url: string } }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#1b1a18">${escape(p)}</p>`).join("");
  const button = cta
    ? `<p style="margin:24px 0"><a href="${escape(cta.url)}" style="display:inline-block;background:#d0106f;color:#ffffff;text-decoration:none;font-weight:600;font-size:16px;padding:12px 20px;border-radius:10px">${escape(cta.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#5c5c58">Si le bouton ne marche pas, copiez ce lien : <br><span style="word-break:break-all">${escape(cta.url)}</span></p>`
    : "";
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f7f7f5;font-family:Helvetica,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 16px">
    <p style="margin:0 0 24px;font-weight:800;letter-spacing:.02em;color:#1b1a18">TAF AFRICA<span style="color:#d0106f">.</span></p>
    <div style="background:#ffffff;border:1px solid #e4e4e0;border-radius:14px;padding:24px">
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;color:#1b1a18">${escape(heading)}</h1>
      ${body}${button}
    </div>
    <p style="margin:16px 0 0;font-size:13px;color:#5c5c58">Taf Africa, clients et freelances d'Afrique francophone.</p>
  </div></body></html>`;
}

async function send(to: string, subject: string, html: string, text: string) {
  if (!resend) {
    console.warn(`[email] RESEND_API_KEY absent, e-mail non envoyé à ${to} : ${subject}`);
    return;
  }
  const { error } = await resend.emails.send({ from: FROM, to, subject, html, text });
  if (error) console.error(`[email] échec d'envoi « ${subject} » :`, error.message);
}

export async function sendVerificationEmail(to: string, name: string, url: string) {
  const paragraphs = [`Bonjour ${name},`, "Confirmez votre adresse e-mail pour sécuriser votre compte Taf Africa. Le lien est valable une heure."];
  await send(
    to,
    "Confirmez votre adresse e-mail",
    layout({ heading: "Confirmez votre adresse", paragraphs, cta: { label: "Confirmer mon adresse", url } }),
    `${paragraphs.join("\n\n")}\n\n${url}`,
  );
}

export async function sendPasswordResetEmail(to: string, name: string, url: string) {
  const paragraphs = [
    `Bonjour ${name},`,
    "Vous avez demandé à changer votre mot de passe. Le lien est valable une heure.",
    "Si ce n'est pas vous, ignorez ce message : votre mot de passe reste le même.",
  ];
  await send(
    to,
    "Changer votre mot de passe",
    layout({ heading: "Nouveau mot de passe", paragraphs, cta: { label: "Choisir un nouveau mot de passe", url } }),
    `${paragraphs.join("\n\n")}\n\n${url}`,
  );
}

export async function sendCommissionReminderEmail(input: {
  to: string;
  name: string;
  number: string;
  amount: number;
  currency: string;
  projectTitle: string;
}) {
  const amount = `${input.amount.toLocaleString("fr-FR")} ${input.currency === "XAF" ? "FCFA" : input.currency}`;
  const paragraphs = [
    `Bonjour ${input.name},`,
    `La commission ${input.number} de ${amount} pour la mission « ${input.projectTitle} » n'est pas encore réglée.`,
    "L'équipe Taf Africa vous contactera pour le règlement. Vous pouvez suivre vos commissions dans votre espace.",
  ];
  const url = `${APP_URL}/factures`;
  await send(
    input.to,
    `Rappel : commission ${input.number} à régler`,
    layout({ heading: "Commission à régler", paragraphs, cta: { label: "Voir mes commissions", url } }),
    `${paragraphs.join("\n\n")}\n\n${url}`,
  );
}
