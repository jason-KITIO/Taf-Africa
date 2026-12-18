/** Pays proposés à l'inscription et dans le profil : l'Afrique francophone d'abord, puis la diaspora. */
export const COUNTRIES = [
  "Algérie",
  "Bénin",
  "Burkina Faso",
  "Burundi",
  "Cameroun",
  "Centrafrique",
  "Comores",
  "Congo",
  "Côte d'Ivoire",
  "Djibouti",
  "Gabon",
  "Guinée",
  "Guinée équatoriale",
  "Madagascar",
  "Mali",
  "Maroc",
  "Mauritanie",
  "Niger",
  "RD Congo",
  "Rwanda",
  "Sénégal",
  "Tchad",
  "Togo",
  "Tunisie",
  "Belgique",
  "Canada",
  "France",
  "Suisse",
  "Autre pays",
] as const;

export function isKnownCountry(value: unknown): value is (typeof COUNTRIES)[number] {
  return typeof value === "string" && (COUNTRIES as readonly string[]).includes(value);
}
