import { readDocx } from './docx-reader';

self.onmessage = (event: MessageEvent<ArrayBuffer>) => {
  self.postMessage(readDocx(event.data));
};
