import { z } from 'zod';

// À importer avant tout schéma : sans cela, zod essaie `new Function`, que la politique de sécurité de la page bloque et signale.
z.config({ jitless: true });
