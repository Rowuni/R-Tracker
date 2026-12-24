import pdfMake from 'pdfmake/build/pdfmake.min';
import fonts from 'pdfmake/build/vfs_fonts';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';

pdfMake.addVirtualFileSystem(fonts);

export function pdfBlob(document: TDocumentDefinitions): Promise<Blob> {
  return pdfMake.createPdf(document).getBlob();
}
