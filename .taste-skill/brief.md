# Brief de refonte — Taf Africa (branche `redesign/nouveau-theme`)

Prompt d'origine : « refais-moi le design complet de l'application avec un nouveau thème, sur une
nouvelle branche, en utilisant tous les skills pour un design propre ». Reformulé pour que chaque
skill sache ce qu'on attend de lui :

## La demande

Refondre l'interface de Taf Africa (Next.js 16, Tailwind 4) avec un thème neuf, sans toucher à la
logique métier (`src/lib`, `src/app/actions`, `src/db`). Deux surfaces, deux niveaux de règles :

1. **La landing (`/`)** — page marketing, reconstruite avec **design-taste-frontend** (taste) :
   - kind `software` (une marketplace web = une app), page type `software`, langue `fr` ;
   - ce qui est vendu : « marketplace de freelances en Afrique francophone » ;
   - action principale : **« Publier un projet »** (gratuit) ; seconde action : « Trouver une mission » ;
   - thème **tiré par les scripts, jamais choisi au goût** (`start.mjs deal`, `deal.mjs`, `moments.mjs`) ;
   - une section par écran, bords égaux, hero qui entre au chargement, un moment tiré ;
   - le kit (`system.css`, `system.js`, motion, layout) copié dans `public/assets` et chargé tel quel ;
   - contrôle final : `copy-lint`, `consistency`, `check.mjs`, `perf` puis `gate.mjs` sur le serveur de dev.
2. **L'application (toutes les autres pages)** — même thème via les tokens Tailwind, avec :
   - le **système unique** de taste (`system.md`) : un seul bouton primaire rempli, un style de carte,
     une échelle de rayons, un style de lien, pas de capitales espacées, poids 400/500 seulement ;
   - le polish d'interaction de **emil-design-eng** : transitions sur propriétés précises, `:active`
     qui presse (scale .97), easing `ease-out` custom, rien qui apparaît depuis `scale(0)`, focus visible.
3. **Tous les textes** passent par **unslop** (version française) : pas de formules creuses
   (« incontournable », « en toute sérénité », « solution innovante »), pas de flatterie, pas de
   triplets décoratifs, phrases de longueurs variées, des faits plutôt que des adjectifs.

## Fiche de faits (seule matière autorisée — PRODUCT.md)

- Quoi : marketplace qui met en relation clients et freelances d'Afrique francophone.
- Pour qui : PME, particuliers, entrepreneurs ; freelances et petites structures. Surtout sur téléphone.
- Ce qu'ils font aujourd'hui : WhatsApp, bouche-à-oreille, plateformes étrangères qui exigent une société et une carte bancaire.
- Différence vraie : consultation gratuite ; candidature débloquée par crédits ou abonnement ;
  plafond de 5 à 10 candidatures par période ; paiement Mobile Money + Stripe ; aucune société requise.
- Chiffres : Pro 31,90 €, Pro Max 59,90 €, Agence 109,90 € ; commission 4 %.
- Limite assumée : le bouton « postuler » est verrouillé sans crédits ; l'assistant répond par mots-clés, sans IA.
- Aucune preuve réelle : **zéro témoignage, zéro statistique, zéro logo client inventé.**

## Thème tiré (plan ligne 2)

