// Applique le thème et la palette avant le premier rendu pour éviter un flash
// (fichier séparé : la CSP interdit les scripts en ligne).
(function () {
  var root = document.documentElement;
  try {
    var theme = localStorage.getItem('r-tracker:theme') || 'system';
    var dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) root.classList.add('dark');
    var palette = localStorage.getItem('r-tracker:palette');
    if (/^(foret|ocean|amethyste|framboise|ardoise)$/.test(palette || '')) root.setAttribute('data-palette', palette);
  } catch {
    // stockage indisponible : thème clair et palette par défaut
  }
})();
