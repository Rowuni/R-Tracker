---
name: rtracker-visuel
description: Contrôle visuel de l'interface R-Tracker. À utiliser après toute modification de src/ ou des styles, avant de dire que c'est terminé, et quand l'utilisateur demande de regarder une page, de vérifier le mode sombre, l'anglais ou une petite fenêtre, ou signale un défaut d'affichage.
---

# Contrôle visuel

Le but : trouver les défauts d'affichage avant l'utilisateur.

## 1. Capturer

Choisir les pages touchées, puis celles qui utilisent un composant modifié. Pages : `accueil`, `pipeline`, `candidatures`, `statistiques`, `assistant`, `cv`, `tri`, `idees`, `import`, `parametres`, `a-propos`. `assistant:2` ouvre le deuxième onglet.

```bash
npm run build
node .claude/skills/rtracker-visuel/captures.mjs parametres assistant:2
```

- Par défaut, quatre variantes : clair, sombre, anglais, et petite fenêtre en sombre. `--tout` fait les huit.
- `--palette=ocean` change la couleur. À essayer si des couleurs ont été modifiées.
- Les captures vont dans `test-results/visuel/`, ignoré par git et vidé à chaque fois.
- Le serveur tourne sur des données fictives et un port libre. La vraie base n'est pas touchée.
- Ne pas lancer en même temps que `npm run e2e`, qui reconstruit `dist/`.

Le script signale aussi les textes et listes déroulantes peu lisibles, le défilement horizontal et les erreurs JavaScript. C'est un filet, pas un verdict : « aucun problème détecté » ne dispense pas de regarder.

## 2. Regarder

Ouvrir **chaque** capture avec l'outil de lecture d'image, et chercher :

- texte coupé, superposé, ou qui déborde de son cadre ;
- élément illisible ou qui se confond avec le fond, surtout en sombre ;
- alignements et espacements irréguliers, grand vide, page trop chargée ;
- texte resté en français dans la version anglaise ;
- écart avec [docs/DESIGN.md](../../../docs/DESIGN.md).

Ce que les captures ne montrent pas est à vérifier avec un petit script Playwright dans le dossier temporaire de la session, sur le modèle de `captures.mjs` : fenêtres, menus ouverts, survol, étapes et transitions de la visite guidée, liste vide.

## 3. Corriger et rendre compte

Corriger ce qui vient du changement en cours, puis recommencer sur les pages corrigées. Un défaut plus ancien est signalé, pas corrigé, sauf demande.

Terminer par les pages et variantes regardées, ce qui a été corrigé, et ce qui n'a pas pu être vérifié. Ne pas publier ces captures : la page Paramètres affiche un chemin de l'ordinateur. Pour le README, utiliser `npm run screenshots`.
