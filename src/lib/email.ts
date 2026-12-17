import "server-only";
import { formatDate, formatMoney } from "@/lib/format";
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
type Row = [label: string, value: string];

function layout({
  heading,
  paragraphs,
  rows,
  after,
  cta,
}: {
  heading: string;
  paragraphs: string[];
  rows?: Row[];
  after?: string[];
  cta?: { label: string; url: string };
}) {
  const para = (p: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#1b1a18">${escape(p)}</p>`;
  const table = rows?.length
    ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 16px">${rows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:8px 12px 8px 0;border-top:1px solid #e4e4e0;font-size:14px;color:#5c5c58;white-space:nowrap;vertical-align:top">${escape(label)}</td><td style="padding:8px 0;border-top:1px solid #e4e4e0;font-size:16px;color:#1b1a18;word-break:break-word">${escape(value)}</td></tr>`,
        )
        .join("")}</table>`
    : "";
  const body = paragraphs.map(para).join("") + table + (after ?? []).map(para).join("");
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
  const amount = formatMoney(input.amount, input.currency);
  const paragraphs = [
    `Bonjour ${input.name},`,
    `La commission ${input.number} de ${amount} pour la mission « ${input.projectTitle} » n'est pas encore réglée.`,
    "Vous pouvez la régler en ligne, par Mobile Money ou par carte, depuis la page Factures de votre espace.",
  ];
  const url = `${APP_URL}/factures`;
  await send(
    input.to,
    `Rappel : commission ${input.number} à régler`,
    layout({ heading: "Commission à régler", paragraphs, cta: { label: "Voir mes commissions", url } }),
    `${paragraphs.join("\n\n")}\n\n${url}`,
  );
}

/** 3 jours avant la fin : rien n'est prélevé automatiquement, le freelance renouvelle en payant. */
export async function sendRenewalReminderEmail(input: { to: string; name: string; planName: string; endsAt: string }) {
  const paragraphs = [
    `Bonjour ${input.name},`,
    `Votre formule ${input.planName} se termine le ${formatDate(input.endsAt)}.`,
    "Rien n'est prélevé automatiquement. Pour garder vos crédits et continuer à envoyer des offres, renouvelez-la en Mobile Money depuis la page Abonnement. Les 30 jours s'ajoutent à la suite de la période en cours.",
  ];
  const url = `${APP_URL}/abonnements`;
  await send(
    input.to,
    `Votre formule ${input.planName} se termine le ${formatDate(input.endsAt)}`,
    layout({ heading: "Votre formule se termine bientôt", paragraphs, cta: { label: "Renouveler ma formule", url } }),
    `${paragraphs.join("\n\n")}\n\n${url}`,
  );
}

export async function sendSubscriptionEndedEmail(input: { to: string; name: string; planName: string }) {
  const paragraphs = [
    `Bonjour ${input.name},`,
    `Votre formule ${input.planName} a pris fin et vos crédits restants ont expiré.`,
    "Vous pouvez choisir une formule à tout moment pour recevoir de nouveaux crédits.",
  ];
  const url = `${APP_URL}/abonnements`;
  await send(
    input.to,
    `Votre formule ${input.planName} a pris fin`,
    layout({ heading: "Formule terminée", paragraphs, cta: { label: "Choisir une formule", url } }),
    `${paragraphs.join("\n\n")}\n\n${url}`,
  );
}

export interface MissionParty {
  name: string;
  email: string;
  phone?: string | null;
  company?: string | null;
  city?: string | null;
  country?: string | null;
  profileUrl?: string;
}

/**
 * Offre acceptée : chaque partie reçoit les coordonnées de l'autre, pour s'organiser et se payer directement.
 * Taf Africa ne garde pas l'argent de la mission ; le freelance règle 4 % de commission une fois la mission terminée.
 */
export async function sendMissionContactEmails(input: {
  projectTitle: string;
  price: number;
  currency: string;
  deliveryDays: number;
  client: MissionParty;
  freelance: MissionParty;
}) {
  const amount = formatMoney(input.price, input.currency);
  const rows = (party: MissionParty, withCompany: boolean): Row[] =>
    [
      ["Nom", party.name],
      ...(withCompany && party.company ? ([["Entreprise", party.company]] as Row[]) : []),
      ["E-mail", party.email],
      ["Téléphone", party.phone || "non renseigné"],
      ["Pays", party.country || "non renseigné"],
      ...(party.city ? ([["Ville", party.city]] as Row[]) : []),
    ] as Row[];
  const text = (paragraphs: string[], r: Row[], after: string[], url: string) =>
    [...paragraphs, r.map(([label, value]) => `${label} : ${value}`).join("\n"), ...after, url].join("\n\n");

  const toClient = {
    paragraphs: [
      `Bonjour ${input.client.name},`,
      `Vous avez accepté l'offre de ${input.freelance.name} pour « ${input.projectTitle} » : ${amount}, livraison en ${input.deliveryDays} jours. Voici ses coordonnées.`,
    ],
    rows: rows(input.freelance, false),
    after: [
      "Vous réglez le freelance directement, aux conditions convenues ensemble. Quand le travail est livré, déclarez la mission terminée dans votre espace.",
    ],
    cta: { label: "Ouvrir mes offres", url: `${APP_URL}/offres` },
  };
  const toFreelance = {
    paragraphs: [
      `Bonjour ${input.freelance.name},`,
      `${input.client.name} a accepté votre offre pour « ${input.projectTitle} » : ${amount}, livraison en ${input.deliveryDays} jours. Voici les coordonnées du client.`,
    ],
    rows: rows(input.client, true),
    after: [
      "Le client vous paie directement. Une fois la mission terminée, Taf Africa vous demandera 4 % de commission, à régler sous 7 jours.",
    ],
    cta: { label: "Ouvrir mes offres", url: `${APP_URL}/offres` },
  };

  await Promise.all([
    send(
      input.client.email,
      `Coordonnées de ${input.freelance.name} pour « ${input.projectTitle} »`,
      layout({ heading: "Offre acceptée", ...toClient }),
      text(toClient.paragraphs, toClient.rows, toClient.after, toClient.cta.url),
    ),
    send(
      input.freelance.email,
      `Votre offre est acceptée : coordonnées du client`,
      layout({ heading: "Votre offre est acceptée", ...toFreelance }),
      text(toFreelance.paragraphs, toFreelance.rows, toFreelance.after, toFreelance.cta.url),
    ),
  ]);
}
