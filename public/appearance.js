(() => {
  const root = document.documentElement;
  const key = 'minlab-main-appearance';
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const valid = value => ['light','dark'].includes(value) ? value : 'system';
  let preference = 'system';
  try { preference = valid(localStorage.getItem(key)); } catch {}
  function render() {
    const look = preference === 'system' ? (scheme.matches ? 'dark' : 'light') : preference;
    if (root.dataset.look !== look) root.dataset.look = look;
    const control = document.getElementById('appearance');
    if (control) control.value = preference;
    for (const frame of document.querySelectorAll('.gtry iframe,main iframe')) {
      frame.contentDocument?.dispatchEvent(new CustomEvent('minlab-look',{detail:preference}));
    }
  }
  function apply(value) {
    preference = valid(value);
    render();
  }
  scheme.addEventListener('change',render);
  window.addEventListener('storage',e => {
    if(e.key === key || e.key === null) apply(e.newValue);
  });
  document.addEventListener('minlab-look',e => apply(e.detail));
  document.addEventListener('DOMContentLoaded',()=>{
    const control = document.getElementById('appearance');
    control?.addEventListener('change',()=>{
      apply(control.value);
      try { localStorage.setItem(key,preference); } catch {}
    });
    render();
  });
  try {
    if(window.frameElement?.ownerDocument.documentElement.hasAttribute("data-economy"))root.toggleAttribute("data-economy",true);
    const parentControl=window.frameElement?.ownerDocument.getElementById('appearance');
    if(parentControl) preference=valid(parentControl.value);
  } catch {}
  render();
})();
