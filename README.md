# R-Tracker

[![CI](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml)
[![Dernière version](https://img.shields.io/github/v/release/Rowuni/R-Tracker?label=version)](https://github.com/Rowuni/R-Tracker/releases/latest)
[![Licence CC BY-NC-SA 4.0](https://img.shields.io/badge/licence-CC%20BY--NC--SA%204.0-green.svg)](LICENSE)

**Français** · [English](README.en.md)

Suivez vos candidatures (stage, alternance, CDI) sur votre ordinateur, et laissez votre IA chercher les offres à votre place.

Tout tourne en local : pas de compte, pas de serveur distant, vos données restent dans un fichier SQLite chez vous.

## Installer

### Sans rien installer d'autre

Téléchargez l'archive de votre système dans la page **Releases** du dépôt :

| Système | Fichier |
|---|---|
| Windows | `r-tracker-windows-x64.zip` |
| macOS (Apple Silicon) | `r-tracker-macos-arm64.tar.gz` |
| Linux | `r-tracker-linux-x64.tar.gz` |

Décompressez-la et lancez `r-tracker` : l'application s'ouvre dans votre navigateur. Fermez la fenêtre du programme pour l'arrêter ; le relancer alors qu'il tourne déjà rouvre simplement l'onglet.

Les exécutables ne sont pas signés. Au premier lancement, Windows affiche « Windows a protégé votre ordinateur » : cliquez sur **Informations complémentaires**, puis **Exécuter quand même**. Sur macOS, lancez-le une première fois, puis cliquez sur **Ouvrir quand même** dans **Réglages Système › Confidentialité et sécurité**.

Vos données sont rangées dans votre dossier utilisateur, pas à côté du programme : vous pouvez le déplacer ou le mettre à jour sans rien perdre (voir [Données et réglages](#données-et-réglages)).

**Mettre à jour** : quand une nouvelle version est publiée, un point apparaît sur **À propos**, dans le menu. À partir de la version 2.2.0, le bouton **Installer la version…** de cette page fait tout :
- il télécharge le programme de votre système et vérifie son empreinte (`SHA256SUMS.txt`) ;
- il remplace le programme et redémarre R-Tracker, puis la page se recharge d'elle-même ;
- il garde l'ancienne version à côté (`r-tracker.old.exe`) jusqu'au démarrage suivant.

Vos données restent où elles sont. Depuis une version plus ancienne, ou si le dossier du programme n'est pas modifiable, la page mène au téléchargement : remplacez le programme par le nouveau. L'application vérifie une fois par semaine ; vous pouvez le désactiver.

### Depuis le code source

Il faut [Node.js](https://nodejs.org) 22.13 ou plus récent.

```bash
git clone https://github.com/Rowuni/R-Tracker.git
cd R-Tracker
npm install
npm run app
```

`npm run app` construit l'interface et ouvre l'application dans le navigateur. `npm run demo` démarre avec des candidatures fictives dans une base jetable, et `npm run package` fabrique l'exécutable de votre système dans `release/`.

**Mettre à jour** : arrêtez l'application (`Ctrl+C` dans son terminal), puis, dans le même dossier :

```bash
git pull
npm ci
npm run app
```

Vos données restent dans `data/`, que git ignore. Une base créée avant le renommage du projet, du temps de Stage Tracker (`data/stage.db`), est reprise d'elle-même au premier lancement, et une copie `.bak` est faite avant chaque changement de format. Si vous utilisez l'extension, remplacez aussi son dossier par la nouvelle version (étape 1 ci-dessous), puis cliquez sur **Actualiser** sous l'extension, dans `chrome://extensions`.

### Essayer avant de se lancer

Sur un suivi vide, le tableau de bord propose **Essayer avec des données d'exemple** : une vingtaine de candidatures fictives, dans votre langue. Un bandeau rappelle qu'elles sont là, et un clic les efface pour repartir de zéro, réglages compris.

### Ajouter des offres depuis le navigateur

L'extension **Ajouter à R-Tracker** place l'offre que vous lisez dans **À trier**, en un clic ou avec `Alt+Maj+S`. Entreprise, poste, lieu, lien et description sont préremplis, depuis LinkedIn, Indeed, Welcome to the Jungle, HelloWork, APEC et la plupart des sites d'emploi. Vous les vérifiez avant d'ajouter, et l'extension prévient si l'offre ou l'entreprise est déjà suivie. Après avoir postulé sur le site, le bouton **J'ai postulé** fait passer l'offre suivie dans **Postulée**, sans ouvrir l'application.

Sur demande, l'extension signale aussi les offres déjà suivies dans les listes de LinkedIn, Indeed et Welcome to the Jungle : un badge **Suivie · Postulée** s'affiche à côté de l'annonce. Cela demande l'accès à ces trois sites, que l'extension ne réclame qu'au moment où vous activez l'option (**Activer**, en bas de sa fenêtre) et que vous pouvez retirer à tout moment.

Elle fonctionne avec Chrome, Edge, Brave et Opera. En attendant sa publication dans les boutiques d'extensions :

1. **Paramètres, Extension de navigateur, Télécharger l'extension** (ou `r-tracker-extension.zip` dans la page Releases), puis décompressez l'archive dans un dossier que vous garderez ;
2. ouvrez `chrome://extensions` (ou `edge://extensions`) et activez le **mode développeur** ;
3. cliquez sur **Charger l'extension non empaquetée** et choisissez le dossier.

L'extension ne parle qu'à R-Tracker, sur votre ordinateur. Elle ne lit la page qu'au moment où vous cliquez, ou, si vous avez activé les badges, les liens d'annonces des trois sites cités, qu'elle ne transmet qu'à R-Tracker. Elle peut seulement ajouter des offres et faire passer une offre pas encore envoyée dans **Postulée** : ni lire vos notes, ni rien modifier d'autre, ni supprimer.

## Trouver des offres avec une IA

Décrivez votre recherche une fois dans **Recherche IA** : métier, sujets, lieu, télétravail, dates, rémunération, et l'importance de chaque critère. Ce profil est conservé et sert aux trois façons de chercher.

| | Ce qu'il faut | Comment les offres arrivent |
|---|---|---|
| **Copier un prompt** | N'importe quelle IA qui cherche sur le web (ChatGPT, Claude, Gemini…) | L'IA rend un fichier Excel ou du texte, que vous importez |
| **Chercher depuis l'application** | [Claude Code](https://code.claude.com/docs/en/setup) installé et connecté | Directement dans **Offres à trier** |
| **Connecter son IA (MCP)** | Claude Code, Claude Desktop ou Codex | L'IA lit et met à jour votre suivi pendant la conversation |

Les offres arrivent dans **Offres à trier**, où vous décidez de chacune avec les flèches du clavier (et la notez de 1 à 5). Un objectif d'offres triées par semaine aide à garder le rythme : chaque offre ne compte qu'une fois, même si vous annulez puis refaites un tri.

Avec Claude Code, la **recherche automatique** cherche seule les jours et à l'heure choisis (par exemple chaque lundi à 9 h), puis une notification annonce « 12 nouvelles offres à trier ». L'application doit tourner à ce moment-là ; un créneau manqué est rattrapé au démarrage suivant.

D'autres prompts sont prêts : cibler des entreprises, trier des offres, convertir un ancien tableau, écrire une candidature, relancer, préparer un entretien.

### Connecter une IA en MCP

La page **Recherche IA, Connecter une IA** affiche la configuration à copier, avec les bons chemins pour votre machine. L'IA dispose alors de ces outils :

| Outil | Rôle |
|---|---|
| `get_search_brief` | Lire votre profil et les offres déjà suivies |
| `add_offers` | Ajouter des offres à trier, sans doublon |
| `get_overview` | Faire le point : relances, entretiens, chiffres |
| `find_applications`, `get_application` | Chercher et lire une candidature |
| `update_application` | Changer un statut ou compléter une fiche |
| `log_event` | Noter une relance, un entretien, un appel |

Aucun outil ne supprime de données. ChatGPT et Claude dans le navigateur ne peuvent pas joindre un serveur local : utilisez le prompt à copier.

### Ce qui quitte votre ordinateur

Aucune de vos données, tant que vous n'utilisez pas d'IA. Seule exception, sans rien de votre suivi : l'exécutable demande une fois par semaine à GitHub le numéro de la dernière version (désactivable dans **À propos**).

Avec une IA :

- un **prompt copié** contient votre profil et, si vous laissez la case cochée, les noms des entreprises et postes déjà suivis ;
- une **recherche depuis l'application** envoie la même chose à Anthropic, avec votre compte Claude Code et son quota. L'agent lit des pages web non fiables : il n'a accès ni à vos fichiers, ni à un terminal, ni à vos notes et contacts ;
- une **IA connectée en MCP** peut lire tout votre suivi, notes et contacts compris.

Le détail est dans la [politique de confidentialité](PRIVACY.md).

## Suivre ses candidatures

- **Pipeline** : glissez les cartes d'une colonne à l'autre, et les en-têtes pour réorganiser les colonnes. Par défaut : À trier, Idée, À postuler, Postulée, Entretien, Acceptée, Refusée. Ajoutez-en d'autres (Offre reçue, Abandonnée, Étude de cas…), renommez, colorez ou supprimez-les. Chaque colonne a une signification (envoyée, entretien, refus…), ce qui garde les relances et les statistiques justes.
- **Tableau de bord** : objectifs de la semaine (candidatures envoyées et offres triées), relances à faire, dates limites proches, entretiens à venir, taux de réponse, rythme semaine par semaine et parcours de l'envoi à l'offre. Une **visite guidée** fait le tour de l'application en montrant où cliquer, et fait créer une première candidature.
- **Restées sans réponse** : après quelques semaines sans nouvelles (4 par défaut, réglable), le tableau de bord propose une dernière relance ou de classer la candidature dans **Sans réponse**.
- **Date limite** : la date limite de candidature d'une offre (lue sur la page par l'extension quand le site l'indique) déclenche un rappel une semaine avant, puis une notification deux jours avant.
- **Statistiques** : entonnoir des candidatures jusqu'à l'offre, délai de réponse, et taux de réponse et d'entretien par source, par étiquette et par mode de travail.
- **Plusieurs recherches** : « Stage M2 2026 », puis « CDI 2027 ». Chaque recherche a ses candidatures, ses statistiques et son profil ; changez-en depuis le menu, en haut à gauche. Une recherche terminée s'archive : rien n'est perdu, elle reste consultable.
- **Fiche** : lien, contact, notes, intérêt, et un historique des entretiens, appels et relances. En créant une candidature, l'application signale si l'entreprise et le poste sont déjà suivis.
- **Agenda** : ajoutez un entretien ou un appel à votre calendrier (Google Agenda, Outlook, Apple Calendrier) depuis sa fiche, ou tous les rendez-vous à venir d'un coup depuis le tableau de bord, en fichier `.ics`.
- **Extension de navigateur** : une offre lue sur un site d'emploi arrive dans **À trier** en un clic, **J'ai postulé** la fait avancer, et un badge signale les offres déjà suivies (voir plus haut).
- **Import** : Excel, OpenDocument, CSV, JSON ou texte collé. Les colonnes sont reconnues en français et en anglais, les doublons signalés, et rien n'est ajouté avant votre accord. Des modèles sont proposés sur la page Importer.
- **Export** : depuis le pipeline (en tenant compte des filtres) ou la liste des candidatures, en Excel, CSV ou JSON ; sauvegarde complète (toutes les recherches) à restaurer plus tard.
- **Notifications** : chaque matin, une notification du système résume les entretiens du jour et les actions à faire, une autre prévient une heure avant un entretien, et une dernière annonce les offres trouvées par la recherche automatique, même navigateur fermé. Elles arrivent tant que l'application tourne : avec l'exécutable, cochez **Lancer R-Tracker à l'ouverture de session** dans les paramètres, elle tourne alors sans fenêtre.
- **Apparence** : thème clair ou sombre, cinq palettes de couleurs (Forêt, Océan, Améthyste, Framboise, Ardoise), interface en français ou en anglais. La langue choisie vaut aussi pour les prompts et pour les réponses de l'IA connectée.
- **Clavier** : `Ctrl+K` pour chercher, `N` pour une nouvelle candidature, `Ctrl+S` pour enregistrer ; dans Offres à trier, `←` `↓` `↑` `→` pour décider, `1` à `5` pour noter, `O` pour ouvrir l'annonce, `Z` pour annuler.

## Données et réglages

Depuis le code source, la base est dans `data/r-tracker.db`, exclue de git. L'exécutable la range dans le dossier de l'utilisateur :

| Système | Dossier |
|---|---|
| Windows | `%APPDATA%\R-Tracker` |
| macOS | `~/Library/Application Support/R-Tracker` |
| Linux | `$XDG_DATA_HOME/r-tracker`, sinon `~/.local/share/r-tracker` |

Une copie `.bak` est faite avant chaque changement de format. Les erreurs sont notées dans `r-tracker.log`, dans le même dossier (deux fichiers d'1 Mo au plus) : **À propos, Ouvrir le journal des erreurs**.

**Sauvegardes automatiques** : une copie de toutes les données chaque jour où elles changent, et avant chaque restauration ou suppression, dans le sous-dossier `backups` à côté de la base. Choisissez plutôt un dossier synchronisé (OneDrive, Dropbox, iCloud Drive, Google Drive : l'application propose ceux qu'elle détecte) pour les mettre à l'abri d'une panne. Les 7 plus récentes sont gardées, et chacune se restaure en un clic depuis **Paramètres**.

**Plusieurs ordinateurs** : choisissez le même dossier synchronisé sur chacun. Quand un autre ordinateur y a laissé des données plus récentes, un bandeau propose de les reprendre ; si vous avez aussi modifié vos candidatures de votre côté, l'application le signale et demande confirmation. Une copie de l'état actuel est toujours faite avant. Chaque ordinateur ne supprime que ses propres copies. Il n'y a pas de fusion : travaillez sur un ordinateur à la fois.

| Variable | Rôle | Par défaut |
|---|---|---|
| `PORT` | Port de l'application | `18742` |
| `STAGE_DB` | Chemin de la base | `data/r-tracker.db`, ou le dossier ci-dessus pour l'exécutable |
| `STAGE_DATA_DIR` | Dossier des données de l'exécutable | voir le tableau ci-dessus |
| `STAGE_WEB_DIR` | Dossier de l'interface construite | `dist/` |
| `STAGE_NOTIFICATIONS` | `off` pour couper les notifications du système | activées |
| `STAGE_CLAUDE_BIN` | Chemin de Claude Code s'il n'est pas détecté | cherché dans le `PATH` |

L'application n'a pas d'authentification : elle n'écoute que sur `127.0.0.1`. Ne l'exposez pas sur un réseau.

## Contribuer

Les contributions sont bienvenues : voir [CONTRIBUTING.md](CONTRIBUTING.md) et le [code de conduite](CODE_OF_CONDUCT.md). Pour une faille de sécurité, voir [SECURITY.md](SECURITY.md). Les changements de chaque version sont dans [CHANGELOG.md](CHANGELOG.md).

## Licence

R-Tracker est gratuit, sans publicité ni achat, et son code est ouvert. Il est publié sous licence [CC BY-NC-SA 4.0](LICENSE) :

- vous pouvez l'utiliser, copier, modifier et redistribuer son code, en citant le projet d'origine ;
- aucun usage commercial n'est permis, ni de l'application, ni d'une version modifiée ;
- une version modifiée doit être partagée sous la même licence, pour rester gratuite et non commerciale.

Contact : [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com).
