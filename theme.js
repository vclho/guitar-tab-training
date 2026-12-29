// Light or dark: runs before anything is drawn, so that a dark page never flashes white. It starts light; app.js has the
// switch and remembers the choice. Not a module, because those run too late. The locked web version loads it as well.
try {
  const theme = localStorage.getItem('guitar-tab-training:theme') || 'light';
  document.documentElement.dataset.theme = theme;
  if (theme === 'dark') document.querySelector('meta[name="theme-color"]').content = '#0e1b22';
} catch (_) {}
