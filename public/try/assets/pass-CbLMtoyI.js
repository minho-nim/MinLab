// Cached HTML may still request the retired manual or four-step demo.
const page = new URL(location.href);
if (page.searchParams.get('flow') !== 'auto6') {
  page.searchParams.set('flow', 'auto6');
  location.replace(page.href);
} else {
  // A stale HTML response must not cause a reload loop.
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./pass-uV2dcb7z.css', import.meta.url).href;
  document.head.append(style);
  import('./pass-BcRw8UeB.js');
}
