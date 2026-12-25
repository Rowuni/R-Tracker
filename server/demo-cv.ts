import type { CvContent } from '../shared/cv/model';
import type { Language } from '../shared/i18n';

/** CV fictif : chaque type de remarque utile à montrer y figure. */
export const DEMO_CV: Readonly<Record<Language, CvContent>> = {
  fr: {
    fileName: 'CV-camille-exemple.pdf', pages: 1, columns: true,
    text: [
      'Camille Exemple', 'Data analyst', 'À la recherche d’un stage de 6 mois à partir de mars',
      'Contact', 'camille@example.org', '06 00 00 00 00', '69003 Lyon', '24 ans, permis B',
      'Compétences', 'Python, SQL, pandas', 'Power BI, Excel', 'Git, Docker',
      'Langues', 'Français : langue maternelle', 'Anglais : courant (C1)', 'Espagnol : notions',
      'Expériences', 'Stage data analyst, Verdanta, avril à août 2026', 'Création de tableaux de bord pour les équipes de production',
      'Nettoyage et contrôle des données issues des capteurs', 'Présentation des résultats aux responsables de site',
      'Développeuse web, association Les Ateliers du Quai', 'Refonte du site et formation des bénévoles à sa mise à jour',
      'Vente en boulangerie, été 2024', 'Accueil des clients et tenue de la caisse',
      'Formation', 'Master 2 informatique, Université fictive de Lyon, 2025 - 2027', 'Licence informatique, Université fictive de Lyon, 2022 - 2025',
      'Projets', 'Prévision de la consommation électrique d’un immeuble', 'Application de partage de recettes entre voisins',
      'Centres d’intérêt', 'Personne dynamique et motivée, je pratique l’escalade et la photographie',
    ].join('\n'),
  },
  en: {
    fileName: 'CV-camille-example.pdf', pages: 1, columns: true,
    text: [
      'Camille Example', 'Data analyst', 'Looking for a 6-month internship starting in March',
      'Contact', 'camille@example.org', '+33 6 00 00 00 00', '69003 Lyon', '24 years old, driving licence',
      'Skills', 'Python, SQL, pandas', 'Power BI, Excel', 'Git, Docker',
      'Languages', 'French: native', 'English: fluent (C1)', 'Spanish: basics',
      'Experience', 'Data analyst intern, Verdanta, April to August 2026', 'Built dashboards for the production teams',
      'Cleaned and checked the data coming from sensors', 'Presented the results to site managers',
      'Web developer, Les Ateliers du Quai charity', 'Redesigned the website and trained volunteers to update it',
      'Bakery sales assistant, summer 2024', 'Welcomed customers and handled the till',
      'Education', 'Master’s in computer science, Fictional University of Lyon, 2025 - 2027', 'Bachelor’s in computer science, Fictional University of Lyon, 2022 - 2025',
      'Projects', 'Forecasting the electricity use of a building', 'Recipe sharing app for neighbours',
      'Interests', 'Motivated, detail-oriented person, I enjoy climbing and photography',
    ].join('\n'),
  },
};
