/**
 * Seed de la base Taf Africa.
 *   pnpm db:seed               données de référence : formules, catégories, compétences
 *   SEED_DEMO=1 pnpm db:seed   + comptes et projets de démonstration (mot de passe demo1234)
 * Le script peut être relancé : chaque insertion ignore ce qui existe déjà.
 */
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "./index";
import * as t from "./schema";

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const inDays = (days: number) => new Date(Date.now() + days * DAY);

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const SKILLS = [
  "Next.js", "React", "TypeScript", "Node.js", "Python", "Laravel", "WordPress", "UI Design",
  "UX Research", "Figma", "Motion Design", "Vidéo", "SEO", "Marketing digital", "Data", "IA",
];

const CATEGORIES: { name: string; slug: string; parent?: string }[] = [
  { name: "Développement", slug: "developpement" },
  { name: "Front-end", slug: "front-end", parent: "developpement" },
  { name: "Back-end", slug: "back-end", parent: "developpement" },
  { name: "Fullstack", slug: "fullstack", parent: "developpement" },
  { name: "Mobile", slug: "mobile", parent: "developpement" },
  { name: "WordPress / no-code", slug: "wordpress-no-code", parent: "developpement" },
  { name: "Design", slug: "design" },
  { name: "UI/UX", slug: "ui-ux", parent: "design" },
  { name: "Logo et identité", slug: "logo-identite", parent: "design" },
  { name: "Vidéo et motion", slug: "video-motion" },
  { name: "Motion design", slug: "motion-design", parent: "video-motion" },
  { name: "Marketing", slug: "marketing" },
  { name: "SEO", slug: "seo", parent: "marketing" },
  { name: "Social ads", slug: "social-ads", parent: "marketing" },
];

async function seedReference() {
  await db
    .insert(t.plans)
    .values([
      { code: "pro", name: "Pro", priceCents: 3190, priceXaf: 21000, monthlyCredits: 80, canSeeClient: true, sortOrder: 1 },
      { code: "pro_max", name: "Pro Max", priceCents: 5990, priceXaf: 39300, monthlyCredits: 200, canSeeClient: true, isFeatured: true, sortOrder: 2 },
      { code: "agence", name: "Agence", priceCents: 10990, priceXaf: 72100, monthlyCredits: 400, canSeeClient: true, sortOrder: 3 },
    ])
    .onConflictDoNothing({ target: t.plans.code });

  // Parents d'abord, puis relecture des ids : marche aussi quand les lignes existent déjà.
  const parents = CATEGORIES.filter((c) => !c.parent);
  await db
    .insert(t.categories)
    .values(parents.map((c, i) => ({ name: c.name, slug: c.slug, sortOrder: i * 10 })))
    .onConflictDoNothing({ target: t.categories.slug });
  const parentRows = await db
    .select({ id: t.categories.id, slug: t.categories.slug })
    .from(t.categories)
    .where(inArray(t.categories.slug, parents.map((c) => c.slug)));
  const parentId = new Map(parentRows.map((row) => [row.slug, row.id]));
  await db
    .insert(t.categories)
    .values(
      CATEGORIES.filter((c) => c.parent).map((c, i) => ({
        name: c.name,
        slug: c.slug,
        parentId: parentId.get(c.parent!),
        sortOrder: CATEGORIES.indexOf(c) * 10 + i,
      })),
    )
    .onConflictDoNothing({ target: t.categories.slug });

  await db
    .insert(t.skills)
    .values(SKILLS.map((name) => ({ name, slug: slugify(name) })))
    .onConflictDoNothing();
}

async function ids<T extends { id: string; key: string }>(rows: Promise<T[]>) {
  return new Map((await rows).map((row) => [row.key, row.id]));
}

