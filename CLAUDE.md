# R-Tracker

Suivi de candidatures libre et gratuit, pour une personne, sur son ordinateur : interface React, serveur Express et SQLite, application de bureau Electron, extension de navigateur, serveur MCP. Le dépôt est **public** : tout fichier suivi par git est publié.

Répondre dans la langue de l'utilisateur. Le code, les commentaires, les commits et la documentation sont en français.

## À lire selon la tâche

- Avant de modifier le code : la section « À savoir » de [CONTRIBUTING.md](CONTRIBUTING.md).
- Avant de toucher à l'interface : [docs/DESIGN.md](docs/DESIGN.md).
- Avant de toucher à l'API, à l'extension, au MCP ou aux mises à jour : le modèle de menace de [SECURITY.md](SECURITY.md). Il dit aussi ce que R-Tracker ne protège pas : ne pas ajouter de protection au-delà sans demande.

## Règles non négociables

- Chaque texte d'interface passe par `t()`, `tx` ou `plural` (`translate()` côté serveur), avec sa traduction dans `shared/i18n-en.ts`.
- Aucune règle ne teste l'identifiant ou le nom d'une colonne : utiliser sa `phase` (`shared/pipeline.ts`).
- Une migration publiée ne se modifie pas : en ajouter une à la fin de la liste dans `server/db.ts`.
- Une nouvelle donnée enregistrée sur l'ordinateur, ou un nouveau lancement au démarrage, est aussi couvert par `server/uninstall.ts` et le tableau « Désinstaller » du README.
- Aucune donnée réelle dans le code, les tests ou les captures. `npm run dev` ouvre la vraie base de l'utilisateur : préférer `npm run demo`, ou `STAGE_DB=data/dev.db`.
- Pas de caractère « — », pas d'emoji sans accord, pas de code commenté. Seule exception pour « — » : une donnée de test qui vérifie sa lecture (un CV ou une offre peut en contenir), avec un commentaire qui le dit.
- Un changement visible par l'utilisateur va dans « Non publié » de `CHANGELOG.md`.

## Git

- Les pull requests visent `development`. `main` ne reçoit que `development`, pour une version.
- Une tâche, une branche, un worktree : d'autres sessions peuvent utiliser ce dossier en même temps. Créer `../R-Tracker-<sujet>` depuis `origin/development`, sauf si l'utilisateur dit d'utiliser la branche en place. Vérifier la branche courante juste avant chaque commit.
- Messages au format Conventional Commits, en français, sans ligne `Co-Authored-By`.
- Ne jamais fusionner une pull request, pousser sur `main` ou `development`, ni poser une étiquette de version : c'est le mainteneur qui le fait.

## Vérifier

Le détail des commandes est dans [CONTRIBUTING.md](CONTRIBUTING.md#avant-une-pull-request).

- `typecheck`, `lint` et `coverage` peuvent tourner en même temps.
- `e2e`, `lint:extension` et les captures se lancent l'un après l'autre : ils reconstruisent les mêmes dossiers.
- `e2e` utilise un port et une base fixes : un seul à la fois sur l'ordinateur, tous worktrees confondus.
- Un changement d'interface se regarde avant d'être annoncé comme terminé : skill `rtracker-visuel`.
- Ne jamais écrire qu'un test passe sans l'avoir lancé.

## Skills du projet

| Skill | Quand |
|---|---|
| `rtracker-issue` | Traiter une issue seul, jusqu'à la pull request prête |
| `rtracker-livrer` | Terminer un travail en cours : vérifier, relire, commiter, pousser, ouvrir la pull request, suivre la CI |
| `rtracker-visuel` | Regarder l'interface en clair, sombre, anglais et petite fenêtre |
| `rtracker-review` | Relire une branche ou une pull request |
| `rtracker-dependances` | Dependabot et alertes de sécurité |
| `rtracker-version` | Préparer une version |
