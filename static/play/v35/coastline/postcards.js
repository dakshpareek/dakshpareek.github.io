// Postcards the player has collected, kept in the browser: [{id, name, place, date, image: a small JPEG data URL}].
const KEY = 'coastline:postcards:v1', WIDE = 640, HIGH = 400;

export function loadCards(){
  try {
    const cards = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(cards) ? cards.filter(c => c?.id && c.image?.startsWith('data:image/')) : [];
  } catch { return []; }
}
// Call it right after rendering, while the canvas still holds the picture. A second visit replaces the first card.
export function keepCard(cards, canvas, {id, name, place}){
  const c = document.createElement('canvas'), scale = Math.max(WIDE / canvas.width, HIGH / canvas.height), w = canvas.width * scale, h = canvas.height * scale;
  c.width = WIDE; c.height = HIGH;
  c.getContext('2d').drawImage(canvas, (WIDE - w) / 2, (HIGH - h) / 2, w, h);
  const card = {id, name, place, date: new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}), image: c.toDataURL('image/jpeg', .8)};
  cards.splice(0, cards.length, card, ...cards.filter(old => old.id !== id));
  try { localStorage.setItem(KEY, JSON.stringify(cards)); } catch (error) { console.warn('Postcard not saved', error); }
  return card;
}

const el = document.createElement('figure');
el.id = 'postcard';
document.body.append(el);
export function showCard({name, place, date, image}, {large = false} = {}){
  const img = new Image(), caption = document.createElement('figcaption'), title = document.createElement('b'), line = document.createElement('span');
  img.src = image; img.alt = name; title.textContent = name; line.textContent = `${place} · ${date}`;
  caption.append(title, line);
  el.replaceChildren(img, caption);
  el.className = ''; void el.offsetWidth; el.className = large ? 'large' : 'drop';
}
export const hideCard = () => { el.className = ''; };
