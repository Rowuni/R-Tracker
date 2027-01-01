# Principes d'interface

Ce que R-Tracker cherche à être à l'écran. À lire avant de créer ou de modifier une page.

**Le but : comprendre d'un seul coup d'œil, et tout atteindre facilement.** Une page n'a pas à être impressionnante.

## Textes

- Ne pas expliquer l'évident. Un texte d'aide reste seulement s'il évite une erreur ou répond à une vraie question.
- Une explication dit à quoi sert la chose pour l'utilisateur, pas comment elle marche.
- Des libellés complets et sans ambiguïté : « Objectif de candidatures envoyées » plutôt que « Candidatures envoyées ».
- Une phrase simple plutôt qu'un exemple qui peut embrouiller.
- Ne pas poser de questions à l'utilisateur pour présenter des réglages.
- Une précision utile mais secondaire se place à côté du libellé, pas dans un paragraphe en dessous.

## Mise en page

- Pas de grand espace vide, et pas de page chargée à l'ouverture : l'essentiel d'abord.
- Regrouper par sujet, du point de vue de l'utilisateur. Un champ qui dépend d'un autre est placé dessous, et grisé tant que l'autre est vide.
- Ne pas replier ce qui doit être vu : raccourcis clavier et zone de danger restent dépliés.
- Un élément important se détache du fond de sa carte.
- Pas de décoration sans fonction : gros compteur, icône dans un carré, illustration de remplissage.
- Éviter le rendu « page générée par une IA » : grille de cartes identiques, dégradés, slogans.

## Composants

- Réutiliser ceux de `src/components/ui/` avant d'en créer.
- Deux à quatre choix courts : `Segmented`, tous visibles. Liste déroulante (`Select`) au-delà.
- Couleurs : seulement les variables du thème (`canvas`, `surface`, `subtle`, `line`, `fg`, `muted`, `accent`), jamais une couleur en dur pour un fond ou un texte courant.
- Exception : la page À propos donne une couleur fixe à chaque élément (`src/lib/tones.ts`, et le vert et le rouge de la licence), la même dans tous les thèmes. Ne pas l'étendre à d'autres pages.
- Une liste déroulante a un fond opaque. Avec un fond transparent, sa liste ouverte devient blanc sur blanc en sombre.

## Cas à regarder à chaque fois

- Clair et sombre, français et anglais (les textes n'ont pas la même longueur).
- Fenêtre réduite, jusqu'à 420 × 500, la taille minimale de l'application.
- Page vide, et page avec beaucoup de données.
- La visite guidée : une page modifiée peut décaler une étape ou rendre son texte faux. Essayer aussi « Précédent », et un clic en dehors de la fenêtre.

## Proposer une nouvelle page

Pour une refonte, montrer deux ou trois maquettes vraiment différentes avant de coder, avec le parti pris de chacune en une phrase. Affiner ensuite celle qui est choisie, et supprimer les autres du code.
