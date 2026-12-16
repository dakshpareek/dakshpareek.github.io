const root = document.documentElement;
const supported = !!(root.requestFullscreen || root.webkitRequestFullscreen);
const current = () => document.fullscreenElement || document.webkitFullscreenElement;

const ENTER = '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>';
const EXIT = '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>';

async function toggle(){
  if (current()) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, {navigationUI: 'hide'});
  await screen.orientation?.lock?.('landscape').catch(() => {});
}

if (supported) {
  const button = document.createElement('button');
  button.id = 'fullscreen';
  document.body.append(button);
  const paint = () => {
    const on = !!current();
    button.innerHTML = `<svg viewBox="0 0 24 24">${on ? EXIT : ENTER}</svg>`;
    button.title = button.ariaLabel = on ? 'Exit full screen (F)' : 'Full screen (F)';
  };
  paint();
  button.addEventListener('click', () => toggle().catch(() => {}));
  addEventListener('keydown', e => { if (e.key === 'f' && !e.repeat && !e.metaKey && !e.ctrlKey) toggle().catch(() => {}); });
  document.addEventListener('fullscreenchange', paint);
  document.addEventListener('webkitfullscreenchange', paint);
}
