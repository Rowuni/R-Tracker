/**
 * En-tête exigé par l'API. Un autre site ne peut pas l'ajouter sans autorisation du navigateur (CORS), et un agent
 * qui lit des pages web (WebFetch) ne peut pas choisir ses en-têtes : ni l'un ni l'autre n'accède donc au suivi.
 */
export const CLIENT_HEADER = 'x-r-tracker';
