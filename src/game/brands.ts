import { normalizeText } from '@shared/text';
import type { Industry } from './industries';
import type { FormId, LandmarkId } from './models/brand-forms';
import type { Paint, PropId } from './models/brand-props';

/** Entreprises connues : leur nom passe avant les étiquettes. Des miniatures inventées, sans logo ni lien avec ces entreprises. */
export interface Brand {
  /** Son premier nom, simplifié. */
  id: string;
  /** Son nom usuel, pour la base d'essai. */
  label: string;
  industry: Industry;
  look: { landmark: LandmarkId; paint?: Paint } | ({ form: FormId; prop: PropId } & Paint);
}

/** Noms séparés par « | » ; allure ; mur, couleur principale, seconde couleur ; objet sur le toit. Ou noms ; *monument ; couleurs. `=` après un nom : il ne compte que seul (« Orange France », pas « Orange Bleue »). */
const CATALOG: Readonly<Record<Industry, string>> = {
  tech: `
Google|Alphabet=|YouTube|DeepMind; *playground
Apple=; *ring
Amazon Web Services|AWS=; data; 232f3e ff9900 3f9fd8; cloud
Microsoft|LinkedIn|GitHub; wings; f3f3f3 0f6cbd 7f7f7f; windows
Meta=|Facebook|Instagram|WhatsApp; cubes; f2f6fb 0866ff 8a3ab9; bubble
IBM; data; dfe6f0 1f57c3 8fb0e8; network
Oracle=; tower; f6ece9 c74634 6b4a40; safe
SAP=; glass; eaf3fb 0a6ed1 f0ab00; chart
Salesforce; tower; eaf6fd 00a1e0 0b5cab; cloud
Dassault Systèmes|3DS=; wings; eef3f9 005386 f07d00; cube
Capgemini|Sogeti|Altran|Frog=; glass; edf6fb 0070ad 12abdb; network
Sopra Steria|Sopra|Axway; stone; f7ecea cf022b 8b1d82; network
Atos=|Eviden|Bull=; cubes; e9eef4 0066a1 00a6b8; chip
Accenture; tower; f4eefb a100ff 460073; code
CGI=; loft; e9dada e31937 991f3d; code
OVH=|OVHcloud|OVH Cloud; data; e6ecff 000e9c 59d2ef; cloud
Mistral AI; loft; fdeedd fa520f ffaf00; robot
Hugging Face; round; fff6d9 ffb000 ff9d0b; bubble
OpenAI|ChatGPT; round; eef2f1 10a37f 2b2f33; robot
Anthropic|Claude=; stone; f4ede4 d97757 3b3a36; robot
Datadog; loft; ece6f7 632ca6 9b6fd8; chart
Dataiku; cubes; e4f6f3 2ab1ac f28c38; chart
Criteo; glass; fdf0e6 f48120 3b3f46; lens
Alten; wings; e8f1fa 0a4b8f 8fbce6; gear
Akkodis|Akka Technologies|Modis=; glass; fff3da ffb81c 1f2a44; gear
Nvidia; data; e8f2d6 76b900 4b7500; chip
Intel=; wings; e6f1fb 0068b5 00c7fd; chip
AMD=; data; f1f1ef ed1c24 2f3440; chip
STMicroelectronics|ST Microelectronics; works; f4f6fa 03234b ffd200; chip
Soitec; works; edf4f8 0089c4 77bc1f; chip
Adobe; cubes; fbe9e7 fa0f00 5a1f9b; pencil
Cisco; wings; e7f5fb 049fd9 1ba0d7; network
Worldline; glass; e7f7f6 46beaa 2d8c8c; card
Murex; tower; e9edf3 1e2f4f c8a25a; chart
Talan; cubes; fdeceb e5352b 2b2f3a; network
Devoteam; loft; fdeaea f8485e 3c3c3a; cloud
Inetum|GFI Informatique; glass; e6f4f2 00a19a 164b5b; code
Doctrine=; stone; f3ecff 5b3df5 2a1f5f; scales
Algolia; round; e8edff 003dff 5468ff; lens
Contentsquare; cubes; eceff3 2b2e3b 5ad1c4; lens
Mirakl; glass; e7eefe 2764ff 03182f; cart
Back Office=|Payfit; loft; e7f1ff 0066cc 00bfa5; paper
Ivalua; wings; e8f0fb 1f5fbf f08a24; chart
Orange Cyberdefense; data; fbeee2 ff7900 2f2f2f; shieldlock
Stormshield; data; e2eef6 0f6ba8 7bc4e8; shieldlock
Kaspersky; data; e2f4ef 00a88e 006d5c; shield
Scaleway; data; f0e8fb 521094 a365f3; cloud
Docker; hangar; e6f4fe 2496ed 0b5fa5; ship
Red Hat; stone; f6e9e9 ee0000 2b2b2b; code
Zoom=; round; e6f0ff 0b5cff 7fb0ff; tv
Slack=; cubes; f3eaf4 4a154b ecb22e; bubble
Notion=; stone; f7f7f5 2f3437 b8b8b3; book
Figma; cubes; f4f1fb a259ff 1abcfe; pencil
HP=|Hewlett Packard|HPE=; glass; e6f3fb 0096d6 3b4450; box
Dell=|Dell Technologies; data; e6f1f9 0076ce 6c7a89; safe
Samsung; tower; e9ecf7 1428a0 7d8bd0; phone
Sony; glass; ececec 2a2a2e 0070d1; tv
LG=|LG Electronics; glass; f6eaee a50034 6b6b6b; washer
Xiaomi; store; fff0e5 ff6900 3a3a3a; phone
Epitech Digital=|Theodo; loft; e7f0f4 0f4c5c f2b134; code
Wavestone; tower; f0ecf8 451dc7 04f06a; network
Onepoint; round; e5f6fb 00a9e0 0b3954; network
Lectra; works; f5e9ec d0103a 3a3f47; shirt
Ingenico; glass; eef1f6 003b71 ed1c24; card
Qwant; round; e9eefc 3969ef ff5c5f; lens
Ledger=; stone; ececec 23252d ff5300; key
Sage=; round; e5f8e9 00b13c 0e3b2e; coin
Cegid; stone; e6f0fc 0046fe 002c52; paper
Cegedim; wings; e8f3f6 007c92 9cc93b; dna
Berger Levrault; stone; e7f2f8 0082c3 f39200; book
Neurones=; loft; e9eef5 1f4e8c e4572e; network
Econocom; glass; f0eafa 4b2a85 ef7d00; robot
SII=|Groupe SII; wings; e6eff8 005a9c f39c12; code
Astek; glass; fdeaea d71920 28334a; gear
Aubay; loft; eaf0f6 1b4f8f 9fc131; code
Extia; cubes; fbe8ef e4007c 6b2c91; bubble
`,
  telecom: `
Orange=|Orange Business|Orange Business Services|Sosh; cubes; fff4e8 ff7900 2b2b2b; phone
SFR|SFR Business|Red by SFR; tower; fbe9ea e2001a 3a3a3a; waves
Bouygues Telecom|B and You; glass; e6f3f8 009dcc 1b4f72; phone
Free=|Iliad|Free Mobile|Free Pro; loft; f2f2f0 cd1e25 3d3d3d; box
Nokia; wings; e6eefc 005aff 8fb8ff; phone
Ericsson; glass; e6ecf4 0c4ca3 6b9be0; waves
Altice|Altice France|XpFibre; tower; eceef1 2c3a4b d62839; box
Eutelsat; round; e5eef8 14397d f5a800; satellite
Huawei; wings; fbe9ec cf0a2c 6b1020; phone
TDF=; hangar; e6eff7 0a4f9e 6fc1e8; waves
Colt=; data; e2f5f5 00a59b 21414f; network
Axione; works; e7f3ec 009b77 f3b71b; waves
Sagemcom; works; eaf0f7 0a4c95 7fb6dd; box
Circet; hangar; fdeee3 ee7203 324a5f; waves
Vodafone; round; fce8e8 e60000 7a0000; bubble
Starlink; round; e9eaee 2b2f3a 7f9fc8; satellite
Airbus Defence=|Hub One; hangar; e8f0f7 0067a0 f0b323; waves
Unyc; loft; f1eefc 5a3fc0 f5a623; phone
`,
  finance: `
BNP Paribas|BNP|Cardif|Arval; *greenbank
Société Générale|SG CIB|Socgen; *bevel
Crédit Agricole|Amundi|Indosuez|Crédit Agricole CIB; stone; e4f3ef 00857c 9ac43c; wheat
Crédit Mutuel|CIC=|Euro Information; stone; fbe8e8 d5232f 2f5fa8; piggy
LCL|Crédit Lyonnais; columns; f2ecda 1f3f8f ffd400; coin
BPCE|Natixis; tower; f1eaf5 581d74 9c3fb0; coin
Caisse d'Épargne|Caisse d Epargne; stone; fbeaea e2001a 8a8d91; piggy
Banque Populaire|CASDEN|BRED; glass; e6f1fa 0c5fb0 7fb5e6; piggy
La Banque Postale|Louvre Banque Privée; store; e8eefa 003da5 ffcd00; piggy
Banque de France; *dome; efe6d0 8a6a2f 3f7a68
Caisse des Dépôts|CDC=|Bpifrance|BPI France; columns; fdf3d9 ffcd00 3f3f3f; safe
AXA; tower; e8e9f5 00008f ff1721; shield
Allianz; glass; e6eff8 003781 5fa9dd; shield
Generali; columns; f9e9e7 c21b17 7b1f1d; shield
MAIF; wings; fbeaea d9042b 8a8d91; umbrella
MACIF; round; e6eefb 005ca9 8fd14f; umbrella
MAAF; box; e8f4e4 2f9a41 f4d03f; umbrella
MGEN; wings; e4f4ef 00a075 f28e2b; heart
Matmut; store; e6eff9 0066b3 ffd200; umbrella
Groupama|Gan=; glass; e5f1ea 006a4e ffcb05; umbrella
Covéa|MMA=|GMF=; tower; e8eef6 1c4587 e07b39; umbrella
CNP Assurances; tower; e6ebf3 14375e 40a0c8; shield
Malakoff Humanis; wings; fdeee8 e5461e 2d2f6b; heart
AG2R La Mondiale|AG2R; glass; e7eefa 0057a4 b8cf25; heart
Klesia; round; f3ebf6 7a3e98 f2a900; umbrella
Harmonie Mutuelle|VYV=; wings; e5f4f8 0093b8 f7a600; heart
Lazard; columns; ebe6da 1a2b45 a88b52; diamond
Rothschild; columns; eee7d6 0f2f52 c5a35a; key
JP Morgan|JPMorgan|JPMorgan Chase; tower; e8e4dc 5b4636 a58a6a; safe
Goldman Sachs; tower; e6edf6 6b96c8 1f3a5f; coin
Morgan Stanley; tower; e5edf5 00539b 9db8d4; chart
HSBC; twin; f5f2f0 db0011 4b4b4b; coin
Barclays; tower; e4f3fb 00aeef 1a2142; shield
Deutsche Bank; twin; e7ebf6 0018a8 7f8fd6; chart
UBS; columns; f6ebea e60000 3a3a3a; key
ING=|ING Direct; round; fff0e3 ff6200 525199; card
Santander; glass; fdeaea ec0000 8a0000; flame
BlackRock; tower; ececec 1b1b1f 7f7f84; chart
Bloomberg; tower; ecebf4 2b2140 ff8a00; chart
Euronext; glass; e4f3ef 00685e 41b6a6; chart
Boursorama|BoursoBank; cubes; fbe6f2 d20073 3a1d6e; card
Fortuneo; round; f0f5e0 8bb32b 3a4a2a; card
Hello Bank; cubes; e0f6f9 27b4c6 f39c12; card
Revolut; cubes; eef0f6 191c33 5b6ee1; card
N26=; loft; e3f3f1 48ac98 2e3b39; card
Qonto; loft; eceaf6 6b5aed 1d1d1b; card
Lydia=|Sumeria; cubes; e4f0fc 1a8cff 0d2b52; phone
Swile; cubes; fdeaf1 ff2e63 6b3df5; card
Edenred; glass; fdeaea f72717 5b6770; card
Pluxee|Sodexo Pass; glass; e8ecf8 221c46 00eb5e; card
Up Déjeuner|Groupe Up; round; fff0e0 f68b1f 7a3b97; card
Alan=; loft; e9e9ff 5c59f3 ffb088; heart
Pennylane; loft; e2f3f0 0a5f5a f7c59f; paper
Spendesk; cubes; efe9ff 6a38ff ff7f66; card
Younited|Younited Credit; glass; e8e8fb 3b3bd4 2ec4b6; coin
Cofidis; store; fff6d6 ffc600 d81e05; coin
Cetelem|BNP Paribas Personal Finance; store; e5f4e8 3f9f3f a4d65e; coin
Sofinco; store; e4f3f2 009597 7fc241; coin
Coface; tower; e8edf4 143d73 7ab800; shield
Euler Hermes|Allianz Trade; tower; e6eef6 003781 13a0d3; umbrella
Deloitte; tower; eef3e2 26890d 2b2b2b; chart
KPMG; tower; e6ecf7 00338d 0091da; chart
PwC|PricewaterhouseCoopers|Strategy=; cubes; fdf0e2 d04a02 eb8c00; chart
EY=|Ernst and Young|Ernst Young; tower; f2f2ee 2e2e38 ffe600; chart
Forvis Mazars|Mazars; stone; e6ebf6 0071ce 1d2b5e; paper
Grant Thornton; stone; efe8f4 4f2d7f a06dc0; paper
BDO=; glass; fbe8ec ed1a3b 02a5e2; paper
Fiducial; stone; e6eef6 00539f c8102e; paper
In Extenso; store; e6f2f4 007a87 f2a900; paper
Visa=; glass; e7eaf8 1a1f71 f7b600; card
Mastercard; round; fdeee4 eb001b f79e1b; card
American Express|Amex; tower; e4f1fa 006fcf 7fb7e7; card
PayPal; wings; e5eef7 003087 009cde; card
Stripe=; cubes; efedff 635bff 0a2540; card
`,
  health: `
Sanofi; wings; f1ebfa 7a00e6 23004c; pill
Servier; glass; e5eef6 1d4289 f28c28; pill
Pierre Fabre|Avène|Klorane; stone; eaf2e4 5a8f3c b7a57a; leaf
Ipsen; glass; e4f2f7 009fb8 003b5c; dna
bioMérieux; wings; e5f1f8 00629b a2c617; flask
AP-HP|APHP|Assistance Publique; wings; e5eff8 00559f e2001a; cross
Doctolib; round; e4eefc 107aca 0596de; heart
EssilorLuxottica|Essilor|Luxottica; glass; e4f0fa 007ac3 2b2b2b; glasses
Krys; store; fdeaea e30613 3a3a3a; glasses
Optic 2000|Optic2000; store; e6edf8 0050a0 f39200; glasses
Afflelou|Alain Afflelou; store; fff3da f5a800 2b2b2b; glasses
Novartis; glass; e6eff9 0460a9 ec9a1e; pill
Pfizer; wings; e4ebfb 0000c9 5fa0ff; pill
Roche=|Roche Diagnostics; tower; e5eefb 0b41cd 8fb5f0; flask
AstraZeneca; round; f3ebf1 830051 f0ab00; dna
GSK=|GlaxoSmithKline; round; fdeee2 f36633 6b2b16; pill
Bayer=; round; e5f4ee 10384f 89d329; pill
Johnson and Johnson|Johnson Johnson|Janssen; stone; fbe9e9 d71600 6b6b6b; cross
Moderna; cubes; fbe8ea d62631 1c2d5a; dna
BioNTech; wings; e6f3ea 8fae1b 0f5a3c; dna
Merck=|MSD=; works; e3f4f0 00857c 6eceb2; pill
Boehringer Ingelheim; wings; e4f0ea 003366 08312a; pill
Guerbet; glass; e8eef6 00529b 8cc63f; flask
GE Healthcare|GE HealthCare; wings; efe9fa 5a2ca0 a68be0; heart
Siemens Healthineers; glass; fdeee0 ec6602 009999; heart
Philips; glass; e5edfa 0b5ed7 7fb0ef; heart
Medtronic; wings; e6e9f4 170f5f 1010eb; heart
Owkin; loft; e8ecfb 2b3fb5 f39ac7; dna
Elsan; wings; e4f3f8 0094c8 80ba27; cross
Ramsay Santé|Ramsay=; wings; e5eef5 00558c 6cace4; cross
Institut Curie|Curie=; stone; fbf0e2 f08300 0a4d8c; atom
Gustave Roussy; wings; f3e9f2 a3195b 5b2a86; heart
Institut Pasteur|Pasteur=; stone; e6eef6 00529b 8c1d40; flask
Croix-Rouge Française|La Croix Rouge|Croix Rouge; stone; ffffff e3000f c9ced4; cross
Médecins Sans Frontières|MSF=; hangar; fbeaea e30613 3a3a3a; cross
Korian|Clariane; stone; e7f1ec 007a53 c4d600; house
Emeis|Orpea; stone; ecf2ea 4b7f52 e6b566; house
Biogaran; works; e6f3ea 00965e ffd100; pill
Virbac; glass; e6f0f8 0072bc 78be20; heart
Ceva=|Ceva Santé Animale; works; e6eef7 004b87 ef7d00; heart
Boiron; works; e7f2f7 0090c5 e9f0a0; pill
Urgo; works; fdeaea e2001a 003c71; cross
Cerballiance|Biogroup|Synlab; glass; e4f4f5 0095a0 e84e5b; flask
`,
  energy: `
EDF|Électricité de France|Framatome; *reactor
Engie|GDF Suez; round; e2f5fd 00aaff 23d2b5; sun
TotalEnergies|Total Energies|Total=; tower; eef2f8 e3051b 285aff; flame
Enedis; glass; e6f1ec 1423dc 93d500; bolt
RTE=|Réseau de Transport d'Électricité; glass; e2f4fb 00a3e0 0a3f5c; bolt
Orano|Areva; hangar; fff8d2 ffdc00 3a3a3a; atom
CEA=|Commissariat à l'Énergie Atomique; wings; fbe9ea e50019 262626; atom
Veolia; round; fdeaea e2001a 00a1de; drop
Suez=; wings; e8f3e4 78be20 0a3a5c; drop
Saur=; hangar; e5f0f8 0072b8 7ac143; drop
Schneider Electric; wings; e6f5ea 3dcd58 0a5a3c; bolt
GRTgaz|NaTran; works; e4f2f8 0095c8 ffcc00; flame
GRDF; store; e4f1fa 0b6fb8 6fbe44; flame
Teréga; works; e6f1f3 006a72 f7a600; flame
Vestas; hangar; e6eef6 005aff 8fb8ff; sun
Voltalia; loft; fff4da f9b000 1f3c5a; sun
Neoen; loft; e5f3f4 0099a8 ffc845; sun
Akuo; loft; fbeee0 ee7f00 2f7f5f; sun
Ekwateur; cubes; e8f6e6 38b349 ffd23f; leaf
Octopus Energy; cubes; f0e6fb 5840ff f050f8; bolt
Ilek; loft; e2f6f0 00b58c 164b5b; leaf
Air Liquide; works; e6eef8 1c4f9c d7263d; atom
Technip Energies|Technip|TechnipFMC; tower; e9e8f6 3f2a7f 00a9ce; steel
Shell=; hangar; fff6d8 fbce07 dd1d21; drop
BP=; round; e7f3e2 009900 ffe600; sun
ExxonMobil|Esso|Exxon=; hangar; fbeaea ce1126 1f4aa0; drop
Dalkia; works; e6eff5 005bbb ff6a13; flame
Idex=; works; fdebe8 e94e1b 5f6b76; flame
Paprec; hangar; e5eef8 0057a8 ffd200; truck
Nexans; works; fdeaea e1251b 3d3d3d; bolt
Siemens Energy; works; efe8fa 8a00e5 4d217a; bolt
Siemens Gamesa; hangar; e2f3f3 00a0a0 8a00e5; sun
Butagaz; box; e5eefa 0050a0 ffcc00; flame
Antargaz; box; fdeee2 f47b20 2a4b7c; flame
ADEME; stone; e8f3ea 2f8f4e 00a3d9; leaf
`,
  factory: `
Renault|Dacia|Alpine=|Ampere=; works; fff7d6 efdf00 3a3a3a; car
Stellantis|PSA=; glass; e7eaf4 243782 8fa3d8; car
Peugeot; works; ececec 1f1f23 00a3e0; car
Citroën|DS Automobiles; works; fbeaea da291c 7a7f87; car
Michelin; *tires
Valeo; works; eaf5e1 82e600 4e6f8f; gear
Forvia|Faurecia|Hella=; works; e7ecfb 0a1f5c 3f7fff; gear
Plastic Omnium|OPmobility; works; e5eff8 0068b4 c0d72f; gear
Bosch|Robert Bosch; works; fbe8ea ea0016 007bc0; washer
Siemens; wings; e2f4f4 009999 ec6602; gear
ABB=; works; fdeaea ff000f 5a5a5a; arm
Fanuc|Kuka=|Stäubli; works; fff6cf ffd800 e30613; arm
Legrand; works; fdeaea e2001a 4a4a4a; bolt
Saint-Gobain; glass; e6f3f7 17428c ef7d00; house
ArcelorMittal; works; fdeee6 ff3700 5b6b7a; steel
Aperam; works; fdf0e4 ff6600 77787b; steel
Constellium; works; e4edf5 004b87 7fa7c9; steel
Eramet; works; f0ebe4 b5682b 3d4a57; helmet
Imerys; works; e9efe6 00754a c4a26a; helmet
Arkema; works; e5f0f8 0077c8 79b51c; flask
Solvay|Syensqo; works; e5eefa 0057b8 7ac143; flask
BASF; works; e4eef8 004a96 65ac1e; flask
Dow=; works; fdeaea e50000 6b6b6b; diamond
SEB=|Tefal|Moulinex|Rowenta|Krups; works; fbeaea c8102e 6d6e71; pan
Electrolux; works; e6ebf3 041e50 7f9cc8; washer
Whirlpool; works; f6efd9 eeb111 2b5a7a; washer
Miele; works; f7eaea 8c0014 4b4b4b; washer
Toyota; works; fbeaea eb0a1e 58595b; car
BMW; tower; e6eef6 1c69d4 e7222e; car
Mercedes|Mercedes-Benz|Daimler=; tower; eceef0 2b2f33 9aa3ab; car
Volkswagen|Audi=|Skoda; glass; e5ebf5 001e50 00b0f0; car
Porsche; glass; f4efe4 b12b28 d5a742; car
Ferrari=; hangar; fff4d0 d40000 ffcc00; car
Bugatti; stone; e6ecf6 0a3a8c d71920; car
Ford=; works; e5ecf7 003478 7fa5d8; car
Tesla=; hangar; f3f3f3 cc0000 3a3a3a; bolt
Volvo=|Volvo Trucks|Renault Trucks; works; e6ebf1 003057 a2aaad; truck
Scania; works; e6ecf4 041e42 d6001c; truck
Vallourec; works; e5eff7 0072bc 97999b; steel
Somfy; round; fff6d6 fab800 485157; house
Essity|Kimberly Clark; works; fae8f3 d6007e 004b87; box
Ariston; works; fbeaea cc0000 3a3a3a; flame
Caterpillar; hangar; fff6d8 ffcd11 2b2b2b; crane
Manitou; hangar; fdeaea d71920 3a3a3a; crane
John Deere; hangar; eaf3e2 367c2b ffde00; wheat
Claas; hangar; f0f5dc b4c618 d8232a; wheat
Poclain; works; fbe9e6 c8102e f2b705; crane
Bic=|Bic France; works; fff5d6 ff7e00 2b2b2b; pencil
Trigano; hangar; e6f0f8 0072ce f39200; house
Beneteau=|Bénéteau; hangar; e5eef6 003a70 9db7cf; ship
Fermob; loft; eaf4e8 5fa04e f28e2b; sofa
3M=; works; fdeaea ff0000 5a5a5a; cube
Rockwell Automation; works; fbeaea cd163f 58595b; arm
Alps=|Alps Alpine; works; e6ecf6 0a3f8f f2a900; chip
Verallia|O-I=; works; e6f4ec 00965e 7fd1ae; bottle
Lafuma|Millet=; loft; fdeee0 e8540a 2b4a5c; shirt
`,
  aerospace: `
Airbus|Airbus Helicopters|ATR=; *airliner
ArianeGroup|Ariane Group|Arianespace; *launcher
CNES|Centre National d'Études Spatiales; round; e4edf8 0050a0 e2001a; satellite
ESA=|Agence Spatiale Européenne|European Space Agency; round; e2eef6 003249 009bdb; satellite
NASA; hangar; e9ecf2 0b3d91 fc3d21; rocket
SpaceX; hangar; ececef 23262f 5a6b85; rocket
Safran=|Safran Aircraft Engines|Safran Electronics|Safran Landing Systems|Snecma; wings; e5ebf3 1f3564 7fb0d8; plane
Thales|Thales Alenia Space; glass; e8eaf4 242a75 5ebfd4; satellite
Dassault Aviation; hangar; e6ecf3 0a2f5c 9aa9ba; jet
ONERA; hangar; e4effa 0061a8 9cc9ef; jet
MBDA; hangar; e8ebf4 1e2f6f e4002b; jet
Naval Group|DCNS; hangar; e4ecf4 0a2c4f 38a1c9; ship
Liebherr Aerospace|Liebherr; hangar; fff6d6 ffd000 3a3a3a; plane
Daher=; hangar; e6eff6 0065a4 e95e0f; plane
Latécoère; works; e8edf3 23416b c9a227; plane
Boeing; hangar; e5edf8 0039a6 7aa6e0; plane
Embraer; hangar; e6ecf4 003a70 a7bfd8; plane
Rolls-Royce|Rolls Royce; works; e8e6f0 281e78 b9b4d0; jet
KNDS=|Nexter; hangar; eceade 4b5b3c c2a86b; shield
Exotrail; loft; e9e8fa 3f37c9 f28482; satellite
Parrot=; loft; e6f4ef 00b2a9 2b3a42; plane
Ratier Figeac|Collins Aerospace; works; e6ebf6 0a2a6b d71920; plane
Turgis Gaillard=|Aura Aero; loft; e5f1f7 0f5c8c f6bd60; plane
Sabena Technics; hangar; e4edf6 00447c 63b1e5; jet
Lisi Aerospace|Lisi=; works; eaeef2 00558c d1d5db; gear
Hermeus=|Zephalto; round; f6eee2 2b3a67 e8b44f; globe
`,
  retail: `
Ikea; *flatpack
Amazon|Amazon Logistics; *spheres
LVMH|Louis Vuitton|Moët Hennessy; *sails
Carrefour=|Carrefour Market|Carrefour City|Carrefour Banque; box; f4f6fb 004e9f e30613; cart
Auchan; box; fbeaea e2001a 009e3d; cart
E.Leclerc|E Leclerc|Leclerc=|Galec; box; e6eff8 0066b3 f39200; cart
Intermarché|Les Mousquetaires|Mousquetaires=; box; f3f1ee c4161c 2b2b2b; bag
Système U|Super U|Coopérative U|Hyper U; box; e4f1f5 007d8f e2001a; cart
Casino=|Groupe Casino; box; fbeaea d50032 007a3d; cart
Monoprix; store; fbe8ea e4002b 2b2b2b; bag
Franprix; store; fdeee4 e8541a 7a3b1d; bag
Lidl; box; e5edfa 0050aa fff000; bag
Aldi; box; e6eaf4 00005f 19a5d9; bag
Picard=|Picard Surgelés; box; e4effa 1f4fa3 9fd3f5; box
Biocoop; store; eef4e2 5b9b2f f2b632; leaf
Naturalia; store; eaf2e6 2f6f3f b6cf6a; leaf
Metro=|Metro France; box; e5ebf7 003d8f ffe500; cart
Costco; box; fbeaea e31837 005daa; cart
Decathlon; box; e8ebfb 3643ba 0082c3; ball
Intersport; box; e5edf6 003a78 e30613; ball
Go Sport; box; fbeaea e30613 3a3a3a; ball
Fnac|Fnac Darty; store; fdf5e2 e1a400 3b2f1e; book
Darty; box; fbe9e9 e2001a 2b2b2b; washer
Boulanger=; box; fdeee4 ff5000 2f3a4a; washer
Leroy Merlin|Adeo; box; eef6e4 78be20 3a3a3a; hammer
Castorama; box; e4effa 0078d7 ffe400; hammer
Brico Dépôt; box; fdeaea e4002b 1c1c1c; hammer
Bricomarché; box; fdf0e0 f28c00 c8102e; hammer
Bricorama; box; fdeee0 ee7203 2b2b2b; hammer
Kingfisher; tower; e4edf7 0054a6 f28c28; hammer
Conforama; box; fdeaea e2001a ffdd00; sofa
But=; box; fdeaea e4032e 3f3f3f; sofa
Maisons du Monde; store; f2eee6 4b4f54 c49a6c; sofa
La Redoute; store; f6eee6 2f2f2f e94f37; hanger
Habitat=|Roche Bobois; store; f1ede6 b23a2e 4b4b4b; sofa
Alinéa=; store; f4efe6 d9643a 3f5f5a; lamp
Kering|Gucci|Balenciaga|Saint Laurent=; stone; efece6 3a2f28 b89b5e; bag
Hermès; stone; fbeedd f37021 5b3a22; bag
Chanel; stone; f7f5f0 1f1f23 c9b27a; perfume
Dior=|Christian Dior|Parfums Christian Dior; stone; f2f1ee 6f7681 c7a96b; perfume
Guerlain; stone; f8f0df c49a3a 7a4a2c; perfume
Givenchy=; stone; efefef 2b2b2b b08d57; perfume
L'Oréal|Loreal|Lancôme|Garnier=; round; f8efe6 1f1f23 d4a657; lipstick
Clarins; stone; fbeaec c8102e d9b98f; lipstick
Yves Rocher|Rocher Group; stone; eaf2e2 4b8b3b c8d96f; leaf
Nocibé; store; f6e6f0 b5006e 2b2b2b; perfume
Marionnaud; store; fbe9ee c2185b 6b2b4b; lipstick
Sephora; store; f4f4f4 1f1f1f e4002b; lipstick
Cartier=; stone; f6e9e4 9b1c31 c9a24b; diamond
Van Cleef and Arpels|Van Cleef Arpels|Richemont; stone; e8eef0 2f5a55 c9a86a; diamond
Swarovski; store; e6eef8 2f4b8f 9fc5f0; diamond
Pandora=; store; fbeaee d99aa6 4b4b4b; diamond
Histoire d'Or; store; f8f0dc c8a03a 5b1f2e; diamond
Cdiscount; cubes; e6ebf8 0d2a5b 7bc143; parcel
Veepee|Vente-Privée|Vente Privee; loft; fbe7f3 ec008c 3a3a3a; hanger
Showroomprivé; loft; fdeaf1 e6004c 2b2b2b; hanger
Vinted; loft; e0f3f4 007782 7fc6cb; shirt
Leboncoin|Le Bon Coin; cubes; fdeee4 ff6e14 1a2b49; house
eBay; cubes; f4f6f8 0064d2 e53238; parcel
Etsy; store; fdeee4 f1641e 2f466c; shirt
Zalando; loft; fdeee2 ff6900 2b2b2b; shirt
Zara|Inditex; store; f4f4f2 1f1f1f a8a29a; hanger
H&M|H and M|H M; store; fdeaea e50010 3a3a3a; hanger
Uniqlo; store; fdeaea ff0000 5a5a5a; shirt
Primark; store; e2f4fb 00aeef 0a4b78; bag
Kiabi; box; e6eaf4 001e5a ff6f61; shirt
Celio; store; ededed 23262f c49a6c; shirt
Jules=|Brice=|Happychic; store; e7ebf0 1d2b3e d5b483; shirt
Lacoste; store; e5f0ea 004526 d71920; shirt
Petit Bateau; store; e6eef6 1c3f77 e8c170; ship
Nike; store; f1f1f1 1f1f1f fa5400; ball
Adidas; store; eaeaea 1f1f23 0071ae; ball
Puma=; loft; fbeaea ba0c2f 1f1f1f; ball
Salomon=; loft; e8eceb 23262f 009e8c; ball
Rossignol=; loft; e8ecf3 0a2a66 e4002b; ball
Galeries Lafayette; *dome; f4e2dc c8102e d9b04a
Printemps=|Grands Magasins Printemps; stone; f8ecf0 d4145a 7a9f5a; hanger
Le Bon Marché; stone; f3ecd8 1f1f1f c8a94b; bag
Back Market; loft; e9f0d8 1f1f1f b5e550; phone
ManoMano; loft; e2f4f3 0c193a 18e0c8; hammer
Action=; box; e5effa 0a5cab e30613; bag
Gifi; box; fdeaea e2001a ffdd00; lamp
La Foir'Fouille|La Foir Fouille; box; fff2da f7a600 e30613; lamp
Centrakor|Stokomani; box; fdeaf0 e6005c 2f6fb0; lamp
Truffaut; hangar; e8f3e4 4b8f3a f2c14e; leaf
Jardiland; hangar; ecf4e2 6aa22f e94f37; leaf
Gamm Vert|InVivo Retail; hangar; e4f1e4 1f7a3d ffcc00; leaf
Animalis|Maxi Zoo; box; fff2dc f39200 3a7d44; heart
King Jouet|JouéClub|La Grande Récré; box; fff3d2 e30613 2f8fd0; star
Lego; cubes; fff4c8 da291c ffd500; cube
Nature et Découvertes|Nature Découvertes; loft; edf2e2 4f7f3f a8763e; leaf
Cultura; store; e6eefa 1d4ed8 f59e0b; pencil
Micromania; store; e8ecfa 1f3fa8 f5c400; gamepad
LDLC; store; e4effa 0a63b0 2b2b2b; chip
Norauto|Mobivia; box; e5edf7 003a80 ffd200; tire
Feu Vert; box; e6f3e6 009640 ffdd00; tire
Midas=; box; fff3cf ffcb05 2b2b2b; tire
`,
  food: `
McDonald's|McDonald s|McDonalds|McDo; *fries
Danone|Blédina|Evian=; round; e4effa 0095db 00428a; yogurt
Lactalis|Président=|Lactel; works; e6ebf6 0a3a8c c8102e; cheese
Bel=|Groupe Bel|Fromageries Bel; works; fdeaea e2001a ffcc00; cheese
Savencia; works; f6f0e2 7a2432 d9b26a; cheese
Sodiaal|Yoplait|Candia; works; e4f0fa 0067b1 e5004d; yogurt
Nestlé|Purina|Nespresso; wings; f3ede4 63513d b0a08a; chocolate
Mondelez; works; efe6f8 4f2170 e18719; chocolate
Mars=|Mars Wrigley|Royal Canin; works; e6ebf8 0000a0 ff3c14; chocolate
Ferrero; works; f6eadc 7a3b1d d9b26a; chocolate
Lindt|Lindt and Sprungli; stone; f4ecd8 a3803a 1f2a4a; chocolate
Valrhona; works; efe2d6 5b2c1a c9a24b; chocolate
Haribo; works; e6f0fb 0057a8 ffd800; star
Bonduelle; works; e8f4e4 007a3d ffd100; leaf
Florette; works; ecf5e2 5fa52f e4002b; leaf
Fleury Michon; works; fdeaea c8102e 3a7d44; chef
Bigard|Charal; works; fbe9e6 a6192e 5a3a2a; chef
Herta; works; fdeee2 d9480f f2c14e; chef
Andros|Bonne Maman; works; fdeaea c8102e 5f9d43; mug
Soufflet; works; f8efd6 d9a21b 5b7f3a; wheat
InVivo; tower; eaf3e2 5b9b2f f0b323; wheat
Tereos; works; f6f2e4 c8102e 8fae3f; wheat
Roquette=; works; ecf4e4 6aa22f 0a5fa8; wheat
Limagrain; works; f4f0dc b0852f 4b8b3b; wheat
Barilla|Panzani; works; e6eaf6 0a2f8c e4002b; wheat
Pernod Ricard|Ricard=; stone; e8ecf4 003057 f2c14e; bottle
Moët et Chandon|Veuve Clicquot; stone; fff2d8 f39c12 3a2f28; bottle
Rémy Cointreau; stone; f8eee0 b5651d 7a1f2e; bottle
Castel=|Groupe Castel; stone; f3e6e6 7a1f2e c9a24b; bottle
Coca-Cola|Coca Cola; round; fdeaea e4002b 3a2a2a; can
Pepsico|Pepsi; round; e4ebf8 005cb4 e4002b; can
Red Bull; round; e6ebf5 1b2f6b ffc906; can
Orangina|Schweppes|Suntory; round; fff1d6 f7941d 0a5cab; bottle
Heineken; works; e6f2e4 008200 e4002b; mug
Kronenbourg|Carlsberg; works; f8f0dc 1f3f8f d4a62a; mug
AB InBev; works; fbf0da a8781a c8102e; mug
Perrier|Vittel; round; e4f4e6 00843d f0e68c; bottle
Starbucks; store; e2efe8 00704a 2b2b2b; mug
Columbus Café; store; ece2d8 5b3a22 c98a4b; mug
Burger King; store; f6e8d6 d62300 f5a623; burger
Quick=; store; fdeaea e2001a ffd100; burger
KFC; store; fdeaea e4002b 2b2b2b; chef
Five Guys; store; fdeaea e31837 f4f4f4; burger
Domino's|Domino s Pizza|Dominos; store; e5edf6 006491 e31837; chef
Pizza Hut; store; fdeaea ee3124 2b2b2b; chef
Subway=; store; e8f4e4 008938 ffc600; chef
Big Mamma; loft; fbe8e0 d94f30 2f7f5f; chef
Buffalo Grill; loft; f6e4d0 b22222 7a4a2c; chef
Hippopotamus|Bertrand=|Groupe Bertrand; loft; f8e6e2 c8102e 3a2f28; chef
Paul=|Boulangeries Paul|Holder=; store; ecebe6 23262f c49a6c; wheat
La Mie Câline; store; fbeedd c1692c 6b3f22; wheat
Marie Blachère; store; fff4d2 f2b632 7a4a2c; wheat
Sodexo; glass; e8eaf6 2a295c ed1c24; chef
Elior; glass; fdeaea e2001a 3f3f3f; chef
Compass=|Compass Group; glass; e6eff4 1f5a78 8fb93e; chef
Newrest; hangar; e6edf6 0a3a78 7fb5e6; chef
Deliveroo; loft; dff5f3 00ccbc 2e3333; bike
Uber Eats; loft; e4f6e9 06c167 1f1f1f; bike
Just Eat; loft; fdeee0 ff8000 3a2f28; bike
Too Good To Go; loft; e2f1ed 005555 f2b8a2; bag
HelloFresh; loft; eef6e2 8cc63f 2f5f2f; chef
Frichti|Gorillas; loft; f6f1e2 23262f ffcc4d; bag
La Fourche; loft; f2efe2 3f6f4a e2a13f; wheat
Michel et Augustin; loft; fdf3dc 7a4a2c e94f37; yogurt
Innocent=; loft; eef6e4 5fa52f e94f37; bottle
Lesieur|Avril=; works; fff6d2 f5c400 3a7d44; sun
Labeyrie; stone; e6eaf2 1d2f5a c9a24b; chef
Maître Coq|LDC=; works; fff1d8 e67e00 c8102e; chef
Ricola=|Kellogg's|Kellogg s|Kellanova; works; fdeaea d2002f f2b632; wheat
`,
  media: `
TF1|LCI=; tower; e8ebf6 1e3a8a e4002b; tv
M6=|RTL=|Bedrock=; tower; ececec 2b2b2b e4a100; tv
France Télévisions|France TV; wings; e6eaf6 0a1f5c ef4056; tv
Radio France|France Inter; round; e9e6f4 2b1f6b e4002b; mic
Canal=|Canal+|Canal Plus; tower; ececec 1b1b1f 8a8d91; tv
Arte=; glass; fdeee4 fa481c 2b2b2b; tv
BFM|BFM TV|RMC=|NextRadioTV; tower; e5ecf8 0a3fa8 ef4035; mic
Ubisoft; cubes; e6eafb 0a56ff 23262f; gamepad
Gameloft; loft; e4effb 0a63c4 f39c12; gamepad
Dontnod|Don't Nod; loft; ebe6f0 3a2a5a f28482; gamepad
Quantic Dream; loft; e6e9f2 1f2f55 7fc8f8; gamepad
Asobo|Asobo Studio; loft; fdeee2 f36f21 2b3a42; gamepad
Ankama; loft; eef4e0 7ba428 f2b632; gamepad
Voodoo=; cubes; efe6fb 7b2ff7 23262f; gamepad
Nintendo; cubes; fdeaea e60012 8a8d91; gamepad
PlayStation|Sony Interactive; cubes; e4eaf8 00439c 23262f; gamepad
Electronic Arts|EA=; glass; ececef 23262f ff4747; gamepad
Epic Games; loft; eaeaea 2a2a2e 7a7a80; gamepad
Rockstar=|Take Two; loft; fff3d6 fcaf17 23262f; gamepad
Bandai Namco; cubes; fdeaea e4002b ff8c00; gamepad
Arkane|Bethesda; loft; e8e6e0 4b3f34 c8a25a; gamepad
Deezer; round; f3e8fd a238ff 23262f; note
Spotify; round; e2f6e8 1db954 23262f; note
Believe=|TuneCore; loft; e8ecfa 1f2fd8 23262f; note
Universal Music|Warner Music|Sony Music; tower; e6ecf6 1f3f8f d9b26a; note
Netflix; tower; efe6e6 b20710 23262f; play
Disney=|Disneyland Paris|Euro Disney|The Walt Disney Company|Walt Disney; *castle
Amazon Prime=|Prime Video; tower; e2f3fb 00a8e1 0f3b57; play
Dailymotion; round; e6eef8 0d47a1 00d2f3; play
Twitch; cubes; eee6fb 9146ff 23262f; bubble
TikTok|ByteDance; cubes; ececec 23262f fe2c55; note
Snapchat|Snap=; cubes; fffbd0 f7e600 23262f; bubble
X=|Twitter; cubes; e8f3fb 1d9bf0 23262f; bubble
Pinterest; cubes; fdeaea e60023 7a0012; star
Publicis|Publicis Sapient; stone; f3ecdc 9a7b3f 23262f; bubble
Havas; stone; fbe9ec e4002b 23262f; bubble
TBWA|BETC|Ogilvy=; loft; fff3d0 23262f ffcf00; bubble
JCDecaux|JC Decaux; glass; e6eef6 0a4f8f 8fb0c9; paper
Le Monde=; stone; f2f1ee 23262f 3f6fb0; paper
Le Figaro; stone; e5ecf5 1d3f77 7fa0c8; paper
Libération=; loft; fdeaea e2001a 23262f; paper
Les Échos|Les Echos|Le Parisien; stone; e6eef4 0a3f6b e4002b; paper
Ouest-France|Ouest France; stone; fdeaea e2001a 23262f; paper
L'Équipe|L Equipe=; loft; fdeaea e4002b 23262f; ball
AFP|Agence France Presse; stone; e4effa 1f6fd0 23262f; globe
INA=|Institut National de l'Audiovisuel; round; e6f1f4 007a8a e94f37; tv
Hachette|Hachette Livre; stone; e5edf6 005a9c 8c1d40; book
Editis|Robert Laffont; stone; ede8f4 4b2a85 f28e2b; book
Gallimard|Madrigall; stone; f8f0dc a6192e 23262f; book
Lagardère; stone; e6ecf4 003a70 c9a24b; book
Bayard=|Bayard Presse; stone; fbeaea c8102e 1f5fa8; book
Webedia; loft; e6f4fa 00a0dc e94f37; play
Vivendi; tower; f0e8f0 5b1f6b c9a24b; star
Pathé=|Pathé Gaumont; glass; fff4d2 f5b400 23262f; play
Gaumont=; glass; fdeaea c8102e f2c14e; play
UGC=; glass; e5ecf6 0a3a8c f5a300; play
MK2=; loft; ececec 23262f e94f37; play
Illumination|Mac Guff; cubes; fff8d0 ffd23f 3f6fb0; star
Banijay|Endemol; glass; fbe6f2 d6007e 23262f; star
Puy du Fou; *castle; d9cbb0 7a2e2a 5b4a3f
Parc Astérix|Compagnie des Alpes; hangar; e6f0fa 0a5cab ffcc00; star
Futuroscope; round; e4effb 0a6fd0 b0d236; star
Opéra de Paris|Opéra National de Paris|Opéra Comique; *opera
Musée du Louvre|Louvre=|Musée d'Orsay; *pyramid
Centre Pompidou|Pompidou=; works; e6eef6 0a5cab e4002b; pencil
Tour Eiffel|SETE=|Société d'Exploitation de la Tour Eiffel; *eiffel
Château de Versailles|Versailles=|Philharmonie de Paris; *opera; f0d9a0 1f3f7a d9a83a
Paris Saint-Germain|PSG=|Stade de France|Olympique de Marseille|Olympique Lyonnais|FFF=|Fédération Française de Football; *stadium
Roland Garros|FFT=|Fédération Française de Tennis; *stadium; 1f5f45 d9652b c4622d
Wikipedia|Wikimedia; stone; f2f2f0 23262f 8a8d91; globe
`,
  education: `
Sorbonne=|Sorbonne Université|Panthéon Sorbonne|Université Paris 1; *dome; ece2c6 1f3f7a 4a5a72
OpenClassrooms; loft; efe6fb 7451eb 23262f; cap
CNRS; wings; e2edf4 00294b 62c4dd; atom
Inria; glass; fdeaea e63312 23262f; robot
Inserm; wings; fdeee6 e94e1b 0a3f6b; dna
INRAE; wings; e2f4f1 00a3a6 275662; wheat
CERN; round; e4ebf8 0033a0 7fa5e8; atom
CNED; stone; e5eff8 0072bc f39200; pencil
Éducation Nationale|Ministère de l'Éducation Nationale|Rectorat; stone; f3ecd8 1f3fa0 e1252f; pencil
École Polytechnique|Polytechnique=|Institut Polytechnique de Paris; columns; e5eaf2 003a5d c8102e; cap
ENS=|École Normale Supérieure; columns; f2ecdc 3f5f3a c9a24b; book
Sciences Po; stone; fdeaea e2001a 23262f; scales
HEC=|HEC Paris; wings; e5ebf4 0a2f5c a3b6cf; cap
ESSEC; wings; e5ecf6 0a3a78 c8a25a; cap
ESCP; stone; ebe6f4 2f1f6b e0b050; cap
EM Lyon|emlyon; loft; fbeaea d50032 23262f; cap
Edhec; wings; f5e6ea 8a1538 23262f; cap
Skema; glass; fdeaea e2001a 6d6e71; cap
Efrei|Efrei Paris; glass; e4edf8 163767 1f8fe0; cap
EPITA; data; e5ecf6 004797 f39200; code
Epitech; loft; e5edf8 013afb 23262f; code
École 42|42=|42 Paris; data; ececec 23262f 00babc; code
Le Wagon; loft; fdeaea fd1015 23262f; train
ESILV|EMLV|Pôle Léonard de Vinci; glass; fbe6f0 c6007e 23262f; gear
ESIEE; wings; e4f2f8 0090c0 f39200; chip
ECE=|ECE Paris; glass; e2f3f3 007179 9fd8d8; chip
ISEP; stone; e6eaf6 0a2f7a f2b632; chip
CentraleSupélec|Centrale=|École Centrale; columns; f5e6ea a6093d 23262f; gear
INSA|INSA Lyon; wings; fdeaea e42618 f5a05a; gear
Mines Paris|Mines=|École des Mines; stone; e5ebf2 0a2f5c d9a21b; helmet
Ponts ParisTech|École des Ponts; columns; e2f2f4 007a87 f2b632; crane
Télécom Paris|Télécom SudParis; glass; f0e8f2 bf1238 5b2a86; waves
Arts et Métiers|ENSAM; stone; eee6f2 5b2a86 e87722; hammer
UTC=|Université de Technologie de Compiègne|UTT=; wings; fff6d2 ffd200 23262f; gear
Université Paris Saclay|Paris Saclay=; wings; f0e6ec 63003c 9fc5e8; atom
Université PSL|Paris Dauphine|Dauphine=|PSL=; tower; e4eaf4 1f2f6b 9ac43c; cap
Harvard; columns; f6e6e4 a51c30 1f1f1f; cap
MIT=; columns; efe8e8 a31f34 8a8b8c; atom
Galileo Global Education|Ionis; tower; ebe6f6 3f2f8f f28e2b; cap
Acadomia|Complétude; store; fdeee2 f36f21 1f3f6b; pencil
Duolingo|Babbel; cubes; e8f8dc 58cc02 1cb0f6; bubble
Klett=|Nathan=; stone; e4effa 0a63b0 f2b632; book
Studi=|Skill and You; loft; ece6fb 5b3df5 23262f; pencil
`,
  public: `
Gouvernement Français|Gouvernement=|Élysée|Palais de l'Élysée|Présidence de la République|République Française|Premier Ministre|Matignon|Ministère de l'Europe et des Affaires Étrangères|Quai d'Orsay|État Français; *elysee
Assemblée Nationale|Conseil Constitutionnel|Conseil d'État; *assembly
Sénat; *dome
DGFiP|Bercy=|Ministère de l'Économie|Ministère des Finances|Direction Générale des Finances Publiques|Trésor Public|Impôts=|DGSE=|Cour des Comptes; *bercy
Ville de Paris|Mairie de Paris|Hôtel de Ville|Métropole du Grand Paris; *cityhall
Ministère des Armées|Armée de Terre|Armée de l'Air|Marine Nationale|DGA=|Direction Générale de l'Armement; tower; e4e8ec 2b3a4f a6192e; shield
Ministère de l'Intérieur|DGSI; stone; eee6d2 1f3fa0 e1252f; badge
Ministère de la Justice; columns; f3e8cf 3f2f6b c9a24b; scales
Ministère de la Transition Écologique; wings; e4f1e6 2f8f4e 1f3fa0; leaf
Police Nationale|Préfecture de Police; stone; e5e9f2 1b2f6b e1252f; siren
Gendarmerie|Gendarmerie Nationale; stone; e4ecf6 1f4f9f f2c14e; badge
Pompiers|Sapeurs-Pompiers|BSPP|SDIS=; works; fdeaea d8262c f2c14e; siren
Douane=|Douanes=|Douane Française; stone; e6eaf4 1b2f5a c8102e; suitcase
INSEE; tower; e5eef8 286aca eb617f; chart
URSSAF|Acoss; tower; e4ebf4 0a4f8f e6500a; paper
CNAF|CAF=|Caisse d'Allocations Familiales; wings; e5eefa 1f5fbf f28e2b; house
CNAM|Ameli|Assurance Maladie|CPAM; wings; e4eef8 0c419a 84b819; heart
France Travail|Pôle Emploi; wings; e8eaf8 283276 e1000f; suitcase
APEC; round; e4ecf6 0a3a78 f28e2b; suitcase
ANSSI; data; e8e6f2 2f1f5a e1252f; shieldlock
DINUM|Beta Gouv; loft; e6eaf8 000091 e1000f; code
CNIL; stone; e5edf6 1f4f8f 7fb0df; shieldlock
UGAP; box; e5edf6 0a4f8f f2a900; parcel
IGN=; round; e8f3e2 7aa22f 4b5a63; globe
Météo-France|Météo France; round; e4eff8 005892 7fc4ea; cloud
ONF=|Office National des Forêts; loft; e6efe0 3f6f2f 8a5a38; leaf
IRSN|ASN=|ASNR; hangar; fdeee6 e94e1b 4b4b4b; atom
Commission Européenne|Union Européenne|Parlement Européen; round; e2e8fa 003399 ffcc00; star
ONU=|Nations Unies|UNESCO|Unicef; tower; e2f1fb 009edb 0a5f8f; globe
OTAN|NATO; wings; e4e9f4 004990 9fb8dc; star
OCDE|OECD; glass; e8f1e6 1f5f3f 8fc43f; chart
Restos du Coeur|Les Restos du Coeur; store; fbe6f0 e6007e ffd200; heart
Emmaüs; hangar; e5eef8 0a4f9f f2b632; house
Secours Populaire|Secours Catholique; store; e5ecf6 0a3f8f e4002b; heart
WWF|Greenpeace=; loft; ececec 23262f 5fa52f; leaf
Région Île-de-France|Conseil Régional; glass; fbeaea e2001a 1f3f8f; badge
`,
  construction: `
Vinci=|Vinci Construction|Vinci Energies|Vinci Autoroutes|Vinci Facilities|Eurovia; tower; e4ebf6 004489 e20025; crane
Bouygues=|Bouygues Construction|Bouygues Immobilier|Bouygues Bâtiment|Bouygues Travaux Publics|Bouygues Energies et Services|Equans; tower; fdeee2 e85412 0a4b8f; crane
Eiffage; wings; fdeaea e30613 3a3a3a; crane
Spie=|Spie Batignolles|Spie ICS; works; e4edf6 004b93 e4002b; helmet
Colas=; hangar; fff6cf ffe600 23262f; truck
NGE=; hangar; fdeaea d8232a f2b632; truck
Fayat; hangar; fdeaea c8102e 5b6770; crane
Léon Grosse; works; e5edf4 1f4f7f f28e2b; helmet
Demathieu Bard; works; e4eef6 005596 f2b632; crane
Nexity; tower; fbe6ee e4003a 5b1f4b; house
Kaufman and Broad|Kaufman Broad; stone; f3ecdc 7a5a2c c8102e; house
Icade; glass; e5eef6 0a5f9f f28e2b; house
Gecina; stone; f3ede2 a6803a 23262f; key
Unibail|Unibail Rodamco Westfield|Westfield; tower; fdeaea e2001a 23262f; bag
Klépierre; glass; ece6f4 4b2a7f f2a900; bag
Lafarge|Holcim; works; e6f2ea 008651 0a5cab; truck
Vicat; works; fdeee2 e87722 0a4b7f; truck
Egis; wings; f0f5dc 1f5a6b b5cc18; helmet
Setec; stone; e6ecf4 1d3f77 7fb0df; helmet
Artelia; glass; fdeee4 e8540a 2b5a78; helmet
Arcadis; round; fdeee0 e4610f 23262f; helmet
Ingérop|Systra; wings; fdeaea e4002b 5b6770; metro
JLL=; tower; fdeaea e30613 23262f; key
CBRE; tower; e2f0ea 003f2d 17e88f; key
Cushman and Wakefield|Cushman Wakefield; tower; e4effa 0093ad e4002b; key
Foncia|Emeria; store; e4eaf8 0a2f8f 5fb0f0; key
Century 21; store; f3ecda 8a6a2f 23262f; house
Orpi; store; fdeaea e2001a 23262f; house
Laforêt=; store; e4f2e8 008542 f2b632; house
Guy Hoquet; store; fdeee0 ef7d00 23262f; house
IAD=|SeLoger|Bien'ici|MeilleursAgents; cubes; fdeaea e4002b ffb400; house
Action Logement|CDC Habitat|3F=; twin; e6ecf8 1f3f9f f28e2b; key
Otis=|Schindler=|Kone=; twin; e4ebf4 0a4f8f c8102e; gear
Hilti; box; fdeaea d2051e 23262f; hammer
Point P|Pointp; box; e4ecf6 0a3f8f ffcc00; hammer
Rexel|Sonepar; box; e4effa 0067b1 9ac43c; bolt
Tarkett|Gerflor; works; e5ecf4 1f3f6b 9fc131; house
Velux; hangar; fdeaea d0021b 5b6770; house
Sika=; works; fff6d0 ffc510 da291c; bottle
Vinci Immobilier; stone; e4ebf4 004489 7fb0df; key
`,
  transport: `
SNCF|SNCF Connect|SNCF Réseau|SNCF Voyageurs|SNCF Gares et Connexions|Gares et Connexions|Fret SNCF|Ouigo; *station
RATP|RATP Dev|Île-de-France Mobilités; *subway
Transdev; glass; fdeaea e2001a 5b6770; bus
Keolis; glass; e2f3fb 00a5df 0a3f6b; bus
FlixBus|Flix=; hangar; eef6dc 73d700 23262f; bus
Eurostar|Thalys; hangar; e2eef0 006a6e ffd34d; train
Trenitalia; hangar; fbeaea c8102e 00843d; train
Alstom; works; e6eaf4 1e3246 dc3223; train
Getlink|Eurotunnel; hangar; e4ecf6 0a4f8f f28e2b; train
Air France|Air France Industries|Air France KLM|HOP=; hangar; e6e9f4 002157 ff0000; plane
KLM; hangar; e2f3fb 00a1de 0a3f6b; plane
Lufthansa; hangar; e4e8f0 05164d ffad00; plane
Emirates=; hangar; fbeaea d71a21 c9a24b; plane
Corsair; hangar; e4eaf6 0a2f7a f2a900; plane
Transavia; hangar; e4f6e9 00d66c 0a3f6b; plane
easyJet; hangar; fdeee0 ff6600 23262f; plane
Ryanair; hangar; e4eaf6 073590 f1c933; plane
Vueling; hangar; fffad0 ffcc00 4b4b4b; plane
Volotea; hangar; fbeee6 c8102e f2b632; plane
Aéroports de Paris|Groupe ADP|ADP=; round; e4ebf4 0a2f5c 5fb0f0; plane
Geodis; box; e4ecf8 0a3f9f f2b632; truck
DHL; box; fff6c8 ffcc00 d40511; plane
FedEx; box; efe6f4 4d148c ff6600; parcel
UPS=; box; f0e4d6 4b2a16 ffb500; parcel
Chronopost; box; e4eff8 0a63b0 e4002b; parcel
La Poste|Colissimo|Groupe La Poste|Docaposte|DPD=; box; fff6cc ffcd00 003da5; letter
Mondial Relay|InPost; box; f6e6ee 96154a 23262f; parcel
Relais Colis; box; e4f1ea 00845a f28e2b; parcel
Kuehne+Nagel|Kuehne Nagel; tower; e4e9f2 003369 0099da; ship
CMA CGM; tower; e4e9f4 04246a e30613; ship
Maersk; tower; e2f2f8 42b0d5 0a2f4f; ship
MSC=|MSC Cruises|MSC Croisières; tower; f3ecd8 23262f d9b26a; ship
Brittany Ferries|Corsica Ferries; hangar; e4ecf6 0a3f7f ffcc00; ship
Ponant; stone; e6e9ee 1d2b3e c9a86a; ship
DB Schenker|Schenker; box; e4f0f4 007a8f e4002b; truck
XPO|XPO Logistics; box; fdeaea cc0000 23262f; truck
STEF; box; e4eef8 0a5cab 9fd3f5; truck
FM Logistic; box; fdeaea e2001a 5b6770; truck
ID Logistics; box; e4f2ec 009a4d f28e2b; truck
Dachser; box; fff6d2 ffd200 0a3f7f; truck
Heppner; box; fdeaea d8232a 1f3f6b; truck
Bolloré|Bolloré Logistics; tower; e4e9f4 0a2f6b f28e2b; ship
Uber=; loft; ececec 23262f 5b5b5f; car
Bolt=; cubes; e4f6ec 34d186 0a3f2f; car
Heetch; cubes; fbe6f2 e6007e 23262f; car
BlaBlaCar; round; e0f6fb 00aff5 054752; car
Lime=|Dott=|Tier=; loft; eaf6dc 00c853 23262f; bike
Getaround|Turo; loft; f0e6f8 b01aa7 ff7f66; car
Europcar; box; e4f4e4 00863a ffdd00; car
Hertz=; box; fff8c8 ffd100 23262f; car
Avis=|Avis Budget; box; fdeaea d4002a 23262f; car
Sixt; box; fdeee0 ff5f00 23262f; car
ALD Automotive|Ayvens; glass; e8e6f2 2f1f5a 00c2b2; car
Accor=|Novotel|Ibis=|Mercure=|Sofitel|AccorHotels; tower; e6e7f0 050033 c9a24b; bed
Booking=|Booking.com|Booking com; glass; e2eaf8 003580 feba02; suitcase
Airbnb; loft; fdeaec ff385c 23262f; house
Expedia|Hotels com; glass; fff6d0 fec84b 191e3b; suitcase
Tripadvisor; round; e0f8ec 34e0a1 23262f; globe
Marriott; tower; f6e6e8 a6192e 23262f; bed
Hilton=; tower; e4e9f0 104c97 9aa9ba; bed
B&B Hotels|B and B Hotels; twin; e2f3ee 00856f ffcc00; bed
Louvre Hotels|Campanile=; twin; e6f2e4 007a3d f2b632; bed
Club Med; round; e4eaf6 0a2f6b ffcc00; suitcase
Pierre et Vacances|Center Parcs; loft; e4f3f3 00828a f28e2b; suitcase
TUI=|Look Voyages; store; e2f4fb 70cbf4 d40e14; suitcase
Fram=|Karavel|Promovacances; store; fdeee2 f36f21 0a3f6b; suitcase
Belambra; loft; e6f2ea 2f8f5f f2a03d; suitcase
Voyageurs du Monde; stone; f3eadb a6803a 1f3f5a; globe
Waze=|TomTom|Mappy; cubes; e2f6fb 33ccff 23262f; globe
`,
};

