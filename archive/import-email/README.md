# Import d'e-mails reçus (fonction retirée)

Cette fonction permettait de coller un e-mail reçu d'une entreprise, ou de déposer un fichier `.eml`. L'application reconnaissait l'entreprise, le type de message (refus, invitation à un entretien, test, proposition) et la date du rendez-vous, puis ajoutait l'e-mail à l'historique de la candidature et la changeait de colonne.

Elle a été retirée de l'application, car elle servait peu. Le code est conservé ici tel qu'il était, pour pouvoir la remettre si besoin. Ce dossier n'est ni compilé, ni testé, ni vérifié par ESLint.

## Contenu

| Fichier | Rôle | À remettre dans |
|---|---|---|
| `shared/email.ts` | Lecture de l'e-mail (texte, HTML, `.eml`, quoted-printable), reconnaissance du type, de l'entreprise et de la date | `shared/email.ts` |
| `shared/email.test.ts` | Tests unitaires de la lecture | `shared/email.test.ts` |
| `src/components/email-import.tsx` | Fenêtre « Ajouter un e-mail reçu » | `src/components/email-import.tsx` |
| `e2e-test.ts.txt` | Test de bout en bout (e-mail de refus collé, puis classé) | à recoller dans `e2e/features.spec.ts` |
| `i18n-en.txt` | Traductions anglaises de la fenêtre | à recoller dans `shared/i18n-en.ts` |

## Remettre la fonction

1. Recopiez les trois fichiers à leur place, et les traductions dans `shared/i18n-en.ts`.
2. Dans `shared/text.ts`, exportez de nouveau `foldText` (`export function foldText`), et remettez `phraseFinder`, retiré avec le score de compatibilité :
   ```ts
   /**
    * Recherche d'expressions dans un texte, mot pour mot (sans tenir compte des accents ni de la casse).
    * Le texte, parfois long (notes, e-mail), n'est normalisé qu'une fois pour toutes les expressions cherchées.
    */
   export function phraseFinder(text: string): (phrase: string) => boolean {
     const haystack = ` ${normalizeText(text)} `;
     return (phrase) => {
       const needle = normalizeText(phrase);
       return needle !== '' && haystack.includes(` ${needle} `);
     };
   }
   ```
3. Dans `src/lib/dialogs.ts`, recréez l'état de la fenêtre :
   ```ts
   const emailImport = createStore<{ open: boolean; applicationId: string | null }>({ open: false, applicationId: null });
   /** Ouvre la fenêtre « Coller un e-mail », éventuellement pour une candidature déjà choisie. */
   export const openEmailImport = (applicationId: string | null = null): void => emailImport.set({ open: true, applicationId });
   export const closeEmailImport = (): void => emailImport.set({ open: false, applicationId: null });
   export const useEmailImportState = emailImport.use;
   ```
4. Dans `src/components/layout/layout.tsx`, chargez la fenêtre à la demande et affichez-la à côté du tutoriel :
   ```tsx
   const EmailImportDialog = lazy(() => import('../email-import').then((m) => ({ default: m.EmailImportDialog })));
   // dans le composant
   const emailOpen = useEmailImportState().open;
   // dans <Suspense>
   {emailOpen && <EmailImportDialog />}
   ```
5. Remettez les points d'entrée :
   - tableau de bord (`src/pages/dashboard-page.tsx`), à côté du bouton Tutoriel :
     `{!empty && <Button onClick={() => openEmailImport()}><Mail /> {t('Coller un e-mail')}</Button>}`
   - palette `Ctrl+K` (`src/components/layout/command-palette.tsx`), dans les actions :
     `{ id: 'email', group: t('Actions'), label: t('Ajouter un e-mail reçu'), icon: <Mail className="size-4" />, run: go(() => openEmailImport()) }`
   - onglet Suivi de la fiche (`src/components/applications/application-panels.tsx`), sous `<AddEventForm>` :
     un bouton « Coller un e-mail reçu de l’entreprise » qui appelle `openEmailImport(app.id)`.
6. Traductions de ces trois libellés dans `shared/i18n-en.ts` : `'Ajouter un e-mail reçu': 'Add a received email'`, `'Coller un e-mail': 'Paste an email'`, `'Coller un e-mail reçu de l’entreprise': 'Paste an email from the company'`.
7. `npm run typecheck`, `npm run lint`, `npm run coverage`, `npm run e2e`.

Le commit qui a retiré la fonction contient aussi tout ce code : `git log --oneline -- shared/email.ts` le retrouve, et `git show <commit>^:shared/email.ts` affiche la version d'avant.
