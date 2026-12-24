---
name: rtracker-livrer
description: Termine un travail en cours sur R-Tracker sans aller-retour, des vérifications à une pull request dont la CI est verte. À utiliser quand l'utilisateur demande de livrer, finir ou terminer une branche, ou de tout faire jusqu'à la pull request. Pour un simple « commit et push », faire seulement cela.
---

# Livrer un travail

Enchaîner toutes les étapes sans demander d'accord entre elles. S'arrêter seulement pour un choix que seul l'utilisateur peut faire, et poser alors toutes les questions en une fois.

**Limites** : ne jamais fusionner, pousser sur `main` ou `development`, forcer un push, ni affaiblir un test pour le faire passer.

## 1. Situer

- `git status`, branche courante, commits depuis `origin/development`. Sur `main` ou `development`, créer d'abord une branche.
- Fichiers sans rapport avec la tâche : ne pas les commiter, les signaler. Ils peuvent venir d'une autre session.
- Retirer ses propres fichiers d'essai.

## 2. Vérifier

Demander aux règles de la CI ce que les fichiers modifiés exigent :

```bash
git fetch -q origin
{ git diff --name-only --no-renames origin/development...HEAD; git diff --name-only --no-renames HEAD; git ls-files --others --exclude-standard; } | sort -u | node --input-type=module -e "
import { readFileSync } from 'node:fs';
import { checksFor } from './scripts/ci-areas.mjs';
console.info(checksFor(readFileSync(0, 'utf8').split('\n').filter(Boolean)));"
```

- `lint` : `npm run typecheck` et `npm run lint`. `unit` non vide : `npm run coverage`. Les lancer en même temps.
- Puis, l'un après l'autre : `extension` : `npm run lint:extension`. `e2e` : `npm run e2e`, avec la liste des parcours si ce n'est pas `all`. `desktop` : `npm run e2e:desktop`.
- Fichier de `src/` modifié : skill `rtracker-visuel`.

Corriger la cause d'un échec, puis relancer.

## 3. Relire avec un regard neuf

Compléter d'abord `CHANGELOG.md` (« Non publié ») si le changement se voit, et le README s'il devient faux.

Confier ensuite la relecture à un sous-agent, qui n'a pas écrit le code. Lui donner le chemin du dossier, la branche, l'issue, et la consigne de suivre `.claude/skills/rtracker-review/SKILL.md` en lecture seule. Lui transmettre les résultats de l'étape 2, pour qu'il ne relance pas les mêmes tests, et préciser que la pull request n'existe pas encore.

- Vérifier chaque remarque dans le code avant de l'appliquer.
- Corriger ce qui est bloquant ou important, et ce qui est mineur si c'est simple et dans le périmètre.
- Relancer les vérifications touchées. Une seconde relecture seulement si un point bloquant a été corrigé.

## 4. Commiter et pousser

- Vérifier la branche courante. Un commit par sujet, Conventional Commits en français, avec le numéro de l'issue. Pas de `Co-Authored-By`.
- `git push -u origin <branche>`.

## 5. Ouvrir la pull request

- Vers `development`, en brouillon, avec le modèle `.github/pull_request_template.md` : `Closes #<n>`, puis quelques lignes sur ce qui change pour l'utilisateur.
- Cocher seulement ce qui a été vérifié. Écrire « sans objet » ou « non lancé » à côté du reste.
- La case de licence est un accord personnel : la cocher seulement si `gh api user --jq .login` renvoie le propriétaire du dépôt, ou si l'auteur a donné son accord.
- Si la pull request existe déjà, compléter sa description sans effacer ce que l'utilisateur a écrit.

## 6. Suivre la CI

- `gh pr checks <n> --watch` en arrière-plan. En cas d'échec, lire le journal (`gh run view <id> --log-failed`), corriger et pousser. Après trois tentatives, s'arrêter et expliquer.
- Regarder aussi les commentaires de l'analyse de sécurité.
- CI verte : `gh pr ready <n>`.

## Compte rendu

1. Lien de la pull request, état de la CI, et si elle est prête à fusionner.
2. Ce que la relecture a trouvé, corrigé ou laissé.
3. **À tester à la main** : gestes précis et résultat attendu, seulement pour ce que les tests ne couvrent pas.
4. Ce qui n'a pas été vérifié.
