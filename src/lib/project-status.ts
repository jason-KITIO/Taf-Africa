import type { Project } from "@/lib/types";

type Tone = "neutral" | "success" | "warning" | "danger" | "info";

/**
 * Statut d'un projet tel que l'utilisateur le comprend. En base, un projet reste « open » tant que le client
 * n'a pas choisi d'offre ; s'il a déjà reçu toutes ses offres, il est « complet » : il n'en accepte plus.
 */
export function projectState(project: Pick<Project, "status" | "quotesCount" | "maxQuotes">): {
  label: string;
  tone: Tone;
  acceptsQuotes: boolean;
} {
  switch (project.status) {
    case "open":
      return project.quotesCount >= project.maxQuotes
        ? { label: "Complet", tone: "warning", acceptsQuotes: false }
        : { label: "Ouvert aux offres", tone: "success", acceptsQuotes: true };
    case "awarded":
      return { label: "Attribué", tone: "info", acceptsQuotes: false };
    case "closed":
      return { label: "Fermé", tone: "neutral", acceptsQuotes: false };
    case "cancelled":
      return { label: "Annulé", tone: "neutral", acceptsQuotes: false };
    case "hidden":
      return { label: "Masqué", tone: "danger", acceptsQuotes: false };
  }
}
