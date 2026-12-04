import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Mono, Figtree } from "next/font/google";
import "./globals.css";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const siteDescription =
  "Publiez un projet gratuitement, recevez des candidatures de freelances d'Afrique francophone et payez par Mobile Money ou carte. Aucune société n'est demandée pour travailler.";

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      description: siteDescription,
      areaServed: ["Côte d'Ivoire", "Sénégal", "Mali", "Burkina Faso", "Cameroun", "Bénin"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: siteDescription,
      inLanguage: "fr",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

// Couple tiré par design-taste-frontend (start.mjs deal --page software) : titres en
// Bricolage Grotesque 400, texte en Figtree 400/500, chiffres en DM Mono.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
  axes: ["wdth", "opsz"],
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

const dmMono = DM_Mono({
  variable: "--font-dm-mono",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  manifest: "/manifest.webmanifest",
  applicationName: "Taf Africa",
  appleWebApp: {
    capable: true,
    title: "Taf Africa",
    statusBarStyle: "default",
  },
  title: {
    default: "Taf Africa : marketplace freelance pour l’Afrique francophone",
    template: "%s · Taf Africa",
  },
  description: siteDescription,
  robots: { index: true, follow: true },
  keywords: [
    "freelance Afrique",
    "talents africains",
    "développeur freelance",
    "graphiste freelance",
    "missions freelance",
    "Mobile Money",
    "Taf Africa",
  ],
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Taf Africa",
    title: "Taf Africa : marketplace freelance pour l’Afrique francophone",
    description:
      "La marketplace qui réunit clients et freelances d'Afrique francophone.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Taf Africa",
    description:
      "La marketplace qui réunit clients et freelances d'Afrique francophone.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f7f5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${bricolage.variable} ${figtree.variable} ${dmMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-paper font-sans text-ink">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        {children}
      </body>
    </html>
  );
}
