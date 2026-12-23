// Depuis un navigateur, l'API demande un jeton obtenu avec le code à usage unique du lien. Il reste
// dans le stockage de cette adresse (port compris). La fenêtre de l'application n'en a pas besoin :
// son processus principal remplace l'en-tête.
import { CLIENT_HEADER } from '@shared/http';

const KEY = 'r-tracker:session';
/** Sans session, l'en-tête garde sa présence : il distingue l'interface d'un autre site. */
const NONE = '1';

/** Navigation privée sans stockage : le jeton dure le temps de la page. */
let memory = '';

export function sessionToken(): string {
  try {
    return localStorage.getItem(KEY) ?? (memory || NONE);
  } catch {
    return memory || NONE;
  }
}

/** À faire avant le premier appel : le code est dans le fragment, qui n'est envoyé à aucun serveur. */
export async function redeemSignInCode(): Promise<void> {
  const code = new URLSearchParams(location.hash.slice(1)).get('code');
  if (code === null) return;
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      headers: { [CLIENT_HEADER]: NONE, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const payload = (await res.json()) as { success: boolean; data?: { token: string } };
    if (!payload.success || !payload.data) return;
    memory = payload.data.token;
    localStorage.setItem(KEY, memory);
  } catch {
    // l'interface dira que l'accès n'est pas autorisé
  }
}
