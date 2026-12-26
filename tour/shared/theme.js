// The theme of the interface: dark, light, or the same as the PC ('auto'). A few lines at the top of index.html set it
// before the first picture. This file changes it, and it follows the PC while the choice is 'auto'.
const KEY = 'houseapp-theme', page = document.documentElement, pc = matchMedia('(prefers-color-scheme: light)'), watchers = [];
const read = () => { try { return localStorage.getItem(KEY) ?? 'auto'; } catch { return 'auto'; } };
let choice = read();

export const theme = () => choice;
export const themeShown = () => (choice === 'auto' ? (pc.matches ? 'light' : 'dark') : choice);
export const onTheme = work => { watchers.push(work); work(); };

function show() { page.dataset.theme = themeShown(); for (const work of watchers) work(); }
export function setTheme(name) { choice = name; try { localStorage.setItem(KEY, name); } catch { /* a private window keeps nothing */ } show(); }
pc.addEventListener('change', show);
show();