palette `card-pastels` (#f7f7f5 / #000 / accent #d0106f) — un fond neutre qui laisse parler les
profils et les missions, un accent framboise franc, lisible en plein soleil ; type `bricolage`
(Bricolage Grotesque / Figtree + DM Mono) ; radius `soft` ; hero `split` ; nav `nav-cards` ;
footer `footer-statement` ; close `close-type` ; rythme `surface-pairs` ; boutons `arrow` ;
marque `ring` ; fond éclairé `sky` ; moment `letters-assemble`.

## Voix (copy-voice)

Voice: direct-pratique — Pairs: clair sans être sec, sûr sans crier — Person: « vous » pour le
lecteur, Taf Africa sujet des phrases produit — Sentences: 8 à 16 mots, une longue par section —
Humour: aucun dans le hero, les prix, la FAQ — House words: projet, mission, freelance, crédits,
Mobile Money — Never: mots-vertu, slogan, faux chiffres.

---

# Passe 2 — retours du 4 décembre 2026

Prompt d'origine : « la page /projets ne me plaît pas, refais-la de zéro ; sur le dashboard il y a
des menus inutiles ; sur la landing ne dis pas qu'on va payer les gens, l'application ne bloque pas
l'argent ; le design du dashboard ne me plaît pas ; reformule le prompt pour bien utiliser les skills. »

## Faits corrigés (remplacent la fiche de faits ci-dessus là où elle diverge)

- **Pas de séquestre.** Taf Africa ne reçoit, ne bloque et ne verse jamais l'argent d'une mission.
  Le client règle le freelance directement, comme ils en conviennent.
- **Commission de 4 %** sur une mission conclue : maintenue (décision du client).
- Mobile Money et carte servent aux **abonnements et crédits des freelances**, pas aux missions.
- Bannis partout (landing, app, aide) : « fonds bloqués », « séquestre », « paiement sécurisé »,
  « libérer les fonds », « payé à la livraison par Taf Africa ».

## Ce qui est demandé, skill par skill

1. **Page `/projets` — reconstruite de zéro.**
   - *frontend-design* : plan en deux passes (tokens, wireframe ASCII, principes), relu contre les
     défauts génériques avant d'écrire. Un seul élément mémorable, le reste calme.
   - L'élément mémorable vient du produit : **le plafond de candidatures** (5 à 10 par projet).
     Chaque projet montre ses places restantes, en vrai (`quotesCount` / `maxQuotes`).
   - Liste en lignes, pas en grille de cartes identiques (défaut « SaaS-card kit »). Budget en
     chiffres alignés, délai, compétences. Recherche et catégorie en GET, sans JavaScript.
   - *taste system.md* : un seul bouton rempli par vue (celui de l'en-tête), un style de lien,
     textes lus en 16 px, gris réservé aux méta, rien sous 13 px, pas de capitales espacées.
2. **Espace connecté (dashboard) — menus et design.**
   - Menu latéral retiré : « Paiements sécurisés », « Mes projets / Trouver des projets » (déjà
     dans la barre du haut), « Publier un besoin » (bouton de l'en-tête), « Notifications »
     (devient une cloche avec compteur dans la barre du haut), « Messagerie » (déjà en haut).
   - Gardé : Vue d'ensemble, Offres, Crédits (freelance), Profil, Factures, Avis, Litiges, Parrainage.
   - Bouton « Besoin d'aide ? » retiré de l'application, **gardé seulement sur la landing**.
   - Mise en page décidée avec *taste* (kind software) : rail gauche court avec l'identité de
     l'utilisateur, contenu centré sur l'activité réelle (projets, offres, messages, crédits) au lieu
     d'une rangée de tuiles statistiques ; sur téléphone, onglets défilants sous l'en-tête.
   - Encre : `#000` interdit par system.md → noir chaud `#1b1a18`.
3. **Landing.** Retirer toute promesse de paiement par la plateforme (hero, étapes, maquettes, FAQ,
   méta). Ajouter le bouton d'aide (même réponses par mots-clés, sans séquestre), au-dessus de la
   barre d'action mobile.
4. **unslop (français)** sur tous les textes touchés : pas de « sans détour », « en toute
   sérénité », « vérifiés » sans preuve, pas de flèches « → » décoratives, pas de méta
   « A · B · C » quand une phrase suffit, verbes d'action sur les boutons.
5. **Contrôles** : lint, typecheck, captures 1440 et 390 des pages `/projets`, `/tableau-de-bord`
   (client et freelance), relues à l'œil contre la checklist de taste.

## Plan de design, passe 2 (frontend-design, relu avant code)

**Tokens** : paper `#f7f7f5` (fond), surface `#ffffff` (panneaux), sand `#ebebe8` (pistes, puces),
ink `#1b1a18`, muted `#5c5c58` (méta seulement), accent framboise `#d0106f` (bouton de l'en-tête,
liens, focus, places prises). Bricolage Grotesque pour titres et montants, Figtree pour le reste.
Chiffres en Figtree tabulaire, **pas de mono pour les petites étiquettes** (défaut générique).

**L'élément mémorable : la jauge de places.** Un projet accepte 5 à 10 offres. Chaque projet
affiche une rangée de segments, un par place : pris en framboise, libres en sable, avec
« 2 places libres » en clair. Même composant sur `/projets` et dans le dashboard. Tout le reste
reste calme : panneaux blancs à un filet, lignes séparées par des filets, aucune ombre.

```
/projets (≥1024)                                   /projets (390)
┌ header ─────────────────────────────────────┐   ┌ header ───────────┐
│ Projets ouverts            [ rechercher   ] │   │ Projets ouverts   │
│ 12 projets publiés par des clients…         │   │ [ rechercher    ] │
├──────────────┬──────────────────────────────┤   │ Tous Web Design ›│ (défile)
│ Catégorie    │ Titre du projet      450 000 │   ├───────────────────┤
│ ● Tous   12  │ 2 lignes de description FCFA │   │ Titre du projet   │
│   Web     5  │ React · Wave   ▮▮▮▯▯ 2 libres│   │ 2 lignes…         │
│   Design  3  ├──────────────────────────────┤   │ 450 000 FCFA      │
│ Trier        │ …                            │   │ ▮▮▮▯▯ 2 libres    │
│ ○ récents    │                              │   └───────────────────┘
│ ○ budget     │                              │
└──────────────┴──────────────────────────────┘
```

```
Dashboard (≥1024)                                   Dashboard (390)
┌──────────────┬──────────────────────────────┐   ┌ header ───────────┐
│ (AD) Amina D.│ Bonjour Amina                │   │ Vue d'ens. Offres›│ onglets défilants
│ Cliente      │ 2 projets ouverts, 3 offres  │   ├───────────────────┤
├──────────────┤ à lire.                      │   │ Bonjour Amina     │
│ Vue d'ens.   │ ┌ Vos projets ─────────────┐ │   │ phrase-résumé     │
│ Offres reçues│ │ ligne + jauge + budget   │ │   │ Vos projets       │
├──────────────┤ └──────────────────────────┘ │   │ Offres à lire     │
│ Profil       │ ┌ Offres à lire ┐┌ Messages ┐ │   │ Messages          │
│ Factures …   │ └───────────────┘└──────────┘ │   └───────────────────┘
│ Se déconnecter                               │
└──────────────┴──────────────────────────────┘
```

**Relecture contre les défauts** (ce qui a été changé avant de coder) :
- Rangée de 4 tuiles statistiques → remplacée par **une phrase-résumé** (« 2 projets ouverts, 3 offres
  à lire ») : un chiffre sans action ne sert à rien sur un tableau de bord de marketplace.
- Grille de cartes identiques sur `/projets` → **liste en lignes** dans un seul panneau.
- Étiquette « Espace client » au-dessus du titre → supprimée ; le rôle passe sous le nom dans le rail.
- Flèches « → » collées aux liens → supprimées ; liens au verbe (« Voir les offres »).
- Alignement à gauche partout, montants alignés à droite dans les lignes.
