# Principes d'interface

Ce que R-Tracker cherche à être à l'écran. À lire avant de créer ou de modifier une page.

**Le but : comprendre d'un seul coup d'œil, et tout atteindre facilement.** Une page n'a pas à être impressionnante.

## Textes

- Ne pas expliquer l'évident. Un texte d'aide reste seulement s'il évite une erreur ou répond à une vraie question.
- Une explication dit à quoi sert la chose pour l'utilisateur, pas comment elle marche.
- Des libellés complets et sans ambiguïté : « Objectif de candidatures envoyées » plutôt que « Candidatures envoyées ».
- Une phrase simple plutôt qu'un exemple qui peut embrouiller.
- Ne pas poser de questions à l'utilisateur pour présenter des réglages.
- Un champ a un seul libellé. Une précision utile mais secondaire va dans l'infobulle du libellé (`hint` de `Field`) ; sous le champ, seulement une erreur.
- Un seul mot par notion dans toute l'application, et un mot que l'utilisateur connaît. Une information n'apparaît qu'une fois par page.
- Un bouton nomme l'action exacte. Ni slogan, ni titre accrocheur, ni petit titre au-dessus du titre, ni texte tout en capitales.
- Ne pas relier des informations par un caractère (« poste · ville », « a | b ») : les espacer, ou les mettre sur deux lignes.

## Mise en page

- Pas de grand espace vide, et pas de page chargée à l'ouverture : l'essentiel d'abord.
- Regrouper par sujet, du point de vue de l'utilisateur. Un champ qui dépend d'un autre est placé dessous, et grisé tant que l'autre est vide.
- Ne pas replier ce qui doit être vu : raccourcis clavier et zone de danger restent dépliés.
- Un élément important se détache du fond de sa carte.
- Pas de décoration sans fonction : gros compteur, icône dans un carré, illustration de remplissage, halo, élément qui clignote.
- Le moins de bordures possible, et jamais un cadre dans un cadre. Pas de bord coloré sur un côté.
- Un badge signale une exception, une couleur a un sens. Un statut courant est un point de couleur et son nom.
- Une section sans objet est masquée. Une page vide propose une action si l'utilisateur peut la remplir.
- Un réglage est placé à côté de ce qu'il change. L'essentiel tient sans défiler sur un écran de 14 pouces.
- Rien ne bouge à la sélection : ni la graisse du texte, ni la taille des éléments.
- Éviter le rendu « page générée par une IA » : grille de cartes identiques, dégradés, slogans.

## Composants

- Réutiliser ceux de `src/components/ui/` avant d'en créer.
- Chaque page est dans `Page`, avec la même largeur. Le pipeline prend tout l'écran.
- Un seul bouton plein (`primary`) par page, hors « Nouvelle candidature » du menu.
- Une ligne qui ouvre une fiche est cliquable en entier, avec un chevron visible sans survol. Une longue liste est limitée, avec « Afficher plus ».
- Onglets, filtres et tri d'une liste sont dans l'adresse (`useUrlChoice`, `useUrlText`) : ils survivent à un rechargement.
- Ne pas ouvrir une fenêtre par-dessus une autre.
- Logo officiel pour une marque. Police à chasse fixe seulement pour un code ou un chemin. Pas d'icône à étincelles (`Sparkles`) pour l'IA : `Bot`.
- Graphiques : barres et repères à angles droits, avec chaque valeur isolée visible.
- Deux à quatre choix courts : `Segmented`, tous visibles. Liste déroulante (`Select`) au-delà.
- Couleurs : seulement les variables du thème (`canvas`, `surface`, `subtle`, `line`, `fg`, `muted`, `accent`), jamais une couleur en dur pour un fond ou un texte courant.
- Une liste déroulante a un fond opaque. Avec un fond transparent, sa liste ouverte devient blanc sur blanc en sombre.

## Cas à regarder à chaque fois

- Clair et sombre, français et anglais (les textes n'ont pas la même longueur).
- Fenêtre réduite, jusqu'à 420 × 500, la taille minimale de l'application.
- Page vide, et page avec beaucoup de données.
- La visite guidée : une page modifiée peut décaler une étape ou rendre son texte faux. Essayer aussi « Précédent », et un clic en dehors de la fenêtre.

## Proposer une nouvelle page

Pour une refonte, montrer deux ou trois maquettes vraiment différentes avant de coder, avec le parti pris de chacune en une phrase. Affiner ensuite celle qui est choisie, et supprimer les autres du code.
