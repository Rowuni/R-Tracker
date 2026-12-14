import { translate, type Text } from '../shared/i18n';

/** Message en français ; modèle et valeurs sont gardés à part pour la traduction. */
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
