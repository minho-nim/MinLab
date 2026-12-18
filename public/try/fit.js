// Keep both embeds at their natural height. The outer page owns scrolling.
const frame = window.frameElement;
if (frame) {
  const container = frame.closest('.gdiary') || frame;
  const root = document.getElementById('root');
  new ResizeObserver(() => {
    const height = root.offsetHeight;
    if (height && container.offsetHeight !== height) container.style.height = height + 'px';
  }).observe(root);
}
