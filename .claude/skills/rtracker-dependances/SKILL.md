---
name: rtracker-dependances
description: Traite les dépendances et alertes de sécurité de R-Tracker (pull requests Dependabot, alertes Dependabot, Code Scanning, jobs de mise à jour en échec) et regroupe ce qui est sûr dans une seule pull request. À utiliser dès que l'utilisateur parle de Dependabot, de dépendances à mettre à jour, de vulnérabilités ou d'alertes GitHub.
---

# Dépendances et alertes

## 1. Faire le point

```bash
gh pr list --author app/dependabot --state open
gh api --paginate 'repos/{owner}/{repo}/dependabot/alerts?state=open&per_page=100' --jq '.[]|"\(.number) \(.security_advisory.severity) \(.dependency.package.name) \(.dependency.manifest_path)"'
gh api --paginate 'repos/{owner}/{repo}/code-scanning/alerts?state=open&per_page=100' --jq '.[]|"\(.number) \(.rule.severity) \(.rule.description) \(.most_recent_instance.location.path)"'
gh run list --limit 100 --json databaseId,name,conclusion --jq '.[]|select(.conclusion=="failure")|"\(.databaseId) \(.name)"'
```

S'il n'y a rien à faire, le dire et s'arrêter.

## 2. Juger

- **Alerte** : le code vulnérable est-il livré à l'utilisateur, et atteignable avec nos données ? Un outil de `tools/publish/` n'est pas livré, mais il manipule les secrets des boutiques.
- **Mise à jour majeure** : lire les notes de version et chercher nos usages. En cas de doute, la laisser de côté et dire pourquoi.
- **Job Dependabot en échec** : `gh run view <id> --log-failed`, puis chercher `explanation`. La cause habituelle est un paquet parent qui impose une ancienne version (`npm ls <paquet>`). Trois issues : mettre à jour le parent, essayer un `overrides`, ou attendre le parent. Ne pas forcer une version majeure sans tester la commande qui s'en sert.

Particularités :
- `xlsx` vient du site de SheetJS, hors npm : comparer avec les versions de git.sheetjs.com, et reporter l'empreinte dans `scripts/xlsx-lock.test.mjs`.
- `vitest` et `@vitest/*` gardent la même version. `@types/node` suit Node 22.
- `tools/publish/` a son propre verrou, à vérifier avec `npm run lint:extension`.

## 3. Appliquer

Dans un worktree, sur une branche `chore/dependances-AAAA-MM-JJ` depuis `origin/development` :

1. Reprendre ce qui est sûr, un commit par groupe.
2. Suivre le skill `rtracker-livrer`. `package.json` n'a pas de règle dans la CI : tout est lancé, y compris l'application de bureau.
3. Lister dans la pull request les PR Dependabot qu'elle remplace. Ne pas les fermer, ne rejeter aucune alerte et ne rien fusionner sans accord.

## Compte rendu

Un tableau : paquet ou alerte, décision (inclus, laissé, à attendre), raison en une phrase. Puis ce qui demande une décision.
