# Contribuer

Merci de votre intérêt ! Les contributions sont bienvenues : corrections, nouvelles fonctions, traductions, documentation. En participant, vous acceptez le [code de conduite](CODE_OF_CONDUCT.md).

*English: contributions are welcome. Issues and pull requests can be written in English or French; code comments are in French. The commands below are the same in any language.*

Pour un changement important, ouvrez d'abord une issue : on se met d'accord sur l'approche avant que vous y passiez du temps. Pour une faille de sécurité, suivez [SECURITY.md](SECURITY.md), jamais une issue publique.

## Démarrer

Il faut [Node.js](https://nodejs.org) 22.22 ou plus récent. Faites un fork du dépôt sur GitHub, puis :

```bash
git clone https://github.com/<votre-compte>/R-Tracker.git
cd R-Tracker
git switch -c ma-contribution
npm install
npm run dev
```

`npm run dev` utilise votre vraie base. Pour travailler sans y toucher : `STAGE_DB=data/dev.db npm run dev` (PowerShell : `$env:STAGE_DB='data/dev.db'; npm run dev`).

## Avant une pull request

```bash
npm run typecheck
npm run lint       # ESLint, règles React comprises
npm run lint:extension   # règles de Firefox, sur l'extension
npm run coverage   # tests unitaires et d'intégration, 80 % de couverture au minimum
npm run e2e        # parcours complets dans un navigateur
npm run e2e:desktop      # l'application de bureau (Electron), si vous touchez à desktop/ ou server/start.ts
```

La CI refait ces vérifications, les tests unitaires sur Windows, macOS et Linux. Sur une pull request vers `development`, elle ne lance que celles qui concernent les fichiers modifiés. Tout est revérifié après la fusion, et avant chaque passage sur `main`. Les règles sont dans `scripts/ci-areas.mjs` : un fichier sans règle lance tout, donc un nouveau dossier fonctionne sans rien changer.

Sous Windows, les tests E2E utilisent Microsoft Edge. Ailleurs, lancez une fois `npx playwright install chromium`. Ils tournent sur une base jetable : vos données ne sont pas touchées.

## Où se trouve quoi

```
shared/   Logique pure, partagée : colonnes, profil, prompts, règles de relance, statistiques, import
server/   API Express et SQLite (node:sqlite) : repos, services, routes
server/mcp/     Serveur MCP, sur les mêmes services que l'API
desktop/            Application de bureau (Electron) : fenêtre, icône près de l'horloge, notifications, mises à jour
extension/          Extension de navigateur : src/ (TypeScript), static/ (manifeste, fenêtre)
src/      Interface React, Tailwind CSS, TanStack Query
e2e/      Parcours Playwright
```

## À savoir

- **Les colonnes sont des données.** Aucune règle ne doit tester l'identifiant ou le nom d'une colonne : utilisez sa `phase` (`prospect`, `sent`, `interview`…), définie dans `shared/pipeline.ts`.
- **Une migration ne se modifie plus** une fois publiée : ajoutez-en une nouvelle à la fin de la liste dans `server/db.ts`.
- **Les offres viennent du web, donc de sources non fiables.** Les outils MCP signalent les textes lus comme des données. Aucun ne doit supprimer, et ceux qui modifient l'existant passent par `requireWrite`.
- **`xlsx` vient du site de SheetJS**, pas de npm : `npm audit` et Dependabot ne le surveillent pas. Une fois par mois, comparez avec les versions et les avis de [git.sheetjs.com](https://git.sheetjs.com/sheetjs/sheetjs). En montant de version, reportez la nouvelle empreinte dans `scripts/xlsx-lock.test.mjs`.
- **L'API demande un jeton** (`server/auth.ts`). Une nouvelle route passe après ce contrôle dans `server/app.ts`. Dans les tests, `apiClient` l'envoie ; les tests de bout en bout l'imposent avec `STAGE_API_TOKEN`, lu seulement depuis le code source.
- **Les outils d'envoi aux boutiques** ont leur propre verrou, dans `tools/publish/`.
- **Le texte français sert de clé de traduction.** Dans l'interface, entourez chaque texte de `t('…')` (ou `tx` quand un argument est un élément React, `plural` pour les pluriels), avec `{0}`, `{1}` pour les valeurs. Ajoutez la version anglaise dans `shared/i18n-en.ts` : `shared/i18n.test.ts` échoue s'il en manque une. Côté serveur et dans les prompts, passez par `translate(lang, …)`. Les commentaires restent en français.
- **Sauvegardes automatiques, notifications et lancement au démarrage** sont dans `server/desktop.ts` et ses modules. Ils ne tournent que dans le vrai serveur : les tests et le serveur MCP utilisent `inertDesktop`, qui n'écrit ni n'affiche rien hors de la base. `STAGE_NOTIFICATIONS=off` coupe les notifications (tests E2E). Les réglages propres à l'ordinateur (dossier, notifications) passent par `settings.local()` et ne vont jamais dans une sauvegarde.
- **L'extension** se construit avec `npm run build:extension` (aussi lancé par `npm run build`) dans `build/extension/`, à charger telle quelle dans `chrome://extensions`. La lecture de la page est dans `extension/src/offer.ts`, testée sans navigateur : ajoutez-y un cas quand un site d'emploi change sa mise en page. Son API côté serveur (`server/routes/extension.ts`) n'accepte que l'origine d'une extension et ne fait qu'ajouter des offres : gardez-la aussi étroite.
- **L'application de bureau** est un processus Electron qui lance le même serveur (`server/start.ts`) et l'affiche dans sa fenêtre. `npm run desktop` l'ouvre avec les données du projet. `npm run package` fabrique l'installateur de votre système (electron-builder, réglé dans `electron-builder.yml`). `scripts/build-desktop.mjs` assemble d'abord `build/desktop/` : `main.cjs` (fenêtre et serveur), `mcp.cjs` (serveur MCP, lancé avec `ELECTRON_RUN_AS_NODE=1`) et l'interface. Les données vont dans le dossier de l'utilisateur, jamais à côté du programme. Gardez la logique dans des modules testables (`desktop/window.ts`, `desktop/updater.ts`…) : `desktop/main.ts` ne fait que les assembler. Lancez `npm run e2e:desktop` avant de toucher à `server/config.ts`, `server/start.ts` ou `desktop/`.
- **Le jeu** (`src/game/`) sépare le moteur (`engine.ts`, three.js, sans React) de l'interface (`ui/`). `Engine`, `Town` et `City` ne font qu'assembler : ce que fait le renard est dans `play/` (marche, conduite, caméra, guide…), ce qui compose la ville dans `world/town/` et `world/hub/`, et les écrans, touches et commandes dans `ui/city/`. Ajoutez une fonction dans le module qu'elle concerne, pas dans ces trois-là. Un objet est une liste de formes simples (`core/model.ts`) que `voxel.ts` découpe en cubes. Les pages de R-Tracker s'y affichent telles quelles, avec leur propre routeur (`ui/embedded-app.tsx`) : elles sont placées sous le canevas, que `core/page-hole.ts` rend transparent à l'endroit du tableau ou de l'écran. Regardez un changement dans les deux vues, de dos et isométrique. Dans le jeu, la touche `²` ouvre une console : `stats` affiche les performances, `noclip` traverse les murs, `voiture camaro` gare une voiture, `recommencer oui` efface la partie et relance la visite, et `base 2500` charge une base d'essai inventée (`server/trial-data.ts`), gardée en mémoire. `base colonnes` a un pipeline très personnalisé : essayez-y tout ce qui dépend d'une étape. La ville est bâtie par carrés de 64 m autour du renard (`world/sectors.ts`), et chaque modèle répété n'est dessiné qu'une fois (`core/pool.ts`) : mesurez un nouveau décor avec `base 25000`. `aide` et `bases` donnent la liste.
- **La ville du jeu** se déduit des candidatures. `places.ts` donne la rue d'une entreprise d'après son lieu, et `industries.ts` son secteur (aucun si ce n'est pas clair). `world/quarter.ts` dessine la ville pâté de maisons par pâté de maisons ; une rue y va d'un carrefour au suivant et n'a donc qu'un nom. `world/addresses.ts` distribue les terrains. Un terrain attribué est retenu dans la partie : si vous changez le tracé, augmentez `plan` dans `save.ts`, sinon des bâtiments changeraient de rue. Un nouveau secteur demande une règle, trois bâtiments (`models/industry-buildings.ts` et `industry-variants.ts`), un intérieur et une tenue ; `models/industries.test.ts` signale un oubli, et la commande `base secteurs` de la console les montre tous.
- Pas de données réelles dans les tests, les captures ou les issues. `server/demo.ts` fournit des candidatures inventées, et `npm run screenshots` (après `npm run build`) en tire des captures de l'application, en français et en anglais.

## Traduire

L'interface existe en français et en anglais. Le texte français sert de clé, et `shared/i18n-en.ts` donne sa traduction anglaise.

- **Améliorer l'anglais** : modifiez la valeur dans `shared/i18n-en.ts`, jamais la clé française (elle doit rester identique au texte du code). Les prompts envoyés aux IA passent par le même dictionnaire.
- **L'extension** a ses propres textes dans `extension/static/_locales/<langue>/messages.json`.
- **Une nouvelle langue** demande de modifier `LANGUAGES` dans `shared/i18n.ts` et les endroits qui supposent deux langues : ouvrez d'abord une issue.

## Publier une version

Les versions sont publiées par le mainteneur (Rowuni). Ajoutez simplement vos modifications dans la section « Non publié » de [CHANGELOG.md](CHANGELOG.md), si elles se voient pour l'utilisateur.

### Version expérimentale

Le mainteneur peut faire essayer une branche à quelques testeurs, sans la proposer aux autres :

1. Une seule fois : ajouter le secret `EXPERIMENTAL_CODE` dans Settings › Secrets and variables › Actions. C'est le code à donner aux testeurs. Le changer coupe l'accès aux versions suivantes, pas à celles déjà publiées.
2. Fusionner `development` dans la branche, puis la pousser.
3. Actions › **Experimental version** › Run workflow, avec le nom de la branche.

Les testeurs tapent le code dans **Paramètres › Versions expérimentales**. Une branche qui ajoute une migration ne se publie pas ainsi : une base déjà migrée ne recevrait plus la migration du même rang publiée ensuite.

## Licence des contributions

Le projet est sous licence [CC BY-NC-SA 4.0](LICENSE) : gratuit, sans usage commercial, et toute version modifiée reste sous la même licence. En proposant une contribution, vous acceptez qu'elle soit publiée sous cette licence. Pour toute question : [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com).

## Messages de commit

`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `perf:`, `ci:` ([Conventional Commits](https://www.conventionalcommits.org/fr/)).
