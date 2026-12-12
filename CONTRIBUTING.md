# Contribuer

Merci de votre intérêt ! Les contributions sont bienvenues : corrections, nouvelles fonctions, traductions, documentation. En participant, vous acceptez le [code de conduite](CODE_OF_CONDUCT.md).

*English: contributions are welcome. Issues and pull requests can be written in English or French; code comments are in French. The commands below are the same in any language.*

Pour un changement important, ouvrez d'abord une issue : on se met d'accord sur l'approche avant que vous y passiez du temps. Pour une faille de sécurité, suivez [SECURITY.md](SECURITY.md), jamais une issue publique.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173, rechargement à chaud
```

`npm run dev` utilise votre vraie base. Pour travailler sans y toucher : `STAGE_DB=data/dev.db npm run dev` (PowerShell : `$env:STAGE_DB='data/dev.db'; npm run dev`).

## Avant une pull request

```bash
npm run typecheck
npm run lint       # ESLint, règles React comprises
npm run coverage   # tests unitaires et d'intégration, 80 % de couverture au minimum
npm run e2e        # parcours complets dans un navigateur
```

Ajoutez une ligne dans la section « Non publié » de [CHANGELOG.md](CHANGELOG.md) si le changement se voit pour l'utilisateur. La CI refait ces vérifications, les tests unitaires sur Windows, macOS et Linux.

Sous Windows, les tests E2E utilisent Microsoft Edge. Ailleurs, lancez une fois `npx playwright install chromium`. Ils tournent sur une base jetable et un faux Claude Code : ni vos données ni votre quota ne sont touchés.

## Où se trouve quoi

```
shared/   Logique pure, partagée : colonnes, profil, prompts, règles de relance, statistiques, import
server/   API Express et SQLite (node:sqlite) : repos, services, routes
server/mcp/     Serveur MCP, sur les mêmes services que l'API
server/agent/   Lancement de Claude Code pour la recherche intégrée
server/standalone/  Point d'entrée de l'exécutable (scripts/build-standalone.mjs)
extension/          Extension de navigateur : src/ (TypeScript), static/ (manifeste, fenêtre)
src/      Interface React, Tailwind CSS, TanStack Query
e2e/      Parcours Playwright
```

## À savoir

- **Les colonnes sont des données.** Aucune règle ne doit tester l'identifiant ou le nom d'une colonne : utilisez sa `phase` (`prospect`, `sent`, `interview`…), définie dans `shared/pipeline.ts`.
- **Une migration ne se modifie plus** une fois publiée : ajoutez-en une nouvelle à la fin de la liste dans `server/db.ts`.
- **Les offres viennent du web, donc de sources non fiables.** L'agent de recherche n'a que deux outils MCP. Ne lui en ajoutez pas qui lisent les notes ou les contacts.
- **`xlsx` vient du site de SheetJS**, pas de npm : `npm audit` et Dependabot ne le surveillent pas. Vérifiez les nouvelles versions à la main.
- **Le texte français sert de clé de traduction.** Dans l'interface, entourez chaque texte de `t('…')` (ou `tx` quand un argument est un élément React, `plural` pour les pluriels), avec `{0}`, `{1}` pour les valeurs. Ajoutez la version anglaise dans `shared/i18n-en.ts` : `shared/i18n.test.ts` échoue s'il en manque une. Côté serveur et dans les prompts, passez par `translate(lang, …)`. Les commentaires restent en français.
- **Sauvegardes automatiques, notifications et lancement au démarrage** sont dans `server/desktop.ts` et ses modules. Ils ne tournent que dans le vrai serveur : les tests et le serveur MCP utilisent `inertDesktop`, qui n'écrit ni n'affiche rien hors de la base. `STAGE_NOTIFICATIONS=off` coupe les notifications (tests E2E). Les réglages propres à l'ordinateur (dossier, notifications) passent par `settings.local()` et ne vont jamais dans une sauvegarde.
- **L'extension** se construit avec `npm run build:extension` (aussi lancé par `npm run build`) dans `build/extension/`, à charger telle quelle dans `chrome://extensions`. La lecture de la page est dans `extension/src/offer.ts`, testée sans navigateur : ajoutez-y un cas quand un site d'emploi change sa mise en page. Son API côté serveur (`server/routes/extension.ts`) n'accepte que l'origine d'une extension et ne fait qu'ajouter des offres : gardez-la aussi étroite.
- **Version** : celle de `package.json`. L'étiquette publiée doit être la même (`v2.1.0` pour `2.1.0`), le workflow de publication le vérifie : c'est elle que l'exécutable compare pour annoncer une mise à jour.
- **L'exécutable** (`npm run package`) embarque Node et l'interface construite. Ses données vont dans le dossier de l'utilisateur, jamais à côté du programme. Testez-le avant de toucher à `server/config.ts` ou à `server/standalone/`. Une étiquette `v*` publie les trois systèmes via `.github/workflows/release.yml`.
- Pas de données réelles dans les tests, les captures ou les issues. `server/demo.ts` fournit des candidatures inventées, et `npm run screenshots` (après `npm run build`) en tire des captures de l'application, en français et en anglais.

## Traduire

L'interface existe en français et en anglais. Le texte français sert de clé, et `shared/i18n-en.ts` donne sa traduction anglaise.

- **Améliorer l'anglais** : modifiez la valeur dans `shared/i18n-en.ts`, jamais la clé française (elle doit rester identique au texte du code). Les prompts envoyés aux IA passent par le même dictionnaire.
- **L'extension** a ses propres textes dans `extension/static/_locales/<langue>/messages.json`.
- **Une nouvelle langue** demande de modifier `LANGUAGES` dans `shared/i18n.ts` et les endroits qui supposent deux langues : ouvrez d'abord une issue.

## Publier une version

1. Passez `version` dans `package.json` (par exemple `2.1.0`), et renommez la section « Non publié » de [CHANGELOG.md](CHANGELOG.md) avec ce numéro.
2. Essayez à la main ce qui a changé.
3. Commitez, puis `git tag v2.1.0` et `git push --tags` : le workflow `release.yml` construit les exécutables, les essaie et publie la version avec ses sommes de contrôle.

## Licence des contributions

Le projet est sous licence [CC BY-NC-SA 4.0](LICENSE) : gratuit, sans usage commercial, et toute version modifiée reste sous la même licence. En proposant une contribution, vous acceptez qu'elle soit publiée sous cette licence. Pour toute question : [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com).

## Messages de commit

`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `perf:`, `ci:` ([Conventional Commits](https://www.conventionalcommits.org/fr/)).
