import { lookAt, type LookRequest } from './page-look';

self.onmessage = (event: MessageEvent<LookRequest>) => {
  // null : la page est montrée sans aperçu ni mesure, son texte reste utile.
  void lookAt(event.data).catch(() => null).then((answer) => self.postMessage(answer));
};
