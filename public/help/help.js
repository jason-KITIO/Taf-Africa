// Assistant d'aide de la landing : réponses par mots-clés, sans IA, sans dépendance.
// Seule la landing le charge ; l'application n'a plus de bouton d'aide.

const replies = [
  [/(publier|projet|client|devis|besoin|recrut)/, "Publier un projet est gratuit. Décrivez le travail, le budget et le délai : les freelances vous envoient leurs offres, 5 à 10 au maximum par projet."],
  [/(payer|paiement|mobile money|wave|orange|mtn|carte|stripe|moov|argent|réglement|règlement)/, "Le client règle le freelance directement, aux conditions fixées ensemble dans la messagerie. Taf Africa ne garde pas l’argent des missions. Les crédits et abonnements des freelances se paient par Mobile Money ou carte."],
  [/(commission|frais)/, "Une fois la mission terminée, le freelance règle à Taf Africa une commission de 4 % du montant convenu. Le client paie le freelance directement. Publier et consulter les projets reste gratuit."],
  [/(freelance|mission|talent|travail|candidat|postuler)/, "Créez votre profil gratuitement, puis postulez avec des crédits ou un abonnement. Aucune société n’est demandée."],
  [/(tarif|prix|abonnement|coût|credit|crédit|combien)/, "Consulter et publier est gratuit. Côté freelance : Pro à 31,90 €, Pro Max à 59,90 € et Agence à 109,90 € par mois."],
  [/(société|entreprise|statut|auto|indépendant|informel)/, "Aucune société n’est demandée. Une vérification d’identité suffit pour postuler."],
  [/(confiance|avis|vérifi|garantie|litige)/, "Chaque freelance vérifie son identité et reçoit des avis après ses missions. En cas de désaccord, vous pouvez ouvrir un litige depuis votre espace."],
  [/(bonjour|salut|hello|bonsoir|coucou)/, "Bonjour. Vous voulez publier un projet, trouver une mission ou connaître les tarifs ?"],
  [/(merci|top|super|parfait)/, "Avec plaisir. Autre chose ?"],
];

function reply(text) {
  const q = text.toLowerCase();
  for (const [re, answer] of replies) if (re.test(q)) return answer;
  return "Je réponds sur la publication d’un projet, les missions, les paiements et les tarifs. Reformulez avec un de ces mots, ou écrivez à l’équipe en bas de page.";
}

const root = document.createElement("div");
root.className = "help";
root.innerHTML = `
  <div class="help__panel" id="help-panel" role="dialog" aria-label="Aide Taf Africa" hidden>
    <div class="help__head">
      <p class="help__title">Une question ?</p>
      <button class="help__close" type="button" aria-label="Fermer l’aide">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
      </button>
    </div>
    <div class="help__log" aria-live="polite">
      <p class="help__msg help__msg--bot">Posez votre question : publier un projet, trouver une mission, paiements ou tarifs.</p>
    </div>
    <form class="help__form">
      <input class="help__input" name="q" autocomplete="off" placeholder="Votre question" aria-label="Votre question">
      <button class="help__send" type="submit" aria-label="Envoyer">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
    </form>
  </div>
  <button class="help__toggle" type="button" aria-expanded="false" aria-controls="help-panel">Besoin d’aide ?</button>
`;
document.body.appendChild(root);

const panel = root.querySelector(".help__panel");
const toggle = root.querySelector(".help__toggle");
const log = root.querySelector(".help__log");
const form = root.querySelector(".help__form");
const input = root.querySelector(".help__input");

function setOpen(open) {
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.textContent = open ? "Fermer" : "Besoin d’aide ?";
  if (open) input.focus();
  else toggle.focus();
}

toggle.addEventListener("click", () => setOpen(panel.hidden));
root.querySelector(".help__close").addEventListener("click", () => setOpen(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panel.hidden) setOpen(false);
});

function add(text, who) {
  const p = document.createElement("p");
  p.className = `help__msg help__msg--${who}`;
  p.textContent = text;
  log.appendChild(p);
  log.scrollTop = log.scrollHeight;
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const value = input.value.trim();
  if (!value) return;
  add(value, "me");
  input.value = "";
  window.setTimeout(() => add(reply(value), "bot"), 350);
});
