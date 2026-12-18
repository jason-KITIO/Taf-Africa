import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth-server";
import { COUNTRIES } from "@/lib/countries";
import { parseCsv } from "@/lib/csv";
import { db, s } from "@/lib/data/core";
import { createProject, getCategories } from "@/lib/data/projects";
import { findUserByEmail } from "@/lib/data/users";

/**
 * Import d'un fichier de clients et de projets (modèle : /modeles/import-clients-projets.csv).
 * Une ligne = un client et, si le titre est rempli, un de ses projets. Un client présent sur plusieurs
 * lignes n'est créé qu'une fois. Relancer le même fichier ne crée pas de doublon : un client existant
 * est réutilisé, un projet du même titre chez le même client est ignoré.
 */
export const IMPORT_COLUMNS = [
  "client_nom",
  "client_email",
  "client_entreprise",
  "client_pays",
  "client_ville",
  "client_telephone",
  "projet_titre",
  "projet_description",
  "projet_categorie",
  "budget_min_eur",
  "budget_max_eur",
  "delai_jours",
  "competences",
] as const;

/** Colonnes facultatives : date de création (AAAA-MM-JJ) du client et du projet, pour reprendre un historique. */
export const IMPORT_OPTIONAL_COLUMNS = ["client_date_creation", "projet_date_creation"] as const;

const MAX_ROWS = 500;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ImportReport {
  dryRun: boolean;
  clientsCreated: number;
  clientsReused: number;
  projectsCreated: number;
  projectsSkipped: number;
  errors: string[];
}

