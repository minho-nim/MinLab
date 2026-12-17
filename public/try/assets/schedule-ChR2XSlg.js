// Cached demo pages request these retired bundles.
const current = new URL('../schedule.html?v=three1', import.meta.url);
if (location.href !== current.href) location.replace(current.href);
else {
  document.querySelectorAll('link[rel=stylesheet][href*="schedule-"]').forEach(link=>link.remove());
  const css=document.createElement('link');
  css.rel='stylesheet';
  css.href=new URL('./schedule-gp8FVrHe.css',import.meta.url).href;
  document.head.append(css);
  import('./schedule-Dqg4CBCC.js');
}
