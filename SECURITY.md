# Sécurité

Pour signaler une faille, utilisez **Report a vulnerability** dans l'onglet Security du dépôt GitHub, ou écrivez à [contactrowuni@gmail.com](mailto:contactrowuni@gmail.com), plutôt qu'une issue publique.

*English: please report vulnerabilities privately with **Report a vulnerability** in the repository's Security tab, or by e-mail to contactrowuni@gmail.com, never in a public issue. Reports in English are welcome.*

## Versions prises en charge

Seule la dernière version publiée reçoit des correctifs de sécurité. L'application signale elle-même les nouvelles versions (page **À propos**).

## Après un signalement

- Un accusé de réception sous une semaine.
- Si la faille est confirmée, un correctif publié dans une nouvelle version, puis un avis de sécurité sur GitHub, avec votre nom si vous le souhaitez.
- Merci de ne pas divulguer la faille avant la publication du correctif.

## Modèle

R-Tracker est prévu pour une personne, sur sa machine.

- Le serveur n'écoute que sur `127.0.0.1` et n'a pas d'authentification. Tout programme lancé sur la machine peut lui parler.
- L'API refuse les requêtes dont l'en-tête `Host` n'est pas local, celles qui viennent d'un autre site (`Origin`), et celles sans l'en-tête `X-R-Tracker`, qu'un autre site ou un agent lisant le web ne peut pas ajouter.
- L'extension de navigateur a sa propre entrée, `/api/extension` : seules les origines `chrome-extension://` (ou équivalentes) y sont admises, avec l'en-tête `X-R-Tracker`, et elle ne permet que de savoir si une offre est déjà suivie et d'en ajouter une à trier. Une page web ne peut pas se faire passer pour une extension. Une autre extension installée, elle, le pourrait : comme tout programme de la machine, elle peut déjà parler au serveur.
- La vérification des mises à jour ne fait qu'une requête `GET` vers l'API de GitHub, sans aucune donnée du suivi. La réponse sert uniquement à afficher un numéro de version et un lien vers la page de la version.
- Les entrées sont validées par des schémas, les requêtes SQL sont paramétrées et les liens limités à `http` et `https`.
- La recherche intégrée lance Claude Code avec la recherche et la lecture web, plus deux outils MCP : lire le profil et ajouter des offres. Il ne peut pas ouvrir d'adresse locale ni ajouter plus de 50 offres. Une page malveillante pourrait quand même lui faire ajouter une offre trompeuse, ou lui faire divulguer ce qu'il connaît : votre profil et les noms des entreprises et postes suivis. N'écrivez rien de confidentiel dans le profil, et vérifiez une annonce avant d'y répondre.
- Une IA que vous connectez vous-même en MCP voit tout votre suivi. Si elle lit aussi le web dans la même conversation, une page malveillante pourrait tenter de lui faire divulguer ces données : gardez la validation manuelle des outils. Le texte des offres ajoutées par une IA est conservé, et peut donc contenir des instructions piégées longtemps après ; les prompts demandent de les ignorer, sans garantie.
