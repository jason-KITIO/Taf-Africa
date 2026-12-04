import { redirect } from "next/navigation";

// Taf Africa ne garde pas l'argent des missions : le client règle le freelance directement.
// L'ancienne page de séquestre n'a plus d'objet ; les liens anciens mènent au tableau de bord.
export default function PaiementsPage() {
  redirect("/tableau-de-bord");
}