async function seedDemo() {
  const [existing] = await db.select({ id: t.user.id }).from(t.user).where(eq(t.user.email, "client@taf-africa.com"));
  if (existing) {
    console.log("Démo déjà présente, rien à ajouter.");
    return;
  }
  const password = await hashPassword("demo1234");
  const people = [
    { key: "client", name: "Amina Diallo", email: "client@taf-africa.com", role: "client" as const, verified: false, days: 40 },
    { key: "freelance", name: "Koffi Mensah", email: "freelance@taf-africa.com", role: "freelance" as const, verified: true, days: 60 },
    { key: "designer", name: "Fatou Traoré", email: "designer@taf-africa.com", role: "freelance" as const, verified: true, days: 35 },
    { key: "admin", name: "Admin Taf", email: "admin@taf-africa.com", role: "admin" as const, verified: true, days: 90 },
  ];
  const userId = new Map(people.map((p) => [p.key, randomUUID()]));
  const u = (key: string) => userId.get(key)!;

  await db.transaction(async (tx) => {
    await tx.insert(t.user).values(
      people.map((p) => ({
        id: u(p.key),
        name: p.name,
        email: p.email,
        emailVerified: true,
        role: p.role,
        identityVerified: p.verified,
        referralCode: `${slugify(p.name).slice(0, 8)}-${randomUUID().slice(0, 4)}`.toUpperCase(),
        createdAt: ago(p.days),
      })),
    );
    await tx.insert(t.account).values(
      people.map((p) => ({ id: randomUUID(), userId: u(p.key), accountId: u(p.key), providerId: "credential", password })),
    );

    await tx.insert(t.clientProfiles).values({
      userId: u("client"),
      companyName: "Teranga Digital",
      city: "Dakar",
      country: "Sénégal",
      phone: "+221 77 000 00 00",
    });
    await tx.insert(t.freelanceProfiles).values([
      {
        userId: u("freelance"),
        slug: "koffi-mensah",
        title: "Développeur fullstack Next.js",
        bio: "Je construis des sites rapides et des applications web fiables pour les entreprises africaines qui veulent passer à l'échelle.",
        city: "Abidjan",
        country: "Côte d'Ivoire",
        phone: "+225 07 00 00 00 01",
        languages: ["Français", "Anglais"],
        dailyRate: 180000,
        verified: true,
      },
      {
        userId: u("designer"),
        slug: "fatou-traore",
        title: "Designer produit UI/UX",
        bio: "J'aide les startups à clarifier leur produit, dessiner leurs parcours et livrer une interface que les équipes aiment utiliser.",
        city: "Dakar",
        country: "Sénégal",
        languages: ["Français", "Anglais"],
        dailyRate: 150000,
        verified: true,
      },
    ]);

    const skill = await ids(tx.select({ id: t.skills.id, key: t.skills.name }).from(t.skills));
    const sk = (names: string[]) => names.map((name) => skill.get(name)!).filter(Boolean);
    await tx.insert(t.freelanceSkills).values([
      ...sk(["Next.js", "React", "TypeScript", "Node.js"]).map((skillId) => ({ freelanceId: u("freelance"), skillId })),
      ...sk(["UI Design", "UX Research", "Figma"]).map((skillId) => ({ freelanceId: u("designer"), skillId })),
    ]);
    await tx.insert(t.portfolioItems).values([
      { freelanceId: u("freelance"), title: "Boutique Kossa", description: "Refonte e-commerce avec paiement Orange Money.", sortOrder: 1 },
      { freelanceId: u("freelance"), title: "Dashboard logistique", description: "Tableau de bord temps réel pour une agence de transport.", sortOrder: 2 },
      { freelanceId: u("designer"), title: "Identité Niaam", description: "Direction artistique et design system pour une fintech.", sortOrder: 1 },
    ]);

    const cat = await ids(tx.select({ id: t.categories.id, key: t.categories.slug }).from(t.categories));
    const projects = [
      {
        key: "ecommerce",
        slug: "refonte-e-commerce-mode-abidjan",
        title: "Refonte e-commerce pour une marque de mode à Abidjan",
        description: "Nous voulons remplacer notre boutique actuelle par une expérience mobile-first, rapide et facile à administrer. Le projet inclut le catalogue, le panier, le paiement Mobile Money et un espace client.",
        category: "fullstack", budgetMin: 900000, budgetMax: 1500000, deadlineDays: 21, quotesCount: 1, viewsCount: 128, days: 2,
        skills: ["Next.js", "TypeScript", "Node.js"],
      },
      {
        key: "fintech",
        slug: "identite-visuelle-fintech",
        title: "Identité visuelle et application mobile pour une fintech",
        description: "Création d'une identité complète puis déclinaison dans une application mobile de gestion de paiements. Nous cherchons un designer capable de travailler avec une équipe produit.",
        category: "logo-identite", budgetMin: 500000, budgetMax: 900000, deadlineDays: 30, quotesCount: 1, viewsCount: 84, days: 4,
        skills: ["UI Design", "Figma", "UX Research"],
      },
      {
        key: "cabinet",
        slug: "site-vitrine-bilingue-cabinet",
        title: "Site vitrine bilingue pour un cabinet de conseil",
        description: "Un site clair en français et en anglais, avec une page équipe, des articles et un formulaire de contact. Hébergement et formation à la mise à jour inclus.",
        category: "wordpress-no-code", budgetMin: 300000, budgetMax: 600000, deadlineDays: 14, quotesCount: 1, viewsCount: 62, days: 1,
        skills: ["WordPress", "SEO"],
      },
      {
        key: "seo",
        slug: "strategie-seo-social-ads",
        title: "Stratégie SEO et campagnes social ads",
        description: "Audit SEO, plan de contenu trimestriel et mise en place de campagnes Meta et TikTok Ads pour une marque de cosmétiques.",
        category: "seo", budgetMin: 250000, budgetMax: 500000, deadlineDays: 45, quotesCount: 0, viewsCount: 41, days: 6,
        skills: ["SEO", "Marketing digital"],
      },
    ];
    const projectRows = await tx
      .insert(t.projects)
      .values(
        projects.map((p) => ({
          clientId: u("client"),
          categoryId: cat.get(p.category)!,
          slug: p.slug,
          title: p.title,
          description: p.description,
          budgetMin: p.budgetMin,
          budgetMax: p.budgetMax,
          deadlineDays: p.deadlineDays,
          quotesCount: p.quotesCount,
          viewsCount: p.viewsCount,
          publishedAt: ago(p.days),
          createdAt: ago(p.days),
        })),
      )
      .returning({ id: t.projects.id, slug: t.projects.slug });
    const project = new Map(projectRows.map((row) => [projects.find((p) => p.slug === row.slug)!.key, row.id]));
    await tx.insert(t.projectSkills).values(
      projects.flatMap((p) => sk(p.skills).map((skillId) => ({ projectId: project.get(p.key)!, skillId }))),
    );

    const quoteRows = await tx
      .insert(t.quotes)
      .values([
        { projectId: project.get("ecommerce")!, freelanceId: u("freelance"), price: 1200000, deliveryDays: 25, type: "premium" as const, status: "sent" as const, creditsSpent: 15, createdAt: ago(1),
          message: "Je peux livrer la boutique complète en 25 jours avec paiement Mobile Money et formation à l'administration." },
        { projectId: project.get("fintech")!, freelanceId: u("designer"), price: 750000, deliveryDays: 30, type: "simple" as const, status: "studied" as const, creditsSpent: 1, studiedAt: ago(1), createdAt: ago(3),
          message: "Je propose une identité complète et un design system mobile, avec deux itérations incluses." },
        { projectId: project.get("cabinet")!, freelanceId: u("freelance"), price: 450000, deliveryDays: 12, type: "simple" as const, status: "sent" as const, creditsSpent: 1, createdAt: ago(1),
          message: "Site bilingue prêt à l'emploi, avec formation courte pour votre équipe." },
      ])
      .returning({ id: t.quotes.id, projectId: t.quotes.projectId, freelanceId: t.quotes.freelanceId, message: t.quotes.message });

    const plan = await ids(tx.select({ id: t.plans.id, key: t.plans.code }).from(t.plans));
    const subs = await tx
      .insert(t.subscriptions)
      .values([
        { userId: u("freelance"), planId: plan.get("pro_max")!, status: "active" as const, currentPeriodStart: ago(10), currentPeriodEnd: inDays(20) },
        { userId: u("designer"), planId: plan.get("pro")!, status: "active" as const, currentPeriodStart: ago(8), currentPeriodEnd: inDays(22) },
      ])
      .returning({ id: t.subscriptions.id, userId: t.subscriptions.userId });
    const subOf = (key: string) => subs.find((s) => s.userId === u(key))!.id;

    await tx.insert(t.creditLedger).values([
      { userId: u("freelance"), subscriptionId: subOf("freelance"), delta: 200, reason: "plan_renewal" as const, note: "Renouvellement Pro Max", createdAt: ago(10) },
      { userId: u("freelance"), quoteId: quoteRows[0].id, delta: -15, reason: "quote_sent" as const, note: "Offre premium · e-commerce mode", createdAt: ago(1) },
      { userId: u("freelance"), quoteId: quoteRows[2].id, delta: -1, reason: "quote_sent" as const, note: "Offre simple · site vitrine", createdAt: ago(1) },
      { userId: u("designer"), subscriptionId: subOf("designer"), delta: 80, reason: "plan_renewal" as const, note: "Renouvellement Pro", createdAt: ago(8) },
      { userId: u("designer"), quoteId: quoteRows[1].id, delta: -1, reason: "quote_sent" as const, note: "Offre simple · fintech", createdAt: ago(3) },
    ]);

    const payments = await tx
      .insert(t.payments)
      .values([
        { userId: u("freelance"), subscriptionId: subOf("freelance"), kind: "subscription" as const, provider: "mtn_momo" as const, amount: 39300, status: "succeeded" as const, paidAt: ago(10), createdAt: ago(10) },
        { userId: u("designer"), subscriptionId: subOf("designer"), kind: "subscription" as const, provider: "wave" as const, amount: 21000, status: "succeeded" as const, paidAt: ago(8), createdAt: ago(8) },
      ])
      .returning({ id: t.payments.id });
    const year = new Date().getFullYear();
    await tx.insert(t.invoices).values(
      payments.map((p, i) => ({ paymentId: p.id, number: `FA-${year}-${String(i + 1).padStart(6, "0")}`, issuedAt: i === 0 ? ago(10) : ago(8) })),
    );

    for (const quote of quoteRows) {
      const [conversation] = await tx
        .insert(t.conversations)
        .values({ projectId: quote.projectId, clientId: u("client"), freelanceId: quote.freelanceId, quoteId: quote.id, lastMessageAt: ago(1), createdAt: ago(1) })
        .returning({ id: t.conversations.id });
      await tx.insert(t.messages).values({ conversationId: conversation.id, senderId: quote.freelanceId, body: quote.message, createdAt: ago(1) });
    }

    await tx.insert(t.notifications).values([
      { userId: u("client"), type: "new_quote" as const, title: "Nouvelle offre reçue", body: "Koffi Mensah a envoyé une offre premium pour votre projet e-commerce.", url: "/offres", createdAt: ago(1) },
      { userId: u("designer"), type: "quote_studied" as const, title: "Offre étudiée", body: "Votre offre pour le projet fintech a été lue par le client.", url: "/offres", createdAt: ago(1) },
      { userId: u("freelance"), type: "new_project" as const, title: "Nouveau projet correspondant", body: "Une mission Fullstack correspond à vos compétences.", url: "/projets/strategie-seo-social-ads", createdAt: ago(6) },
    ]);
    await tx.insert(t.reports).values({
      reporterId: u("designer"),
      targetType: "project",
      targetId: project.get("seo")!,
      reason: "Contenu dupliqué",
      details: "Le descriptif semble identique à une annonce publiée ailleurs.",
      createdAt: ago(2),
    });
  });
  console.log("Démo ajoutée : client@, freelance@, designer@, admin@taf-africa.com (mot de passe demo1234).");
}

async function main() {
  await seedReference();
  console.log("Données de référence en place.");
  if (process.env.SEED_DEMO === "1") await seedDemo();
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
