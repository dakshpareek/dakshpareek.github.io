// Saved profile: {id, family, std, found: string[], games: {[gameId]: {bindings: {[action]: Binding}, complete}}}
// Binding = {t:'b', i} for a button, {t:'a', i, s} for an axis and the sign that means "right", or {t:'pair', l, r} for two buttons that steer.
const KEY = id => 'controller-first:v2:' + id;

export function loadProfile(id){
  try {
    const p = JSON.parse(localStorage.getItem(KEY(id)));
    return p && Array.isArray(p.found) && p.games ? p : null;
  } catch { return null; }
}
export const saveProfile = p => localStorage.setItem(KEY(p.id), JSON.stringify(p));
export const newProfile = info => ({id: info.id, family: info.family, std: info.std, found: [], games: {}});
export const gameEntry = (p, gameId) => p.games[gameId] ||= {bindings: {}, complete: false};

export const BTN = {back: 8, start: 9, up: 12, down: 13, left: 14, right: 15, home: 16};
export const MENU_BUTTONS = Object.values(BTN);

export function needsBinding(action, bindings, std){
  if (action.kind === 'axis') return !std && !bindings[action.id];
  return !bindings[action.id];
}

export function pickBinding(action, bindings, {justPressed, axes, base, std}){
  if (action.kind === 'axis') {
    for (let i = 0; i < axes.length; i++) {
      const d = (axes[i] || 0) - (base[i] || 0);
      if (Math.abs(d) > .6) return {t:'a', i, s:Math.sign(d)};
    }
    const i = justPressed.findIndex(Boolean);
    return i >= 0 ? {t:'b', i} : null;
  }
  const taken = new Set(Object.values(bindings).filter(b => b.t === 'b').map(b => b.i));
  for (let i = 0; i < justPressed.length; i++) {
    if (!justPressed[i] || taken.has(i)) continue;
    if (std && MENU_BUTTONS.includes(i)) continue;
    return {t:'b', i};
  }
  return null;
}

// Every control a binding uses, as ids in the controller drawing. A standard layout draws sticks, any other one lists its axes.
export function controlIds(b, std){
  if (b.t === 'a') return [std ? (b.i < 2 ? 'ls' : 'rs') : 'a' + b.i];
  return buttonsOf(b).map(i => 'b' + i);
}
export const buttonsOf = b => (b.t === 'b' ? [b.i] : b.t === 'pair' ? [b.l, b.r] : []).filter(i => i != null);