/** Ce qui peut suivre un nom courant sans en changer le sens : « Orange France », « Total Direct ». */
const AFTER = new Set('france sa sas sasu se group groupe international europe monde global holding digital tech technologies technology services service solutions systems business consulting innovation data lab labs paris recrutement careers carrieres conseil retail bank banque cib assurances assurance logistique'.split(' '));
const BEFORE = new Set(['groupe', 'group', 'societe', 'entreprise', 'agence']);

const color = (hex: string): number => Number.parseInt(hex, 16);
const simplify = (name: string): string => normalizeText(name.replace(/&/g, ' and '));

const [EXACT, OPEN] = [new Map<string, Brand>(), new Map<string, Brand>()];
export const BRANDS: readonly Brand[] = (Object.entries(CATALOG) as [Industry, string][]).flatMap(([industry, lines]) => lines.trim().split('\n').map((line): Brand => {
  const [names, form, paint = '', prop = ''] = line.split(';').map((part) => part.trim());
  const [first, ...others] = names.split('|');
  const label = first.replace(/=$/, '');
  const [wall, accent, second] = paint.split(' ').map(color);
  const look: Brand['look'] = form.startsWith('*') ? { landmark: form.slice(1) as LandmarkId, ...(paint !== '' && { paint: { wall, accent, second } }) } : { form: form as FormId, prop: prop as PropId, wall, accent, second };
  const brand: Brand = { id: simplify(label), label, industry, look };
  for (const name of [first, ...others]) {
    const key = simplify(name.replace(/=$/, ''));
    if (!EXACT.has(key)) EXACT.set(key, brand);
    if (!name.endsWith('=')) OPEN.set(key, brand);
  }
  return brand;
}));

