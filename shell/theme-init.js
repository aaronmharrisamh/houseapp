// The theme must be there before the first picture. theme.js has the rest.
document.documentElement.dataset.theme = (() => { let t = null; try { t = localStorage.getItem('houseapp-theme'); } catch { } return t === 'dark' || t === 'light' ? t : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; })();
