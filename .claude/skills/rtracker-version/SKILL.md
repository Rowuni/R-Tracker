---
name: rtracker-version
description: Prépare une nouvelle version de R-Tracker (numéro, changelog, vérifications, pull request vers main) et donne au mainteneur les commandes de publication. À utiliser quand il parle de sortir, préparer ou publier une version, demande si une version est prête, ou veut remettre main et development au même niveau.
argument-hint: <X.Y.Z>
---

# Préparer une version

Réservé au mainteneur. Claude prépare et vérifie. **Le mainteneur fusionne, pousse sur les branches protégées et pose l'étiquette** : une étiquette `v*` poussée publie la version chez tous les utilisateurs. Donner ces commandes, ne pas les lancer.

Si `prive/docs/publier-une-version.md` existe, le lire : c'est la procédure détaillée, et elle l'emporte sur ce résumé.

## 1. Est-on prêt ?

- Pull requests encore ouvertes vers `development`, bugs ouverts, CI verte sur `origin/development`.
- « Non publié » du CHANGELOG couvre ce qui a changé depuis la dernière étiquette (`git log --oneline v<précédente>..origin/development`).
- Numéro selon SemVer : correctifs seuls, `x.y.Z` ; fonctionnalité, `x.Y.0` ; rupture pour l'utilisateur, `X.0.0`.
- Gestes à demander à l'utilisateur après la mise à jour (extension à réappairer, par exemple) : les écrire en tête du CHANGELOG.

## 2. Préparer

Sur une branche `chore/version-X.Y.Z` depuis `origin/development` :

1. `npm version X.Y.Z --no-git-tag-version`.
2. CHANGELOG : ajouter `## [X.Y.Z] - AAAA-MM-JJ` sous « Non publié », qui reste en place et vide. Mettre à jour les liens de comparaison en bas du fichier.
3. Pour une version `x.Y.0` : réécrire `src/lib/highlights.ts` (cinq nouveautés au plus, traduites), que la page À propos affiche. Un test échoue tant que ce n'est pas fait.
4. Captures du README si l'interface a changé : `npm run build`, puis `npm run screenshots`.
5. Toutes les vérifications, `e2e:desktop` compris.
6. Commit `chore: version X.Y.Z`, push, pull request vers `development`.

## 3. Donner la suite au mainteneur

Vérifier l'état réel avant chaque commande, et ne donner que l'étape suivante :

1. Essai à blanc si Electron, le packaging ou `release.yml` ont changé : Actions › Release › **Run workflow** sur `development`. Les trois systèmes doivent être verts.
2. Pull request `development` vers `main`, fusionnée avec « Create a merge commit ».
3. Étiquette, sur `origin/main` :
   ```powershell
   git fetch origin
   git show origin/main:package.json | Select-String '"version"'
   git tag vX.Y.Z origin/main
   git push origin vX.Y.Z
   ```
4. Remettre `development` au niveau de `main`. Sans `--force`, git refuse si des commits seraient perdus :
   ```powershell
   git fetch origin; git push origin origin/main:development
   ```

## 4. Contrôler la publication

Workflow Release vert, version marquée **Latest** et non « Pre-release », fichiers attendus présents, et `latest.yml` au bon numéro.
