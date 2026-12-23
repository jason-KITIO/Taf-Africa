import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Mono, Figtree } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const siteTitle = "Taf Africa : marketplace freelance pour l’Afrique francophone";
const siteDescription =
  "Publiez un projet gratuitement, recevez des candidatures de freelances d'Afrique francophone et réglez-les directement. Aucune société n'est demandée pour travailler.";
const shareDescription =
  "Projets publiés gratuitement, freelances sans société, commission de 4 % sur les missions conclues.";

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      description: siteDescription,
      logo: `${SITE_URL}/icon-512.png`,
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
    default: siteTitle,
    template: "%s | Taf Africa",
  },
  description: siteDescription,
  alternates: { canonical: "/" },
  category: "business",
  creator: SITE_NAME,
  publisher: SITE_NAME,
  formatDetection: { telephone: false, email: false, address: false },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  keywords: [
    "freelance Afrique",
    "talents africains",
    "développeur freelance",
    "graphiste freelance",
    "missions freelance",
    "freelance Abidjan",
    "freelance Dakar",
    "freelance Douala",
    "Taf Africa",
  ],
  // L'image de partage vient des fichiers app/opengraph-image.png et app/twitter-image.png (+ .alt.txt)
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "/",
    siteName: SITE_NAME,
    title: siteTitle,
    description: shareDescription,
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: shareDescription,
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
        <Analytics />
      </body>
    </html>
  );
}
