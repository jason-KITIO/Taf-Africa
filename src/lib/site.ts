export const SITE_URL = "https://taf-africa.com";
export const SITE_NAME = "Taf Africa";

/** Invitation au serveur Discord de la communauté. */
export const DISCORD_URL = "https://discord.gg/ZjcFBy5pw";

/** Image de partage (1200x630). Les pages qui définissent leur propre openGraph la reprennent explicitement. */
export const SHARE_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Taf Africa, marketplace de freelances d’Afrique francophone : une liste de projets ouverts avec leur budget en euros et les places d’offres encore libres.",
};

/** Adresse de l'application qui tourne (liens des e-mails, callbacks d'auth). En local : http://localhost:3000. */
/** Adresse de l'application : variable explicite, sinon l'URL de la préversion Vercel, sinon le serveur local. */
export const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
).replace(/\/$/, "");
