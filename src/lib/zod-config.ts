import { z } from 'zod';

// Avant tout schéma : sinon zod tente `new Function`, bloqué par la CSP.
z.config({ jitless: true });
