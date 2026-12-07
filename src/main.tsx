import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { reportClientLog } from './api';
import { MusicProvider } from './music/MusicProvider';
import './styles.css';
import './refinement.css';
import './theme-v2.css';
import './theme-v3.css';
import './theme-v4.css';
import './theme-v5.css';
import './theme-v6.css';
import './theme-dark.css';
import './theme-v7.css';
import './theme-final.css';
import './upgrade.css';
import './theme-gallery.css';
import './theme-chalk.css';
import './theme-glass.css';
import './theme-immersive.css';
import './theme-responsive.css';
import './theme-accent.css';
import './theme-immersive-vivid.css';
import './theme-glass-night.css';
import './theme-time.css';
import './theme-wallpaper.css';
import './zen-mode.css';
import './vault.css';
import './mail.css';
import './readability.css';
import './font-scale.css';
import './widget-system.css';
import './widgets-a.css';
import './widgets-b.css';
import './widgets-c.css';
import './calendar.css';
import './monitoring.css';
import './music-space.css';
import './link-cards.css';
import './widgets-redesign.css';
import './weather-dashboard.css';
import './music-widget-layout.css';
import './remaining-widget-refinements.css';
// Still global: the modular magpie settings dialog reuses the .nas-layout-* shell.
import './nas-layout.css';
import './favorites-layout.css';
import './quick-search-layout.css';
import './theme-macos.css';
import './theme-night.css';
import './widgets-lifestyle.css';
import './widgets-focus.css';
import './widgets-market-settings.css';
import './widgets-polish.css';
import './widgets-polish-final.css';
import './widgets-refinements-20261130.css';
import './music-space-theme.css';
import './music-online.css';
import './pet.css';
import './theme-custom-paint.css';
// Theme marketplace + shared shell layer.
import './themes/theme-market.css';
// Last: layout-only guards for the largest font scales and small viewports.
import './font-scale-robustness.css';
import './viewport-fit.css';
import './runtime-log.css';

// Injected by vite.config.ts; cache-busts the service worker script per build.
declare const __BUILD_ID__: string;

// Vite fires this when a lazy chunk from the previous release is gone after a
// deploy. Reload once, but keep a 10s guard in sessionStorage so a genuinely
// broken build cannot trap the tab in a reload loop.
const RELOAD_GUARD_KEY = 'pb-chunk-reload-at';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const now = Date.now();
  let last = 0;
  try { last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0); } catch { /* Storage may be disabled. */ }
  if (Number.isFinite(last) && last > 0 && now - last < 30_000) return;
  try { sessionStorage.setItem(RELOAD_GUARD_KEY, String(now)); } catch { /* Reload is still worth trying. */ }
  location.reload();
});

// Uncaught front-end failures are invisible in the server log. Report them to
// the same runtime log so 设置 → 运行日志 can explain a broken interaction.
window.addEventListener('error', (event) => {
  if (!event.message) return;
  reportClientLog('error', 'frontend', event.message, event.error?.stack || `${event.filename || ''}:${event.lineno || 0}`);
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  reportClientLog('error', 'frontend', reason instanceof Error ? reason.message : String(reason || '未处理的异步错误'), reason instanceof Error ? reason.stack || '' : '');
});

const daylightHour = new Date().getHours();
document.documentElement.dataset.daylight = daylightHour >= 5 && daylightHour < 8 ? 'dawn' : daylightHour >= 8 && daylightHour < 17 ? 'day' : daylightHour >= 17 && daylightHour < 20 ? 'dusk' : 'night';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><MusicProvider><App /></MusicProvider></React.StrictMode>,
);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`/sw.js?v=${__BUILD_ID__}`).catch(() => {}); });
}
