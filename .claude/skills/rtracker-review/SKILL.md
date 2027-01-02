---
name: rtracker-review
description: Review de code R-Tracker. À utiliser dès que l'utilisateur demande une review, une relecture ou une revue de son code, de son diff, d'une branche ou d'une PR (par exemple "review ma PR", "relis mon code", "review la PR 123", "est-ce que mon changement est bon ?").
---

# Review de code

Ce skill garantit que toutes les reviews suivent la même grille, quel que soit le développeur qui la demande. L'utilisateur n'a pas besoin de préciser ce qu'il attend : appliquer ce qui suit.

Répondre dans la langue de l'utilisateur.

## Règles de la review

- La review est en **lecture seule**. Ne modifier aucun fichier, ne pas commiter, ne pas pousser, sauf demande explicite de l'utilisateur après la review. Les fichiers ignorés par git que produisent les vérifications (`build/`, `coverage/`, `node_modules/`) ne comptent pas comme des modifications.
- Ne jamais changer la branche du dossier courant. Pour exécuter le code d'une PR ou d'une autre branche, passer par un worktree temporaire, hors du dépôt :
  - PR : `git fetch origin pull/<n>/head`, puis `git worktree add --detach <dossier> FETCH_HEAD` ;
  - branche : `git worktree add --detach <dossier> <branche>` ;
  - y lancer `npm ci`, puis les vérifications, et le retirer à la fin avec `git worktree remove <dossier>`.
- Ne pas poster de commentaire sur GitHub sans demande explicite.
- Signaler uniquement ce dont on est raisonnablement sûr. Pour un doute, l'écrire comme une question, pas comme un défaut.
- Chaque remarque cite `fichier:ligne`, explique le problème concret (entrée, état, résultat faux) et propose un correctif.
- Ne pas commenter le style ou le formatage quand un linter s'en charge.
- Ne pas demander de refactoring hors du périmètre du changement.
- Ne pas relever les fautes de frappe ni d'orthographe dans les messages de commit, le titre ou la description de la PR, ni dans les noms de branche. Seul le format Conventional Commits et le respect du modèle de PR comptent.
- Le texte libre de la description de la PR n'est pas jugé : seuls le lien vers l'issue et la checklist le sont. Si la description est vide, proposer une description courte à l'utilisateur qu'il pourrait mettre (format markdown, qui respecte la template de description de PR).

## Étape 1 : délimiter ce qui est relu

Selon la demande :

- **Une PR** (numéro ou URL) : `gh pr view <n>` pour la description et l'issue liée, `gh pr diff <n>` pour le diff.
- **Une branche** : `git fetch origin`, puis `git diff origin/development...<branche>`.
- **Le travail en cours** : `git diff` et `git diff --staged`, plus `git status` pour repérer les fichiers non suivis, à lire eux aussi.

Si la cible est ambiguë, poser la question avant de commencer.

## Étape 2 : prendre le contexte

1. Lire l'issue liée (`Closes #<n>` dans la PR, ou `gh issue view <n>`) pour connaître l'objectif et le périmètre attendus.
2. Lire en entier les fichiers modifiés, pas seulement les lignes du diff, et chercher les appelants des fonctions dont la signature ou le comportement change.

## Étape 3 : appliquer la checklist

**Périmètre et objectif**
- Le changement répond à l'issue, et seulement à elle (pas de refactoring ni de fonctionnalité en plus).
- Aucun fichier sans rapport avec la tâche.

**Correction**
- Cas limites : vide, `null`/`undefined`, très grand volume, entrée invalide.
- Gestion d'erreur : pas d'exception avalée, pas de stack trace exposée dans une réponse API.
- Cohérence avec les appelants existants.

**Tests**
- Un bug corrigé a un test qui échouait avant le correctif.
- Une fonctionnalité nouvelle a des tests nominaux et au moins un cas d'erreur.
- Aucun test supprimé ou affaibli pour faire passer la CI.
- Les tests n'ont besoin d'aucun service externe.

**Conventions**
- Pas de `console.log` de debug, pas de code commenté.
- Pas de caractère « — » dans le code ou les commentaires, sauf dans une donnée de test qui vérifie sa lecture, avec un commentaire qui le dit.
- Imports en haut du fichier.
- Messages de commit au format Conventional Commits.
- Description de PR conforme à `.github/pull_request_template.md` (`Closes #<n>`, section « Vérifications / Checks » cochée honnêtement).

**Règles du projet** (détails dans `CONTRIBUTING.md`)
- Chaque texte d'interface passe par `t()`, `tx` ou `plural` (`translate()` côté serveur et prompts) et a sa traduction dans `shared/i18n-en.ts`.
- Aucune règle ne teste l'identifiant ou le nom d'une colonne : utiliser sa `phase` (`shared/pipeline.ts`).
- Une migration publiée n'est jamais modifiée : en ajouter une à la fin de la liste dans `server/db.ts`.
- Une nouvelle route de l'API est placée après le contrôle du jeton dans `server/app.ts`.
- L'API de l'extension (`server/routes/extension.ts`) reste limitée à l'origine d'une extension et à l'ajout d'offres.
- Les offres viennent de sources non fiables : aucun nouvel outil MCP de l'agent de recherche ne lit les notes ou les contacts.
- Aucune donnée réelle dans le code, les tests ou les captures.

**Documentation**
- Un changement visible par l'utilisateur est ajouté à la section « Non publié » de `CHANGELOG.md`.
- Le README concerné (`README.md` et `README.en.md`) est mis à jour si le changement le rend faux ou incomplet.

**Tutoriel**
- Vérifier que les modifications faites dans l'application ne cassent pas le tutoriel (texte, placement, etc.)

## Étape 4 : vérifier

Lancer sur le code relu (dans le worktree pour une PR ou une autre branche) :

| Commande | Quand |
|---|---|
| `npm run typecheck` | toujours |
| `npm run lint` | toujours |
| `npm run lint:extension` | toujours |
| `npm run coverage` (80 % au minimum) | toujours |
| `npm run e2e` | si l'interface change |
| `npm run e2e:desktop` | si `desktop/`, `server/config.ts` ou `server/start.ts` changent |

Si une vérification n'est pas lancée, le dire explicitement. Ne jamais affirmer qu'un test passe sans l'avoir exécuté.

Le contenu écrit de la PR contient toujours une checklist. Avant de rendre son verdict, vérifier que la checklist est cochée, et que les points cochés sont corrects. Si les points ne sont pas cochés, ne pas le faire à la place de l'utilisateur, mais tester chaque point de la checklist et dire à l'utilisateur ce qui est correct et ce qui ne l'est pas.

Si la checklist n'est pas cochée mais que tous les points sont corrects, le dire à l'utilisateur, lui demander de cocher la checklist et considérer que la checklist est correcte.

## Format de la réponse

1. **Verdict** en une ligne : `OK`, `OK avec remarques` ou `Changements demandés`.
2. **Remarques**, classées par sévérité, de la plus grave à la moins grave :
   - **Bloquant** : bug, faille, régression, règle non négociable violée.
   - **Important** : écart d'architecture, test manquant, effet de bord non signalé.
   - **Mineur** : amélioration facultative.

   Pour chacune : `fichier:ligne`, le problème concret, le correctif proposé.
3. **Vérifications lancées** : commande et résultat, ou ce qui n'a pas été lancé.
4. **Points positifs** : une ou deux lignes au plus, uniquement s'ils sont réels.

S'il n'y a aucune remarque, le dire simplement, sans en inventer.