import { readWorkbookMatrix } from './workbook-reader';

self.onmessage = (event: MessageEvent<{ data: ArrayBuffer; sheetName?: string }>) => {
  self.postMessage(readWorkbookMatrix(event.data.data, event.data.sheetName));
};
