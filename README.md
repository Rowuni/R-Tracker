<div align="center">

<img src="public/favicon.svg" width="80" alt="">

# R-Tracker

**Le suivi de candidatures qui reste sur votre ordinateur, avec la recherche d'offres par IA.**

[![CI](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rowuni/R-Tracker/actions/workflows/ci.yml)
[![Dernière version](https://img.shields.io/github/v/release/Rowuni/R-Tracker?label=version)](https://github.com/Rowuni/R-Tracker/releases/latest)
![Systèmes](https://img.shields.io/badge/syst%C3%A8mes-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)
[![Licence CC BY-NC-SA 4.0](https://img.shields.io/badge/licence-CC%20BY--NC--SA%204.0-green.svg)](LICENSE)

[Installer](#installation) · [Fonctionnalités](#fonctionnalités) · [Confidentialité](#données-et-confidentialité) · [Contribuer](#contribuer) · [English](README.en.md)

<img src="docs/tableau-de-bord.png" alt="Tableau de bord : objectifs de la semaine, actions à faire et entretiens à venir">

</div>

R-Tracker suit vos candidatures (stage, alternance, CDI) de l'offre repérée à la réponse, et peut confier la recherche d'offres à l'IA de votre choix.

- **Local** : ni compte, ni serveur distant, ni publicité. Vos données tiennent dans un fichier SQLite chez vous.
- **Une vraie application** : à installer sur Windows, macOS et Linux, avec sa fenêtre et son icône près de l'horloge.
- **Assisté par IA, si vous le souhaitez** : prompts prêts à copier pour ChatGPT, Claude, Gemini et d'autres, ou serveur MCP.
- **Bilingue** : interface en français et en anglais.

| Pipeline | Tri des offres |
|---|---|
| <img src="docs/pipeline.png" alt="Pipeline en colonnes, une carte par candidature"> | <img src="docs/tri.png" alt="Tri d'une offre au clavier : écarter, plus tard, idée ou à postuler"> |

*Les captures montrent des données fictives.*

## Installation

### Application (recommandé)

| Système | Téléchargement | Installation |
|---|---|---|
| Windows 10 et 11 | [R-Tracker-Setup.exe](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-Setup.exe) | Lancez-le : R-Tracker s'installe pour vous seul, sans droits d'administrateur, et s'ouvre. |
| macOS (Apple Silicon) | [R-Tracker-arm64.dmg](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-arm64.dmg) | Ouvrez-le et glissez R-Tracker dans **Applications**. |
| Linux (Debian, Ubuntu) | [R-Tracker-amd64.deb](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-amd64.deb) | `sudo apt install ./R-Tracker-amd64.deb` |
| Linux (autres) | [R-Tracker-x86_64.AppImage](https://github.com/Rowuni/R-Tracker/releases/latest/download/R-Tracker-x86_64.AppImage) | Rendez-le exécutable (`chmod +x`), puis lancez-le. |

R-Tracker s'ouvre dans sa propre fenêtre. Les liens vers les offres s'ouvrent dans votre navigateur habituel.

**Fermer la fenêtre ne l'arrête pas** : R-Tracker reste près de l'horloge (dans la barre des menus sous macOS) pour vos rappels. Cliquez sur son icône pour rouvrir la fenêtre. Pour l'arrêter, choisissez **Quitter** dans le menu de l'icône. Pour que fermer la fenêtre quitte R-Tracker, décochez **Garder R-Tracker ouvert quand sa fenêtre est fermée** dans les **Paramètres**.

Chaque [version publiée](https://github.com/Rowuni/R-Tracker/releases) fournit un fichier `SHA256SUMS.txt` pour vérifier votre téléchargement.

> [!NOTE]
> L'application n'est pas signée.
> - **Windows** affiche « Windows a protégé votre ordinateur » : cliquez sur **Informations complémentaires**, puis **Exécuter quand même**.
> - **macOS** : lancez R-Tracker une première fois, puis cliquez sur **Ouvrir quand même** dans **Réglages Système › Confidentialité et sécurité**.
> - **Ubuntu 24.04 et suivants** : préférez le `.deb`. Le système empêche l'AppImage de démarrer le bac à sable de sa fenêtre.

> [!IMPORTANT]
> **Vous utilisiez l'exécutable `r-tracker` (version 2.2.0 ou antérieure) ?** Fermez-le, installez la nouvelle application, puis supprimez l'ancien fichier. Vos données sont reprises telles quelles. Si vous aviez connecté une IA (MCP), recopiez son bloc de configuration depuis **Recherche IA**.

### Depuis le code source

Il faut [Node.js](https://nodejs.org) 22.22 ou plus récent.

```bash
git clone https://github.com/Rowuni/R-Tracker.git
cd R-Tracker
npm install
npm run app
```

| Commande | Effet |
|---|---|
| `npm run app` | Construit l'interface et ouvre l'application |
| `npm run demo` | Démarre avec des candidatures fictives, dans une base jetable |
| `npm run desktop` | Ouvre l'application de bureau, avec les données du projet (`data/`) |
| `npm run package` | Fabrique l'installateur de votre système dans `release/` |

### Mettre à jour

L'application vérifie une fois par semaine qu'une nouvelle version existe (désactivable). Un point apparaît alors sur **À propos**, dans le menu.

- **Application, sous Windows et avec l'AppImage** : le bouton **Installer la version…** télécharge la nouvelle version, vérifie son empreinte, l'installe et redémarre R-Tracker.
- **Application, sous macOS et avec le `.deb`** : téléchargez la nouvelle version et installez-la par-dessus.
- **Code source** : arrêtez l'application (`Ctrl+C`), puis lancez `git pull`, `npm ci` et `npm run app`.

Vos données restent où elles sont dans les deux cas.

### Désinstaller

Partir doit rester simple : aucun formulaire, aucune question sur vos raisons.

**Depuis l'application** : **Paramètres › Zone de danger › Désinstaller R-Tracker**. R-Tracker se ferme et se retire, ainsi que son lancement à l'ouverture de session.

- Par défaut, **vos données sont gardées** : elles sont reprises si vous réinstallez R-Tracker.
- Pour les supprimer aussi, activez **Supprimer aussi mes données** et tapez `SUPPRIMER`. Sont effacés : la base, les sauvegardes automatiques du dossier des données, le journal des erreurs et les réglages de la fenêtre.
- Si vous aviez choisi un autre dossier pour les sauvegardes (OneDrive, Dropbox…), ses copies ne sont supprimées que si vous le demandez, et seulement celles de cet ordinateur : les copies des autres ordinateurs et vos autres fichiers restent.

**Sans passer par l'application** :

| Système | Retirer l'application | À retirer à la main |
|---|---|---|
| Windows | **Paramètres › Applications › R-Tracker › Désinstaller**. Une question propose de supprimer aussi vos données (`Non` par défaut). | Rien : le lancement à l'ouverture de session est retiré. |
| macOS | Glissez R-Tracker de **Applications** vers la corbeille. | `~/Library/LaunchAgents/io.github.r-tracker.plist`, si vous aviez activé le lancement à l'ouverture de session. |
| Linux, `.deb` | `sudo apt remove r-tracker` | `~/.config/autostart/r-tracker.desktop`, si vous aviez activé le lancement à l'ouverture de session. |
| Linux, AppImage | Supprimez le fichier `.AppImage`. | Le même fichier `r-tracker.desktop`. |

Dans tous les cas, **les données ne sont jamais supprimées en silence** : pour les effacer sans passer par l'application, supprimez le dossier indiqué dans [Où sont les données](#où-sont-les-données).

### Essayer avant de se lancer

La **visite guidée** affiche une vingtaine de candidatures fictives quand le suivi est vide, et les retire quand on la quitte : ce que vous avez saisi ou réglé reste.

## Fonctionnalités

| | |
|---|---|
| **Pipeline** | Colonnes à glisser, renommer, colorer, ajouter ou supprimer. Par défaut : À trier, Idée, À postuler, Postulée, Entretien, Acceptée, Refusée, Abandonnée. Chaque colonne a une signification (envoyée, entretien, refus…), qui garde relances et statistiques justes. |
| **Tableau de bord** | Objectifs de la semaine, relances à faire, dates limites, entretiens à venir, taux de réponse et rythme semaine par semaine. |
| **Relances** | Après quelques semaines sans nouvelles (4 par défaut), proposition d'une dernière relance ou du classement en **Sans réponse**. |
| **Statistiques** | Entonnoir jusqu'à l'offre, délai de réponse, taux de réponse et d'entretien par source, étiquette et mode de travail. |
| **On m'appelle** | `Ctrl+Alt+R`, même fenêtre fermée : trois lettres suffisent pour retrouver la candidature et noter l'appel. |
| **Carnet d'entretien** | Questions posées, ressenti, salaire annoncé et date de réponse promise, avec son rappel. Les questions déjà posées servent à préparer l'entretien suivant. |
| **Contacts** | Qui vous connaissez dans chaque entreprise, et quand reprendre des nouvelles. |
| **Réponses prêtes** | Disponibilité, présentation, liens : à copier en un clic, ici ou depuis l'extension. |
| **Offres à vérifier** | Au tri, signale ce qui mérite un coup d'œil avant de postuler : frais demandés, contact par messagerie privée, entreprise qui n'a jamais répondu. |
| **Pause** | Rappels et objectifs suspendus quelques jours, sans retard au retour. |
| **Bilan à partager** | Une image de votre recherche en chiffres, sans nom d'entreprise, de poste ni date. |
| **Plusieurs recherches** | « Stage M2 », puis « CDI » : candidatures, statistiques et profil séparés. Une recherche terminée s'archive. |
| **Fiche** | Lien, contact, notes, intérêt, date limite et historique des échanges. Les doublons (même entreprise, poste et lieu) sont signalés. |
| **Idées** | Les entreprises et pistes à creuser, avant d'en faire des candidatures. |
| **Agenda** | Entretiens et appels vers Google Agenda, Outlook ou Apple Calendrier, ou en fichier `.ics`. |
| **Import et export** | Import Excel, OpenDocument, CSV, JSON ou texte collé, validé par vous avant ajout. Export Excel, CSV ou JSON, et sauvegarde complète. |
| **Notifications** | Résumé du matin, rappel une heure avant un entretien, dates limites, offres trouvées. |
| **Apparence** | Thème clair ou sombre, dix palettes, format des dates au choix. |
| **Clavier** | `Ctrl+K` chercher, `N` nouvelle candidature, `Ctrl+Alt+R` on m'appelle, `Ctrl+S` enregistrer. |

Les notifications arrivent tant que l'application tourne, même fenêtre fermée. Cochez **Lancer R-Tracker à l'ouverture de session** dans les paramètres : il démarre alors sans fenêtre, avec son icône près de l'horloge. Une visite guidée présente l'application au premier usage.

## Trouver des offres avec une IA

Décrivez votre recherche une fois dans **Recherche IA** (métier, types de contrat, secteur, votre ville et le trajet accepté, télétravail, dates, rémunération, importance de chaque critère). Ce profil sert aux deux façons de chercher.

<div align="center">
<img src="docs/profil.png" width="720" alt="Profil de recherche, avec l'importance de chaque critère">
</div>

| Méthode | Ce qu'il faut | Comment les offres arrivent |
|---|---|---|
| **Copier un prompt** | Une IA qui cherche sur le web (ChatGPT, Claude, Gemini, Mistral, Perplexity, Copilot…) | L'IA rend un fichier Excel ou du texte, que vous importez |
| **Connecter son IA (MCP)** | Claude Code, Claude Desktop ou Codex | L'IA lit et met à jour votre suivi pendant la conversation |

Dans **Offres à trier**, vous décidez de chaque offre avec les flèches du clavier, la notez de 1 à 5 (`1` à `5`), l'ouvrez avec `O` et annulez avec `Z`. Un objectif hebdomadaire aide à garder le rythme.

D'autres demandes sont déjà rédigées dans **Prompts prêts à l'emploi** : cibler des entreprises, trier des offres, convertir un ancien tableau, écrire une candidature, relancer, préparer un entretien.

<details>
<summary><strong>Connecter une IA en MCP : les outils exposés</strong></summary>

La page **Recherche IA**, **Connecter une IA**, affiche la configuration à copier, avec les chemins de votre machine.

| Outil | Rôle |
|---|---|
| `get_search_brief` | Lire votre profil et vos critères |
| `add_offers` | Ajouter des offres à trier, sans doublon |
| `get_overview` | Faire le point : relances, entretiens, chiffres |
| `find_applications`, `get_application` | Chercher et lire une candidature |
| `update_application` | Changer un statut ou compléter une fiche (à autoriser) |
| `log_event` | Noter une relance, un entretien, un appel (à autoriser) |

Aucun outil ne supprime de données. Modifier l'existant est refusé tant que vous n'avez pas coché **Autoriser l'IA connectée à modifier le suivi** (même page). ChatGPT et Claude dans le navigateur ne peuvent pas joindre un serveur local : utilisez le prompt à copier.

</details>

## Extension de navigateur

**Ajouter à R-Tracker** place l'offre que vous lisez dans **À trier**, en un clic ou avec `Alt+Maj+S`.

- Champs préremplis depuis LinkedIn, Indeed, Welcome to the Jungle, HelloWork, APEC et la plupart des sites d'emploi, à vérifier avant l'ajout.
- Alerte si l'offre ou l'entreprise est déjà suivie.
- Bouton **J'ai postulé** pour faire passer l'offre dans **Postulée** sans ouvrir l'application.
- En option, un badge **Suivie** à côté des annonces déjà suivies sur LinkedIn, Indeed et Welcome to the Jungle. L'accès à ces sites n'est demandé qu'à l'activation, et reste révocable.

Elle fonctionne avec Chrome, Edge, Brave et Opera. En attendant sa publication dans les boutiques d'extensions :

1. Téléchargez [r-tracker-extension.zip](https://github.com/Rowuni/R-Tracker/releases/latest/download/r-tracker-extension.zip) (ou **Paramètres**, **Extension de navigateur**), et décompressez-le dans un dossier que vous garderez.
2. Ouvrez `chrome://extensions` (ou `edge://extensions`) et activez le **mode développeur**.
3. Cliquez sur **Charger l'extension non empaquetée** et choisissez ce dossier.
4. Au premier clic sur l'extension, collez le **code d'appairage** affiché dans R-Tracker, **Paramètres**, **Extension de navigateur**.

Après une mise à jour, remplacez le contenu du dossier puis cliquez sur **Actualiser** sous l'extension.

L'extension ne parle qu'à R-Tracker, sur votre ordinateur. Elle peut ajouter une offre et faire passer une offre pas encore envoyée dans **Postulée** : elle lit vos réponses prêtes pour les copier, mais pas vos notes ni vos contacts, ne modifie rien d'autre et ne supprime rien.

## Données et confidentialité

### Ce qui quitte votre ordinateur

Aucune de vos données tant que vous n'utilisez pas d'IA ni de dossier synchronisé. La vérification hebdomadaire des mises à jour interroge GitHub sans rien envoyer de votre suivi.

| Si vous… | Sont transmis |
|---|---|
| copiez un prompt | votre profil et, si la case reste cochée, les entreprises, postes et lieux suivis |
| connectez une IA en MCP | tout ce qu'elle lit dans votre suivi, notes et contacts compris |
| choisissez un dossier synchronisé | une copie de toutes vos données, au service de synchronisation |

Le détail est dans la [politique de confidentialité](PRIVACY.md).

> [!IMPORTANT]
> L'application n'écoute que sur `127.0.0.1` : ne l'exposez pas sur un réseau. Seuls sa fenêtre et l'extension appairée peuvent lui parler : un navigateur n'obtient pas l'interface de l'application installée. Depuis le code source, ouvrez le lien à usage unique affiché dans le terminal (`npm run app` le fait pour vous). `npm run serve -- --disconnect` déconnecte les navigateurs déjà reliés.
>
> Vos données ne sont pas chiffrées : activez le chiffrement du disque (BitLocker, FileVault ou LUKS), surtout sur un ordinateur portable.

### Où sont les données

| Installation | Dossier |
|---|---|
| Code source | `data/`, dans le dépôt (ignoré par git) |
| Application, Windows | `%APPDATA%\R-Tracker` |
| Application, macOS | `~/Library/Application Support/R-Tracker` |
| Application, Linux | `$XDG_DATA_HOME/r-tracker`, sinon `~/.local/share/r-tracker` |

- Une copie `.bak` est faite avant chaque changement de format, puis effacée au bout de 30 jours.
- Avec l'application, le sous-dossier `electron/` garde les réglages de la fenêtre : taille, langue, thème.
- Les erreurs sont notées dans `r-tracker.log` : **À propos**, **Ouvrir le journal des erreurs**.
- **Sauvegardes automatiques** : une copie chaque jour où les données changent, et avant chaque restauration ou suppression. Les 7 plus récentes sont gardées et se restaurent depuis les **Paramètres**.
- **Plusieurs ordinateurs** : choisissez le même dossier synchronisé (OneDrive, Dropbox, iCloud Drive, Google Drive) sur chacun. L'application propose de reprendre des données plus récentes. Il n'y a pas de fusion : travaillez sur un ordinateur à la fois.
- Une base de l'ancien Stage Tracker (`data/stage.db`) est reprise au premier lancement.

<details>
<summary><strong>Variables d'environnement</strong></summary>

| Variable | Rôle | Par défaut |
|---|---|---|
| `PORT` | Port de l'application | `18742` |
| `STAGE_DB` | Chemin de la base | `data/r-tracker.db`, ou le dossier ci-dessus pour l'application |
| `STAGE_DATA_DIR` | Dossier des données de l'application | voir le tableau ci-dessus |
| `STAGE_WEB_DIR` | Dossier de l'interface construite | `dist/` |
| `STAGE_NOTIFICATIONS` | `off` pour couper les notifications du système | activées |

</details>

## Contribuer

Les contributions sont bienvenues : corrections, fonctionnalités, traductions, documentation.

- [Guide de contribution](CONTRIBUTING.md) : mise en route, vérifications, architecture.
- [Code de conduite](CODE_OF_CONDUCT.md).
- [Signaler un bug ou proposer une idée](https://github.com/Rowuni/R-Tracker/issues/new/choose).
- [Journal des versions](CHANGELOG.md).

**Technique** : TypeScript, React, Tailwind CSS, Express, SQLite (`node:sqlite`), Vite, Vitest et Playwright.

## Sécurité

Ne signalez jamais une faille dans une issue publique : suivez la [politique de sécurité](SECURITY.md).

## Licence

R-Tracker est gratuit, sans publicité ni achat, et son code est ouvert, sous licence [CC BY-NC-SA 4.0](LICENSE) :

- vous pouvez l'utiliser, le copier, le modifier et le redistribuer, en citant le projet d'origine ;
- aucun usage commercial n'est permis, ni de l'application, ni d'une version modifiée ;
- une version modifiée doit être partagée sous la même licence.

Contact : [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com).
