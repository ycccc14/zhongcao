// Addresses of the outside services. tools/build.py writes the real helper address into HELPER.
// Tests point everything at the local dev server through localStorage 'zc-dev'.
const HELPER = 'https://script.google.com/macros/s/AKfycbySJuiMhGBwMUpb6dzk7g-okLy_-wfFGGUzbZm8IjIcqUHbAaJXgNIL-bs3PAb47t9Bsg/exec';

let dev = {};
try { dev = JSON.parse(localStorage.getItem('zc-dev') || '{}'); } catch (e) { dev = {}; }

export const CFG = {
  helper: dev.helper || (HELPER.startsWith('__') ? '' : HELPER),
  aiBase: dev.aiBase || undefined, // undefined = api.anthropic.com
  geminiBase: dev.geminiBase || undefined, // undefined = generativelanguage.googleapis.com
  photon: dev.photon || 'https://photon.komoot.io/api/',
  nominatim: dev.nominatim || 'https://nominatim.openstreetmap.org/search',
  reverse: dev.reverse || 'https://nominatim.openstreetmap.org/reverse',
  osrmDrive: dev.osrmDrive || 'https://router.project-osrm.org/route/v1/driving/',
  osrmFoot: dev.osrmFoot || 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
  // CARTO tiles started needing an API key (2026-11); OpenStreetMap's own tiles are free with attribution.
  tiles: dev.tiles || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  // ODbL: credit "OpenStreetMap contributors" with a link to the copyright page.
  tilesAttr: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  backupPartBytes: dev.helper && dev.backupPartBytes > 0 ? dev.backupPartBytes : 0, // tests only: split backups sooner
  isDev: !!dev.helper,
};
