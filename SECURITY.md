# Sécurité

Pour signaler une faille, utilisez **Report a vulnerability** dans l'onglet Security du dépôt GitHub, ou écrivez à [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com), plutôt qu'une issue publique.

*English: please report vulnerabilities privately with **Report a vulnerability** in the repository's Security tab, or by e-mail to contactrowuni@gmail.com, never in a public issue. Reports in English are welcome.*

## Versions prises en charge

Seule la dernière version publiée reçoit des correctifs de sécurité. L'application signale elle-même les nouvelles versions (page **Paramètres**).

## Après un signalement

- Un accusé de réception sous une semaine.
- Si la faille est confirmée, un correctif publié dans une nouvelle version, puis un avis de sécurité sur GitHub, avec votre nom si vous le souhaitez.
- Merci de ne pas divulguer la faille avant la publication du correctif.

## Modèle

R-Tracker est prévu pour une personne, sur sa machine. Ce qu'il protège : les autres sites ouverts dans le navigateur, les autres comptes et les programmes isolés de l'ordinateur, les autres extensions, et les pages piégées lues par une IA. Ce qu'il ne protège pas : un programme lancé sous votre compte, qui peut lire la base directement.

### Qui peut parler à l'API

- Le serveur n'écoute que sur cet ordinateur (`127.0.0.1` et `::1`, les deux adresses de `localhost`), et ne démarre pas si un autre programme occupe l'une d'elles. Il refuse les requêtes dont l'en-tête `Host` n'est pas local, celles dont l'origine (`Origin`) n'est pas exactement la sienne, et celles sans l'en-tête `X-R-Tracker`, qu'un autre site ne peut pas ajouter.
- Chaque requête doit en plus prouver qui l'envoie :
  - **application de bureau** : un jeton tiré au hasard à chaque lancement, ajouté par le processus principal. Le code de la page ne le connaît pas. Un navigateur n'obtient ni l'interface (403) ni de session, même relié auparavant.
  - **navigateur** (code source) : un lien à usage unique, valable une heure. La page l'échange contre un jeton gardé dans le stockage de cette adresse, que le navigateur n'envoie jamais de lui-même. Ce jeton reste valable tant qu'on ne le révoque pas, avec `npm run serve -- --disconnect`. Le secret qui le signe est dans la base.
  - **extension** : un code d'appairage, révocable dans les paramètres. Son entrée, `/api/extension`, permet seulement de savoir si une offre est déjà suivie, d'en ajouter une à trier, de la marquer « Postulée » et d'ouvrir la fenêtre. L'extension envoie son code à l'adresse locale configurée.
- Un programme qui occuperait le port **pendant que R-Tracker est arrêté** pourrait recevoir le code de l'extension, ou servir une page à l'adresse de l'interface et y lire le jeton d'un navigateur relié.
- Les entrées sont validées par des schémas, les requêtes SQL sont paramétrées et les liens limités à `http` et `https`.

### Navigateur du jeu

- Dans l'application de bureau, la page Jeu affiche de vrais sites. Chacun s'ouvre dans une vue isolée, avec sa propre session : ni accès au code ou au jeton de R-Tracker, ni requête vers son adresse locale, ni caméra, micro, position, notifications ou clé d'accès (la connexion passe par un mot de passe). Seules les adresses `http` et `https` s'ouvrent.
- La page n'est lue qu'au clic sur **Attraper cette offre**. Ses cookies et vos connexions restent en clair dans le dossier des données, comme le reste.
- Ce navigateur n'avertit pas des sites frauduleux, contrairement à Chrome ou Edge. Vérifiez l'adresse avant de saisir un mot de passe.

### IA

- Une IA qui cherche des offres lit des pages écrites par des inconnus. Une page piégée pourrait lui faire proposer une offre trompeuse, ou lui faire divulguer votre profil. N'écrivez rien de confidentiel dans le profil, et vérifiez une annonce avant d'y répondre.
- Une IA que vous connectez vous-même en MCP lit tout votre suivi. Elle ne peut modifier l'existant que si vous l'y autorisez. Le texte des offres ajoutées par une IA est conservé, et peut donc contenir des instructions piégées longtemps après : il est signalé comme une donnée, sans garantie que l'IA en tienne compte. Gardez la validation manuelle des outils.

### Données, mises à jour et publication

- La base, les sauvegardes et le journal sont en clair, lisibles par votre seul compte. Activez le chiffrement du disque. Un dossier de sauvegarde synchronisé confie une copie de tout au service choisi.
- Sous Windows et macOS, l'application vérifie l'intégrité de son code (`app.asar`). `ELECTRON_RUN_AS_NODE` reste permis, pour le serveur MCP.
- **Les versions publiées ne sont pas signées.** La mise à jour vérifie une empreinte publiée au même endroit que le programme : elle repose sur la sécurité du dépôt GitHub. Chaque fichier porte une attestation de provenance, à vérifier avec `gh attestation verify <fichier> --repo Rowuni/R-Tracker`.
- La vérification des mises à jour ne fait qu'une requête `GET` vers GitHub, sans aucune donnée du suivi.
- Une version expérimentale est une préversion publique du même dépôt, contrôlée de la même façon. Son code évite de la proposer à tous ; il ne la protège pas. Il n'est pas envoyé : l'application le compare elle-même à la liste des préversions.
