let context: CanvasRenderingContext2D | null | undefined;

/** Part de la largeur de `text` occupée par ses `end` premières lettres : un « i » prend moins de place qu'un « m ». */
export function widthShare(text: string, end: number): number {
  if (context === undefined) {
    context = document.createElement('canvas').getContext('2d');
    if (context) context.font = '20px Arial, sans-serif';
  }
  const total = context?.measureText(text).width ?? 0;
  return context && total > 0 ? context.measureText(text.slice(0, end)).width / total : end / text.length;
}
