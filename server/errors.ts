import { translate, type Text } from '../shared/i18n';

/**
 * Erreur renvoyée au client. Le message est écrit en français ; s'il contient des valeurs ({0}, {1}…),
 * le modèle et les valeurs sont gardés à part pour que l'interface le traduise à l'affichage.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly text: Text;

  constructor(status: number, key: string, ...args: (string | number)[]) {
    super(translate('fr', key, ...args));
    this.name = 'HttpError';
    this.status = status;
    this.text = { key, args };
  }
}

/** Demande bien formée mais incompatible avec l'état actuel des données. */
export class RuleError extends HttpError {
  constructor(key: string, ...args: (string | number)[]) {
    super(400, key, ...args);
    this.name = 'RuleError';
  }
}

export class NotFoundError extends HttpError {
  constructor(message = 'Ressource introuvable') {
    super(404, message);
    this.name = 'NotFoundError';
  }
}
