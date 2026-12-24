export const ctx = new AudioContext();
export const master = ctx.createGain();
master.connect(ctx.destination);

const KEY = 'controller-first:sound';
let on = localStorage.getItem(KEY) !== 'off';
master.gain.value = on ? 1 : 0;
const label = () => `Sound · ${on ? 'On' : 'Off'}`;

export function setSound(value){
  on = value;
  localStorage.setItem(KEY, on ? 'on' : 'off');
  master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, .05);
  soundItem[0] = label();
}
export const soundItem = [label(), () => setSound(!on)];

function unlock(){
  if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
}
for (const type of ['pointerdown', 'touchend', 'keydown']) addEventListener(type, unlock, true);
document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : unlock());

const button = document.createElement('button');
button.id = 'sound';
button.title = button.ariaLabel = 'Turn on sound';
button.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>';
button.addEventListener('click', unlock);
document.body.append(button);
const paint = () => { button.hidden = ctx.state === 'running'; };
ctx.addEventListener('statechange', paint);
paint();

export async function loadSound(url){
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return ctx.decodeAudioData(await response.arrayBuffer());
}
export function playBuffer(buffer, {volume, rate = 1, delay = 0, into = master}){
  const {context} = into;
  if (context.state !== 'running') return;
  const source = context.createBufferSource(), level = context.createGain();
  source.buffer = buffer; source.playbackRate.value = rate;
  level.gain.value = volume;
  source.connect(level).connect(into);
  source.start(context.currentTime + delay);
}

const menuSounds = {};
for (const name of ['tap', 'select', 'saved', 'arrive']) {
  loadSound(new URL(`./sounds/${name}.ogg`, import.meta.url)).then(buffer => { menuSounds[name] = buffer; });
}
export function playSound(name, {volume = .16, rate = 1, delay = 0} = {}){
  if (menuSounds[name]) playBuffer(menuSounds[name], {volume, rate, delay});
}

export function sfx(freq = 660, dur = .09, type = 'sine', vol = .05, slide = 0){
  if (ctx.state !== 'running') return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
