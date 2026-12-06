# ADR-0001 : passer du store JSON à Postgres (Neon + Drizzle)

**Statut :** Accepté
**Date :** 2026-12-06
**Décideurs :** porteur du projet Taf Africa

## Contexte

Toute l'application lit et écrit dans `src/lib/demo-store.ts`. C'est un objet en mémoire, recopié
dans `.data/taf-africa.json` à chaque écriture. Il compte environ 70 fonctions synchrones, et dix
pages lisent encore `getStore()` directement. Ce modèle ne tient pas en production :

- sur Vercel le disque est éphémère, et chaque instance a sa propre copie en mémoire ;
- deux requêtes simultanées peuvent dépenser deux fois les mêmes crédits ou dépasser le plafond
  d'offres d'un projet.

La base Neon existe déjà. Les deux migrations Drizzle y sont appliquées, mais les tables sont vides.
Le schéma (`src/db/schema.ts`) est normalisé et reprend les tables de better-auth (`user`, `session`,
`account`, `verification`). Il décrit encore le séquestre, retiré dans le commit `ace32b1`. Il n'y
a pas encore d'utilisateurs réels : la bascule peut se faire d'un seul coup.

## Décision

1. **Une couche de données asynchrone, `src/lib/data/`**, qui reprend les noms des fonctions du
   store et renvoie les mêmes types que `src/lib/types.ts`. Côté pages, la migration se réduit
   presque à ajouter `await`. Les dix pages qui lisaient `getStore()` passent par des fonctions
   dédiées.
2. **Le driver `@neondatabase/serverless` en mode Pool (WebSocket)**, celui que
   `src/db/index.ts` utilise déjà. Le mode HTTP ne gère pas les transactions interactives, et il
   nous en faut.
3. **Les écritures sensibles passent par une transaction** :
   - envoi d'offre : `UPDATE projects SET quotes_count = quotes_count + 1 WHERE quotes_count < max_quotes RETURNING`,
     puis `SELECT … FOR UPDATE` sur l'utilisateur pour lire le solde de crédits, puis insertion de
     l'offre et de l'écriture de crédit ;
   - abonnement, fin de mission et commission : une transaction chacun ;
   - un index unique bloque les doublons : une offre par freelance et par projet, une commission par
     offre, un avis par offre.
4. **La migration 0002 aligne le schéma sur le modèle sans séquestre** :
   - suppression de `escrows` et de l'enum `escrow_status` ;
   - nouvelle table `commissions` avec son enum de statut ;
   - nouvelle colonne `quotes.completed_at` ;
   - enums nettoyés : `payment_kind` perd `escrow_*` et `refund`, et `notification_type` remplace
     `escrow` par `commission`.

   Supprimer des valeurs d'enum ne pose aucun risque ici : la base est vide.
5. **L'authentification passe à better-auth dans la même phase.** Les tables sont déjà là, et les
   utilisateurs doivent vivre en base. Le mot de passe va dans `account.password`, la session dans
   `session`. `getCurrentUser`, `requireUser` et `requireRole` gardent leur signature.
6. **Le seed** : `pnpm db:seed` insère les données de référence (catégories, compétences, formules)
   et, avec `SEED_DEMO=1`, les comptes et les projets de démonstration du store actuel.
7. **Bascule d'un seul coup sur la branche.** Une fois toutes les pages migrées et vérifiées,
   `demo-store.ts` et `.data/` sont supprimés.

## Options étudiées

### A. Couche async qui reprend l'API du store (retenue)

| Dimension | Évaluation |
|---|---|
| Complexité | Moyenne : 70 fonctions à réécrire, mais les pages changent peu |
| Coût | Neon : offre gratuite au départ |
| Montée en charge | Bonne, et l'intégrité est garantie par la base (transactions, index uniques) |
| Familiarité | Le même contrat de types qu'aujourd'hui |

**Pour :** un seul contrat de types, diff lisible, typecheck pour repérer chaque appel oublié.
**Contre :** certaines listes vont multiplier les requêtes. On les regroupera en jointures là où ça compte.

### B. Pages qui appellent Drizzle directement

**Pour :** pas de couche en plus.
**Contre :** des règles métier dispersées (crédits, plafond, commission) et des types Drizzle dans
toute l'UI. Rejetée.

### C. Garder le JSON, sur un disque persistant ou dans Redis

**Pour :** presque aucun code à écrire.
**Contre :** pas de transactions, pas de requêtes, et ça ne tient pas sur plusieurs instances.
Rejetée.

## Compromis

Le Pool WebSocket demande une connexion persistante. Sur Vercel (Fluid compute), un Pool au niveau
du module est réutilisé entre les requêtes. Si les connexions posent problème, les lectures
pourront passer par le driver HTTP et seules les transactions garderont le Pool.

## Conséquences

- Plus facile : déployer, faire tourner plusieurs instances, garantir les crédits et le plafond,
  brancher les tâches planifiées et les e-mails.
- Plus difficile : les tests locaux demandent une base, via une branche Neon de développement.
- À revoir : l'index de recherche plein texte sur les projets, et le passage des pièces jointes en
  vrais fichiers (phase 4).

## Actions

1. [ ] Migration 0002 (commissions, `completed_at`, nettoyage du séquestre)
2. [ ] better-auth branché sur Drizzle, et `src/lib/auth.ts` adapté
3. [ ] `src/lib/data/` réécrit en async, pages et actions migrées
4. [ ] Seed de référence et de démo
5. [ ] Parcours testé sur la base, puis `demo-store.ts` et `.data/` supprimés
