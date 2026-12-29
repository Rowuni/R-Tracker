/** Fait choisir un fichier à la personne, puis le lit ; rien ne se passe si elle annule ou s'il est trop gros. */
export function pickText(accept: string, onText: (text: string) => void, limit = 2_000_000): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.addEventListener('change', () => {
    const [file] = input.files ?? [];
    if (file) void (file.size > limit ? Promise.resolve('') : file.text()).then(onText);
  });
  input.click();
}
