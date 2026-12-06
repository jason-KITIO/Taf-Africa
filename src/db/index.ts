import { env } from "node:process";
import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

const connectionString = env.DATABASE_URL ?? "postgres://user:password@localhost:5432/taf_africa";

// Les requêtes simples passent par HTTP (pas de connexion à maintenir) ;
// seules les transactions ouvrent un WebSocket. Voir docs/adr/0001-postgres-drizzle.md.
neonConfig.poolQueryViaFetch = true;

// Erreurs levées avant l'envoi de la requête : la rejouer ne peut pas écrire deux fois.
const RETRYABLE = new Set(["UND_ERR_CONNECT_TIMEOUT", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);
function connectCode(error: unknown) {
  const cause = (error as { cause?: { code?: string } })?.cause;
  return cause?.code;
}
neonConfig.fetchFunction = async (input: RequestInfo | URL, init?: RequestInit) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(input, init);
    } catch (error) {
      const code = connectCode(error);
      if (attempt >= 3 || !code || !RETRYABLE.has(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
    }
  }
};

const globalForDb = globalThis as typeof globalThis & { __tafPool?: Pool };

// Un seul pool par processus, y compris entre les rechargements du serveur de dev.
const pool = globalForDb.__tafPool ?? new Pool({ connectionString, max: 5, idleTimeoutMillis: 30_000 });
if (!globalForDb.__tafPool) {
  // Neon ferme les connexions inactives : on journalise au lieu de laisser l'erreur tuer le processus.
  pool.on("error", (error: Error) => console.error("[db] connexion perdue :", error.message));
  globalForDb.__tafPool = pool;
}

export const db = drizzle({ client: pool, schema });
export { schema };
