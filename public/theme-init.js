// Thème et palette appliqués avant le premier rendu.
(function () {
  var root = document.documentElement;
  try {
    var theme = localStorage.getItem('r-tracker:theme') || 'system';
    var dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) root.classList.add('dark');
    var palette = localStorage.getItem('r-tracker:palette');
    if (/^[a-z]+$/.test(palette || '')) root.setAttribute('data-palette', palette);
  } catch {
    // stockage indisponible : thème clair et palette par défaut
  }
})();