const known = new Map<string, Brand | null>();
/** L'entreprise connue que désigne ce nom ; null si aucune. Le nom le plus long l'emporte : « Orange Cyberdefense » n'est pas « Orange ». */
export function brandOf(company: string): Brand | null {
  let brand = known.get(company);
  if (brand === undefined) {
    brand = find(simplify(company));
    known.set(company, brand);
  }
  return brand;
}

function find(name: string): Brand | null {
  const exact = EXACT.get(name);
  if (exact) return exact;
  const words = name.split(' ').filter(Boolean);
  // Sans ce qui l'entoure : « Groupe Orange France » est Orange.
  const trimmed = [...words];
  while (trimmed.length > 1 && BEFORE.has(trimmed[0])) trimmed.shift();
  for (let end = trimmed.length; end > 0; end--) {
    const found = EXACT.get(trimmed.slice(0, end).join(' '));
    if (found) return found;
    if (!AFTER.has(trimmed[end - 1])) break;
  }
  // Sans confusion possible, un nom se reconnaît aussi au début ou au milieu d'un plus long.
  for (let length = Math.min(words.length - 1, 6); length > 0; length--) {
    for (let from = 0; from + length <= words.length; from++) {
      const part = words.slice(from, from + length).join(' ');
      if (from > 0 && length === 1 && part.length < 6) continue;
      const found = OPEN.get(part);
      if (found) return found;
    }
  }
  return null;
}