type Row = Record<(typeof IMPORT_COLUMNS)[number] | (typeof IMPORT_OPTIONAL_COLUMNS)[number], string>;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Date de création lue dans le fichier : vide = maintenant ; sinon AAAA-MM-JJ, ni future ni avant 2000. */
function parseCreationDate(value: string): Date | null | "invalid" {
  if (!value) return null;
  if (!ISO_DAY.test(value)) return "invalid";
  const date = new Date(`${value}T09:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return "invalid";
  if (date.getTime() > Date.now() || date.getUTCFullYear() < 2000) return "invalid";
  return date;
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function createImportedClient(row: Row, createdAt: Date | null) {
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser(
    { name: row.client_nom.trim(), email: row.client_email.trim().toLowerCase(), emailVerified: false },
    { method: "email-password" },
  );
  // Mot de passe aléatoire jamais communiqué : le client choisit le sien avec « Mot de passe oublié ».
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(randomBytes(24).toString("base64url")),
  });
  // Le hook de création a ouvert un profil client vide : on le complète.
  await db
    .update(s.clientProfiles)
    .set({
      companyName: row.client_entreprise.trim(),
      country: row.client_pays.trim(),
      city: row.client_ville.trim(),
      phone: row.client_telephone.trim() || null,
    })
    .where(eq(s.clientProfiles.userId, user.id));
  if (createdAt) {
    await db.update(s.user).set({ createdAt }).where(eq(s.user.id, user.id));
    await db.update(s.clientProfiles).set({ createdAt }).where(eq(s.clientProfiles.userId, user.id));
  }
  return user.id;
}

export async function importClientsAndProjects(text: string, options: { dryRun: boolean }): Promise<ImportReport> {
  const report: ImportReport = { dryRun: options.dryRun, clientsCreated: 0, clientsReused: 0, projectsCreated: 0, projectsSkipped: 0, errors: [] };
  const table = parseCsv(text);
  if (table.length < 2) {
    report.errors.push("Le fichier est vide ou ne contient que l'en-tête.");
    return report;
  }
  const header = table[0].map((cell) => normalize(cell).replace(/ /g, "_"));
  const missing = IMPORT_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length) {
    report.errors.push(`Colonnes manquantes : ${missing.join(", ")}. Partez du modèle à télécharger.`);
    return report;
  }
  if (table.length - 1 > MAX_ROWS) {
    report.errors.push(`Le fichier contient ${table.length - 1} lignes : ${MAX_ROWS} au maximum par import.`);
    return report;
  }

  const categories = await getCategories();
  const categoryBy = new Map<string, string>();
  for (const category of categories) {
    categoryBy.set(normalize(category.slug), category.slug);
    categoryBy.set(normalize(category.name), category.slug);
  }
  const countryBy = new Map(COUNTRIES.map((country) => [normalize(country), country]));

  const rows: { line: number; row: Row }[] = table.slice(1).map((cells, index) => ({
    line: index + 2,
    row: Object.fromEntries([...IMPORT_COLUMNS, ...IMPORT_OPTIONAL_COLUMNS].map((column) => [column, (cells[header.indexOf(column)] ?? "").trim()])) as Row,
  }));

  // 1. Vérification de toutes les lignes avant d'écrire quoi que ce soit.
  const valid: {
    line: number;
    row: Row;
    categorySlug?: string;
    budgetMin?: number;
    budgetMax?: number;
    deadline?: number;
    clientCreatedAt: Date | null;
    projectCreatedAt: Date | null;
  }[] = [];
  for (const { line, row } of rows) {
    const problems: string[] = [];
    if (row.client_nom.length < 2) problems.push("nom du client manquant");
    if (!EMAIL.test(row.client_email)) problems.push("e-mail du client invalide");
    const country = countryBy.get(normalize(row.client_pays));
    if (!country) problems.push(`pays « ${row.client_pays || "vide"} » inconnu`);
    else row.client_pays = country;

    const clientCreatedAt = parseCreationDate(row.client_date_creation);
    if (clientCreatedAt === "invalid") problems.push("date de création du client invalide (AAAA-MM-JJ, pas dans le futur)");
    let projectCreatedAt = parseCreationDate(row.projet_date_creation);
    if (projectCreatedAt === "invalid") problems.push("date de création du projet invalide (AAAA-MM-JJ, pas dans le futur)");
    else if (projectCreatedAt && clientCreatedAt instanceof Date && projectCreatedAt < clientCreatedAt) {
      problems.push("le projet ne peut pas être créé avant son client");
    }
    if (!row.projet_titre) projectCreatedAt = null;

    let categorySlug: string | undefined;
    let budgetMin: number | undefined;
    let budgetMax: number | undefined;
    let deadline: number | undefined;
    if (row.projet_titre) {
      if (row.projet_titre.length < 6) problems.push("titre du projet trop court (6 caractères au moins)");
      if (row.projet_description.length < 30) problems.push("description du projet trop courte (30 caractères au moins)");
      categorySlug = categoryBy.get(normalize(row.projet_categorie));
      if (!categorySlug) problems.push(`catégorie « ${row.projet_categorie || "vide"} » inconnue`);
      budgetMin = Number(row.budget_min_eur.replace(/\s/g, "").replace(",", "."));
      budgetMax = Number(row.budget_max_eur.replace(/\s/g, "").replace(",", "."));
      if (!Number.isFinite(budgetMin) || !Number.isFinite(budgetMax) || budgetMin <= 0 || budgetMax < budgetMin) {
        problems.push("budget invalide (en euros, maximum au moins égal au minimum)");
      }
      deadline = Number(row.delai_jours);
      if (!Number.isInteger(deadline) || deadline < 1 || deadline > 365) problems.push("délai invalide (1 à 365 jours)");
    }
    if (problems.length) report.errors.push(`Ligne ${line} : ${problems.join(", ")}.`);
    else
      valid.push({
        line,
        row,
        categorySlug,
        budgetMin: Math.round(budgetMin ?? 0),
        budgetMax: Math.round(budgetMax ?? 0),
        deadline,
        clientCreatedAt: clientCreatedAt as Date | null,
        projectCreatedAt: projectCreatedAt as Date | null,
      });
  }

  // 2. Écriture (ou simulation) des lignes valides.
  const clientIds = new Map<string, string | null>();
  for (const item of valid) {
    const email = item.row.client_email.toLowerCase();
    try {
      if (!clientIds.has(email)) {
        const existing = await findUserByEmail(email);
        if (existing && existing.role !== "client") {
          report.errors.push(`Ligne ${item.line} : ${email} est déjà un compte ${existing.role}, pas un client.`);
          clientIds.set(email, null);
          continue;
        }
        if (existing) {
          report.clientsReused += 1;
          clientIds.set(email, existing.id);
        } else {
          report.clientsCreated += 1;
          clientIds.set(email, options.dryRun ? `nouveau:${email}` : await createImportedClient(item.row, item.clientCreatedAt));
        }
      }
      const clientId = clientIds.get(email);
      if (!clientId || !item.row.projet_titre) continue;

      const duplicate = clientId.startsWith("nouveau:")
        ? []
        : await db
            .select({ id: s.projects.id })
            .from(s.projects)
            .where(and(eq(s.projects.clientId, clientId), eq(s.projects.title, item.row.projet_titre)))
            .limit(1);
      if (duplicate.length) {
        report.projectsSkipped += 1;
        continue;
      }
      if (!options.dryRun) {
        const project = await createProject({
          clientId,
          title: item.row.projet_titre,
          description: item.row.projet_description,
          categorySlug: item.categorySlug!,
          budgetMin: item.budgetMin!,
          budgetMax: item.budgetMax!,
          deadlineDays: item.deadline!,
          skills: item.row.competences.split(/[|,]/).map((skill) => skill.trim()).filter(Boolean).slice(0, 12),
          attachments: [],
        });
        if (project && item.projectCreatedAt) {
          await db
            .update(s.projects)
            .set({ createdAt: item.projectCreatedAt, publishedAt: item.projectCreatedAt })
            .where(eq(s.projects.id, project.id));
        }
      }
      report.projectsCreated += 1;
    } catch (error) {
      report.errors.push(`Ligne ${item.line} : ${error instanceof Error ? error.message : "erreur inconnue"}.`);
    }
  }
  return report;
}
