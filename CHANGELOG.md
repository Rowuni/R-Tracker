# Changelog

Les changements notables de chaque version. Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros de version suivent [Semantic Versioning](https://semver.org/lang/fr/).

*English: notable changes for each release. The application and its documentation are French-first; the interface is also available in English.*

## [Non publié]

### Ajouté
- **Page Jeu, expérimentale**, dans sa propre catégorie du menu, **Jouer**. Votre recherche devient R-Tracker City, une ville en cubes où vous jouez un renard :
  - chaque entreprise suivie a son bâtiment, surmonté d'une pancarte qui montre l'étape. Celles qui n'ont jamais répondu prennent la poussière. Les entreprises sans candidature en cours sont sur une seconde île, au bout d'un pont ;
  - de grandes avenues et des rues qui serpentent entre elles, chacune au nom d'une ville ou d'un arrondissement de vos candidatures. Les entreprises du même endroit y sont voisines ;
  - quand le secteur d'une entreprise est clair, son bâtiment, son intérieur et son hôte lui ressemblent : 14 secteurs, de la finance aux télécoms, et trois architectures pour chacun ;
  - plus de 700 entreprises et administrations sont reconnues à leur nom : leur bâtiment est celui de leur secteur, même sans étiquette ;
  - le dossier d'une candidature montre le chemin parcouru, l'essentiel en un coup d'œil, l'historique et un bloc-notes à remplir sur place ;
  - au centre d'emploi, une borne cherche à la main, à partir du métier, de la ville, des types de contrat et des préférences de télétravail de votre profil, avec les filtres de chaque site, et un automate ouvre la **Recherche IA**, avec votre profil et vos prompts ;
  - les pages de R-Tracker s'affichent sur les tableaux et les écrans de la ville, sans arrêter le jeu. La vue suit le renard, ou passe en isométrique avec **V** ;
  - dans l'application de bureau, un navigateur intégré permet de chercher une offre, de l'ajouter au suivi et de postuler sans sortir du jeu ;
  - niveau, XP et 16 succès calculés d'après vos candidatures ([#18](https://github.com/Rowuni/R-Tracker/issues/18)). Un refus rapporte autant qu'une autre réponse. Rien n'en apparaît hors du jeu ;
  - une musique pour chaque moment de la vraie journée, matin, après-midi, soirée et nuit, et une pour la mairie ;
  - une casquette à hélice, à acheter au marché, pour voler autour de l'île en sautant deux fois ;
  - des abribus qui mènent en bus à six endroits de la ville ;
  - l'île des dossiers classés ouvre à la première candidature refusée ou abandonnée ;
  - au clavier ou à la manette : les touches affichées sont celles de l'appareil que l'on utilise (Xbox, PlayStation ou Nintendo) ;
  - une visite guidée au premier lancement, à faire en jouant ;
  - un café pour s'entraîner aux entretiens : 50 questions, par séries de dix, contre de l'XP de jeu ;
  - quatre saisons, qui suivent la vraie date : neige, sapins illuminés et lacs gelés où l'on glisse en hiver, cerisiers en fleurs au printemps, lucioles les nuits d'été, feuilles rouges et tas de feuilles en automne. Les espaces verts changent avec elles. Le menu Pause permet de garder toujours la même saison, ou d'arrêter ce qui tombe du ciel ;
  - une maison à soi, sur une presqu'île au bord de la mer, avec son jardin, son garage et son ponton ;
  - des offres à trier cachées en ville, sur des panneaux d'affichage, dans les jardins, dans des bouteilles sur la plage, et dans une étoile filante la nuit. Elles se lisent et se trient sur place, et changent au fil de la partie. Le flair cherche au choix des offres, des raisins ou des canetons : **G** change, et la tenir ouvre une roue ;
  - une page de statistiques à la mairie : votre recherche en chiffres, et la vie du renard en ville (distance, entreprises visitées, raisins…) ;
  - des voitures, avec un turbo, et des vélos que l'on peut conduire. Le garage en garde un d'une partie à l'autre ;
  - sept sortes d'espaces verts, du petit lac au verger, là où aucune entreprise n'est encore installée, et de grands lacs au milieu des pâtés de maisons ;
  - des grappes de raisin à ramasser, puis à échanger au marché contre des écharpes, des pelages, des bottes de course ou des fusées ;
  - une image qui s'adapte à l'ordinateur : si le jeu ralentit, il s'allège un moment, puis retrouve toute sa netteté. La qualité de l'image et la vitesse de la caméra se règlent dans le menu Pause ;
  - touches du clavier modifiables, et bouton **Signaler un bug** dans le menu Pause, avec ou sans compte GitHub.

### Modifié
- **Page À propos refaite** ([#86](https://github.com/Rowuni/R-Tracker/issues/86)), et plus complète : l'histoire de R-Tracker et ses grandes étapes, les dernières nouveautés avec un lien vers chacune, l'aide, et ce que permet la licence.
- **Mises à jour dans les Paramètres** ([#86](https://github.com/Rowuni/R-Tracker/issues/86)) : le bloc quitte la page À propos, et le point qui annonce une nouvelle version est maintenant à côté de **Paramètres** dans le menu.

### Corrigé
- Statistiques : une candidature ajoutée directement dans une étape, par exemple « Entretien », ne comptait pas comme l'ayant atteinte si elle était ensuite abandonnée ou refusée.

## [3.2.0] - 2026-12-29

### Ajouté
- **Relevé pour France Travail** ([#64](https://github.com/Rowuni/R-Tracker/issues/64)) : **Importer / Exporter** crée un PDF des démarches faites sur la période choisie (candidatures, relances, échanges, entretiens). Vos notes et vos contacts n'y figurent pas. Il récapitule vos démarches, mais ne remplace pas les justificatifs à joindre.
- **Tableau de bord : carte « À envoyer »** ([#43](https://github.com/Rowuni/R-Tracker/issues/43)). Elle montre les candidatures à envoyer, la plus urgente d'abord, et propose de reprendre une idée laissée de côté depuis trois semaines : la passer à postuler, la revoir dans un mois ou l'abandonner.
- **Versions expérimentales** : dans **Paramètres**, un code donné par Rowuni installe une version d'essai. Vos données sont copiées avant, et un bouton ramène à la version normale. Avec l'application installée sous Windows, ou l'AppImage sous Linux.

### Modifié
- **Importer et exporter au même endroit** : la page **Importer / Exporter** a un onglet pour chacun, et remplace la ligne « Exporter les candidatures » des Paramètres. Depuis le pipeline et la liste, **Exporter** ne prend toujours que les candidatures affichées ou sélectionnées.
- **La page Idées disparaît** ([#43](https://github.com/Rowuni/R-Tracker/issues/43)) : elle répétait le pipeline. La colonne **Idée** et vos idées ne changent pas. Pour en noter une : touche `N`, ou **+** en haut de la colonne.
- **Page Paramètres refaite** ([#27](https://github.com/Rowuni/R-Tracker/issues/27)) : tous les réglages sur une seule page, avec moins de texte. Les objectifs et les délais se règlent dans un tableau de bord miniature et s'enregistrent aussitôt, les thèmes se choisissent sur un aperçu, et un calendrier montre les jours sauvegardés.
- **Dix couleurs de plus** dans **Paramètres › Apparence** : Nuit, Sauge, Olive, Ciel, Lavande, Fuchsia, Rose, Bordeaux, Soleil et Cacao.
- **Politique de confidentialité de l'extension** : la liste de ce qu'elle lit sur une page d'offre est complète, et l'usage de ces données est précisé. L'extension elle-même ne lit rien de plus.

### Corrigé
- Paramètres : la catégorie mise en avant dans le menu n'était pas toujours la bonne ; ce menu disparaît ([#27](https://github.com/Rowuni/R-Tracker/issues/27)).
- Visite guidée : le fond assombri changeait légèrement de teinte à la dernière étape.

## [3.1.0] - 2026-12-23

### Sécurité
Application d'un audit de sécurité ([#45](https://github.com/Rowuni/R-Tracker/issues/45)). **À faire après la mise à jour** : remettre à jour l'extension de navigateur puis y coller le code d'appairage, et, si une IA connectée en MCP doit modifier le suivi, l'autoriser.

- **L'API locale demande un jeton.** Un autre programme ou un autre compte de l'ordinateur ne peut plus lire ni effacer vos données. Rien à faire avec l'application de bureau. Depuis le code source, l'interface s'ouvre par le lien à usage unique affiché au démarrage.
- **L'extension s'appaire** avec un code affiché dans **Paramètres › Extension de navigateur**. Une extension non mise à jour annonce que R-Tracker n'est pas lancé. **Ouvrir R-Tracker** affiche désormais la fenêtre de l'application.
- **IA connectée en MCP en lecture seule par défaut** : elle lit le suivi et ajoute des offres ; changer un statut ou compléter l'historique demande de cocher **Autoriser l'IA connectée à modifier le suivi**. Les textes lus sont signalés comme des données, pas des consignes.
- **Dossier de sauvegarde sur le réseau** : il demande une confirmation.
- Données, sauvegardes et journal lisibles par leur seul propriétaire (macOS, Linux). Les copies faites avant un changement de format sont effacées après 30 jours. Le journal masque les adresses e-mail et le nom d'utilisateur.
- Application empaquetée : code dans une archive vérifiée (Windows et macOS), option `--inspect` fermée.
- Import : une feuille de plus de 20 000 lignes est refusée, et la lecture d'un classeur ne fige plus la fenêtre.
- L'adresse e-mail d'un contact saisie dans une fiche doit être valide.
- En-têtes HTTP durcis, origine exacte exigée, actions répétées en boucle freinées.
- Publication : actions GitHub épinglées, attestation de provenance des fichiers publiés, outils d'envoi aux boutiques verrouillés.

### Ajouté
- **Profil de recherche : plusieurs types de contrat** ([#32](https://github.com/Rowuni/R-Tracker/issues/32)), par exemple CDI et CDD. Sans choix, tous les types sont acceptés. L'IA indique alors le type de contrat de chaque offre dans ses notes.
- **Recherche IA : Gemini, Mistral, Perplexity et Copilot** ([#34](https://github.com/Rowuni/R-Tracker/issues/34)) rejoignent ChatGPT et Claude. Un bouton copie le prompt et ouvre l'IA choisie.
- **Badges « Nouveau » après une mise à jour**, sur **Recherche IA** et ses onglets qui ont changé. Chacun disparaît une fois l'onglet ouvert. Une nouvelle installation n'en affiche pas.

### Modifié
- **Chercher des offres : page refaite** ([#35](https://github.com/Rowuni/R-Tracker/issues/35)). Vous choisissez votre IA, et seules ses étapes s'affichent. L'IA choisie est retenue. Le format de la réponse se règle dans **Lire ou régler le prompt**.
- **Recherche IA : menu et prompts prêts à l'emploi mieux mis en avant.** Les quatre pages ont la même place dans le menu. Les prompts pour une candidature (écrire, préparer un entretien, relancer) viennent en premier.
- **Profil de recherche : votre ville au lieu d'une liste de lieux** ([#40](https://github.com/Rowuni/R-Tracker/issues/40)), avec les moyens de transport et le temps de trajet maximum. L'IA cherche aussi dans les communes accessibles et estime le trajet. Les profils existants et les anciennes sauvegardes sont convertis : le premier lieu devient votre ville, les autres passent dans **Autre chose que l'IA devrait savoir**. Vérifiez que la ville est bien la vôtre.
- **Recherche IA moins stricte** ([#37](https://github.com/Rowuni/R-Tracker/issues/37)) : une offre qui ne remplit qu'une partie des critères est proposée avec une note plus basse au lieu d'être écartée. Sont laissées de côté celles d'un tout autre métier ou contrat, celles qui contredisent clairement un critère obligatoire, et celles qui contiennent un élément à écarter.
- **Profil de recherche : le métier est séparé des critères** ([#37](https://github.com/Rowuni/R-Tracker/issues/37)). Il est requis et sert de point de départ : le secteur ne peut plus prendre sa place. **Sujets et compétences** disparaît : son contenu passe dans **Autre chose que l'IA devrait savoir**, ou dans le métier s'il était vide.
- **Importance des critères : un niveau de plus**, **Souhaité**, entre **Un plus** et **Important**. **Indispensable** devient **Obligatoire**, et aucun critère ne l'est par défaut. Vos réglages gardent leur sens.
- **Prompts de recherche** : la durée ne s'oppose plus à un CDI, plusieurs secteurs se lisent « au moins un parmi », une date de début vague va dans les notes, l'IA doit dire si elle n'a pas accès au web et ne doit ni postuler ni créer de compte. Un métier saisi aussi comme secteur n'est cherché que comme secteur. Les offres déjà suivies jointes au prompt se limitent aux 90 derniers jours et aux contrats recherchés, groupées par entreprise.
- **Visite guidée** : trois étapes de plus, sur le suivi d'une candidature ([#44](https://github.com/Rowuni/R-Tracker/issues/44)) et sur les barres d'importance du profil ([#33](https://github.com/Rowuni/R-Tracker/issues/33)). En la quittant, elle demande s'il faut garder ou supprimer les candidatures créées pendant la visite ([#36](https://github.com/Rowuni/R-Tracker/issues/36)).
- **Visite guidée** : sur un suivi vide, des candidatures d'exemple sont affichées à partir du tableau de bord puis retirées à la fin, sans toucher à vos colonnes, profil et réglages. Le bouton **Essayer avec des données d'exemple** de l'accueil disparaît ; des exemples chargés avec une version précédente s'effacent toujours par leur bandeau.
- **Visite guidée** : quand une étape demande un clic ou une saisie, le reste de la page ne répond plus, et la candidature reste dans **À trier** jusqu'à son tri. La visite s'efface le temps qu'une fenêtre ou un menu est ouvert. Le changement de recherche est bloqué pendant toute la visite.
- Fiche d'une candidature : les onglets **Détails** et **Suivi** sont plus grands, sur toute la largeur ([#44](https://github.com/Rowuni/R-Tracker/issues/44)).

### Supprimé
- **Recherche lancée depuis l'application avec Claude Code**, et la recherche automatique programmée qui en dépendait, avec la variable `STAGE_CLAUDE_BIN`. Utilisez le prompt avec l'IA de votre choix. Claude Code peut toujours se connecter en MCP.

### Corrigé
- **Écran blanc en relançant R-Tracker** ([#55](https://github.com/Rowuni/R-Tracker/issues/55)) : avec **Garder R-Tracker ouvert quand sa fenêtre est fermée** décoché, fermer la fenêtre laissait R-Tracker tourner sans pouvoir répondre. Même blocage en choisissant **Quitter** avec une fiche non enregistrée ouverte : R-Tracker demande maintenant s'il faut abandonner les modifications.
- L'application de bureau n'est plus accessible depuis un navigateur : à l'adresse `localhost`, seule sa fenêtre obtient l'interface ([#42](https://github.com/Rowuni/R-Tracker/issues/42)). Depuis le code source, rien ne change.
- Extension de navigateur : **Ouvrir R-Tracker** ouvre la fenêtre de l'application au lieu d'un onglet, et n'ouvre plus d'onglet si R-Tracker ne répond pas ([#41](https://github.com/Rowuni/R-Tracker/issues/41)).
- Visite guidée, dans l'application de bureau : les boutons de la fenêtre ne ressortent plus en surbrillance ([#28](https://github.com/Rowuni/R-Tracker/issues/28)), la bulle de la recherche (**Ctrl K**) s'affiche sous elle et non dans un coin ([#31](https://github.com/Rowuni/R-Tracker/issues/31)), elle ne passe plus par le centre après le tri d'une offre ([#29](https://github.com/Rowuni/R-Tracker/issues/29)), et les réglages d'apparence ne parlent plus de navigateur ([#30](https://github.com/Rowuni/R-Tracker/issues/30)).
- Visite guidée : en revenant sur une étape sans rien à montrer, la bulle ne reste plus collée à l'emplacement précédent.
- Le même poste d'une même entreprise dans une autre ville n'est plus pris pour un doublon ([#38](https://github.com/Rowuni/R-Tracker/issues/38)) : il s'importe, s'ajoute depuis le navigateur et par la recherche IA, et compte comme une offre à part dans l'objectif de tri. Les lieux sont comparés par leur ville : « Paris », « 75008 Paris », « Paris 8e Arrondissement » et « Paris, Île-de-France » désignent le même lieu, « Lyon » et « Sainte-Foy-lès-Lyon » non. Avec le même lien d'annonce, le même poste reste un doublon quel que soit le lieu, y compris à l'import Excel. Les lieux des offres suivies sont désormais joints aux prompts, avec les entreprises et les postes. Extension de navigateur : la mettre à jour pour que son avertissement tienne compte du lieu.

## [3.0.0] - 2026-12-20

### Ajouté
- **Désinstaller R-Tracker simplement, en gardant ou en supprimant ses données** : **Paramètres › Zone de danger › Désinstaller R-Tracker** ferme l'application et la retire (programme de désinstallation sous Windows, corbeille sous macOS et pour l'AppImage, commande `sudo apt remove r-tracker` à copier pour le `.deb`), et retire son lancement à l'ouverture de session. Les données sont gardées par défaut ; pour les supprimer aussi (base, sauvegardes du dossier des données, journal, réglages de la fenêtre), il faut le demander et taper `SUPPRIMER`. Les copies d'un dossier de sauvegarde choisi (OneDrive…) ne partent que sur demande, et seulement celles de cet ordinateur.
- Sous Windows, **Paramètres › Applications › R-Tracker › Désinstaller** demande aussi si les données doivent partir (non par défaut), et n'oublie plus le lancement à l'ouverture de session. Section **Désinstaller** du README pour chaque système.

### Modifié
- **R-Tracker devient une vraie application de bureau** ([#10](https://github.com/Rowuni/R-Tracker/issues/10)) : un installateur pour Windows (`R-Tracker-Setup.exe`), macOS (`R-Tracker-arm64.dmg`) et Linux (`.deb` ou AppImage) remplace l'exécutable à décompresser.
  - L'interface s'ouvre dans sa propre fenêtre, et non plus dans un onglet du navigateur. Les liens vers les offres s'ouvrent dans le navigateur habituel. La taille et la position de la fenêtre sont retenues.
  - La fenêtre a sa propre barre de titre, aux couleurs du thème et de la palette choisis. Elle porte la recherche (**Ctrl K**) et, en fenêtre étroite, le menu et **Nouvelle candidature**. Les boutons réduire, agrandir et fermer restent ceux du système, avec les dispositions d'ancrage de Windows 11. L'icône reste nette dans la barre des tâches, à toutes les échelles d'affichage.
  - Plus de fenêtre de terminal ([#9](https://github.com/Rowuni/R-Tracker/issues/9)). Fermer la fenêtre garde R-Tracker près de l'horloge pour les rappels et les recherches programmées. Son icône rouvre la fenêtre, et son menu propose **Quitter**. Pour que fermer la fenêtre quitte R-Tracker, décochez **Paramètres › Garder R-Tracker ouvert quand sa fenêtre est fermée**. Relancer R-Tracker rouvre la fenêtre de celui qui tourne.
  - Sous Windows, les notifications portent le nom et l'icône de R-Tracker, et non plus ceux de Windows PowerShell. R-Tracker apparaît dans le menu Démarrer, et se désinstalle depuis les paramètres de Windows, sans toucher aux données.
  - Mise à jour en un clic sous Windows et avec l'AppImage. Sous macOS et avec le `.deb`, la nouvelle version s'installe par-dessus l'ancienne.
  - **Depuis l'exécutable 2.2.0 ou antérieur** : fermez-le, installez la nouvelle application, puis supprimez l'ancien fichier. Les données sont reprises telles quelles, et le lancement à l'ouverture de session suit le nouveau programme. Le bouton **Installer la version…** de l'ancien exécutable ne sait pas installer cette version : téléchargez-la depuis la page Releases. Si une IA est connectée (MCP), recopiez son bloc de configuration depuis **Recherche IA** : la commande a changé. Les préférences d'affichage (langue, thème, palette, format des dates) sont à refaire une fois dans la nouvelle fenêtre.

### Corrigé
- Au chargement, les palettes Lagon, Indigo, Corail, Ambre et Graphite s'appliquent tout de suite, sans passer un instant par Ardoise.
- **Tout supprimer** (Paramètres › Zone de danger) : après « Annuler », la fenêtre se rouvrait avec `SUPPRIMER` déjà tapé et le bouton « Supprimer définitivement » actif. La confirmation est désormais effacée à chaque fermeture de la fenêtre.

## [2.2.0] - 2026-12-13

### Ajouté
- Mise à jour en un clic : avec l'exécutable, **À propos › Installer la version…** télécharge la nouvelle version, vérifie son empreinte publiée (`SHA256SUMS.txt`), s'assure qu'elle démarre sur cet ordinateur, remplace le programme et relance R-Tracker ; la page se recharge d'elle-même. En cas de problème (pas de réseau, dossier non modifiable, fichier qui ne correspond pas), rien n'est changé et le lien de téléchargement reste proposé. Sous Windows, la nouvelle version rouvre sa fenêtre ; sous macOS et Linux, elle tourne sans fenêtre, et **Paramètres › Arrêter R-Tracker** l'arrête. Les versions 2.1.0 et antérieures n'ont pas ce bouton : la mise à jour vers celle-ci se fait encore à la main.
- `r-tracker --version` affiche le numéro de version sans lancer l'application.

### Corrigé
- Publication des versions : une release créée à la main sur GitHub reçoit ses fichiers au lieu de faire échouer le workflow, et elle est marquée comme dernière version (sauf préversion, `vX.Y.Z-beta.1`), pour que la page À propos la propose.
- Un test des sauvegardes automatiques ne dépend plus de l'horloge du système, qui le faisait échouer de temps en temps sur macOS.

## [2.1.0] - 2026-12-13

### Modifié
- L'application écoute désormais sur le port **18742** au lieu de 3001, trop souvent pris par d'autres outils de développement. Les favoris vers `http://localhost:3001` sont à mettre à jour. L'extension vise la nouvelle adresse par défaut ; une adresse saisie à la main dans l'extension reste à corriger. Arrêtez l'ancienne version avant de lancer la nouvelle. Le navigateur range les préférences d'affichage (langue, thème, palette) par adresse : elles sont à refaire une fois.
- Les dates se saisissent dans le format choisi dans **Paramètres › Apparence › Format des dates** : AAAA/MM/JJ par défaut, le seul où le jour et le mois ne se confondent jamais, ou JJ/MM/AAAA, ou MM/JJ/AAAA. Jusqu'ici, la langue du navigateur imposait son format. Le bouton calendrier reste disponible, et la visite guidée présente ce réglage.
- `@types/node` 22.20.7.

### Corrigé
- Statistiques : dans l'entonnoir, chaque étape reste alignée sur sa barre quand la part de l'étape précédente s'affiche dessous.

## [2.0.0] - 2026-12-11

Première version publique, sous le nom R-Tracker. Elle reprend d'elle-même la base de Stage Tracker 1.0 (`data/stage.db`), qui devient `data/r-tracker.db`.

### Suivi des candidatures
- Pipeline en colonnes personnalisables (ajout, renommage, couleur, ordre), chacune avec une signification (envoyée, entretien, refus…) qui garde relances et statistiques justes. Une colonne **Abandonnée** fait partie du pipeline par défaut.
- Fiche de candidature : lien, contact, notes, intérêt, date limite, historique des entretiens, appels et relances ; alerte quand l'entreprise et le poste sont déjà suivis, rapide même sur plusieurs milliers de candidatures.
- Plusieurs recherches (« Stage M2 », « CDI ») avec leurs candidatures, statistiques et profil ; une recherche terminée s'archive.
- Tableau de bord : objectifs de la semaine, relances, dates limites, entretiens à venir, candidatures restées sans réponse.
- Visite guidée : une bulle montre où cliquer, fait ouvrir chaque page depuis le menu, créer puis trier une première candidature, et présente les paramètres.
- Page Statistiques : entonnoir, délai et taux de réponse par source, étiquette et mode de travail.
- Export vers l'agenda (`.ics`), import Excel, OpenDocument, CSV, JSON ou texte, export Excel, CSV et JSON. Après un import, les offres à trier sont annoncées tout de suite.

### Recherche d'offres avec une IA
- Profil de recherche avec l'importance de chaque critère.
- Page **Recherche IA** : prompts prêts à copier dans n'importe quelle IA, rangés par usage et présentés en trois étapes, et guide pas à pas pour connecter une IA.
- Recherche depuis l'application avec Claude Code, et recherche automatique programmée.
- Serveur MCP pour Claude Code, Claude Desktop ou Codex, sans outil de suppression.
- Tri des offres au clavier : une note de 1 à 5, y compris avec la rangée des chiffres d'un clavier AZERTY, sans Maj.

### Sur l'ordinateur
- Exécutable autonome pour Windows, macOS et Linux, avec vérification hebdomadaire des mises à jour (désactivable).
- Page **À propos** : version, mises à jour, licence, confidentialité, aide, contact et journal des erreurs (`r-tracker.log`).
- Extension de navigateur pour Chrome, Edge et Firefox : ajout d'une offre en un clic, bouton « J'ai postulé », badges sur les offres déjà suivies. [Politique de confidentialité](PRIVACY.md).
- Sauvegardes automatiques, éventuellement dans un dossier synchronisé, et reprise des données d'un autre ordinateur.
- Notifications du système : résumé du matin, rappel avant un entretien, offres trouvées.
- Interface en français et en anglais (heures au format 12 heures en anglais), thème clair ou sombre, dix palettes de couleurs.
- Licence [CC BY-NC-SA 4.0](LICENSE) : gratuit, modifiable et partageable, sans usage commercial. Contact : contactrowuni@gmail.com.

[Non publié]: https://github.com/Rowuni/R-Tracker/compare/v3.2.0...HEAD
[3.2.0]: https://github.com/Rowuni/R-Tracker/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/Rowuni/R-Tracker/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/Rowuni/R-Tracker/compare/v2.2.0...v3.0.0
[2.2.0]: https://github.com/Rowuni/R-Tracker/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/Rowuni/R-Tracker/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/Rowuni/R-Tracker/releases/tag/v2.0.0
