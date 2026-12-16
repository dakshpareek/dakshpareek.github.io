import {input, down, axisMoved} from './input.js';

export const FAMILIES = {
  xbox:    {name:'Xbox controller', face:['A','B','X','Y'], faceColor:['#6ee36e','#ff6767','#5aaeff','#ffd84a'], shoulder:['LB','RB','LT','RT'], mid:['View','Menu'], stick:['LS','RS'], home:'Xbox', dpadTop:false},
  ps:      {name:'PlayStation controller', face:['✕','○','□','△'], faceColor:['#9cc2ff','#ff7a8e','#f7a6d8','#5ee0b4'], shoulder:['L1','R1','L2','R2'], mid:['Create','Options'], stick:['L3','R3'], home:'PS', dpadTop:true},
  switch:  {name:'Switch Pro controller', face:['B','A','Y','X'], faceColor:[], shoulder:['L','R','ZL','ZR'], mid:['−','+'], stick:['LS','RS'], home:'Home', dpadTop:false},
  generic: {name:'Controller', face:['A','B','X','Y'], faceColor:[], shoulder:['LB','RB','LT','RT'], mid:['Select','Start'], stick:['LS','RS'], home:'Home', dpadTop:false},
};
export function familyOf(id){
  if (/045e|xbox|xinput/i.test(id)) return 'xbox';
  if (/054c|playstation|dualsense|dualshock|^wireless controller/i.test(id)) return 'ps';
  if (/057e|nintendo|pro controller|joy-con/i.test(id)) return 'switch';
  return 'generic';
}
// Labels for the 17 buttons of the browser's "standard" layout, by index.
export function buttonLabels(f){
  const F = FAMILIES[f];
  return [...F.face, ...F.shoulder, ...F.mid, ...F.stick, '↑','↓','←','→', F.home];
}

let padSeq = 0;
export function padSVG(f, viewBox = '0 -22 400 292'){
  const u = 'pad' + (++padSeq);
  const F = FAMILIES[f], L = buttonLabels(f);
  const lsPos = F.dpadTop ? [155,168] : [112,108];
  const dpPos = F.dpadTop ? [112,108] : [155,168];
  const rsPos = [245,168], fcPos = [290,108];
  const BTN = `fill="url(#${u}b)" stroke="rgba(255,255,255,.10)" stroke-width="1"`;
  const ctl = (id, inner) => `<g class="ctl" data-c="${id}">${inner}</g>`;
  const rect = (i,x,y,w,h,r) => ctl('b'+i, `<rect class="btn" ${BTN} x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/><text class="lbl" x="${x+w/2}" y="${y+h/2}"${L[i].length > 3 ? ' style="font-size:7.5px"' : ''}>${L[i]}</text>`);
  const circ = (i,cx,cy,r,color) => ctl('b'+i, `<circle class="btn" ${BTN} cx="${cx}" cy="${cy}" r="${r}"/><text class="lbl" x="${cx}" y="${cy}"${color?` style="fill:${color}"`:''}>${L[i]}</text>`);
  const stick = (name, press, [cx,cy]) =>
    ctl(name, `<circle class="btn" fill="url(#${u}w)" stroke="rgba(255,255,255,.08)" cx="${cx}" cy="${cy}" r="26"/>`) +
    `<g class="cap" data-cap="${name}">` + circ(press, cx, cy, 17) + `<circle cx="${cx}" cy="${cy}" r="11" fill="none" stroke="rgba(255,255,255,.06)" pointer-events="none"/></g>`;
  const [dx,dy] = dpPos, [fx,fy] = fcPos;
  const body = 'M120,50 C80,50 60,60 45,90 C25,135 15,200 30,235 C42,262 75,258 95,232 C110,212 125,200 150,200 L250,200 C275,200 290,212 305,232 C325,258 358,262 370,235 C385,200 375,135 355,90 C340,60 320,50 280,50 Z';
  return `<svg class="pad" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="${u}body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e2f3a"/><stop offset=".55" stop-color="#1a1b22"/><stop offset="1" stop-color="#0f0f14"/></linearGradient>
      <linearGradient id="${u}rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".35" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient>
      <radialGradient id="${u}sheen" cx=".3" cy=".1" r=".7"><stop offset="0" stop-color="#8c6eff" stop-opacity=".22"/><stop offset="1" stop-color="#8c6eff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}b" cx=".38" cy=".28" r=".85"><stop offset="0" stop-color="#454757"/><stop offset="1" stop-color="#17181e"/></radialGradient>
      <radialGradient id="${u}w" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#060609"/><stop offset="1" stop-color="#22232c"/></radialGradient>
    </defs>
    ${rect(6,78,8,64,30,10)}${rect(7,258,8,64,30,10)}
    <path d="${body}" fill="url(#${u}body)"/>
    <path d="${body}" fill="url(#${u}sheen)"/>
    <path d="${body}" fill="none" stroke="url(#${u}rim)" stroke-width="1.5"/>
    ${rect(4,70,36,84,16,8)}${rect(5,246,36,84,16,8)}
    ${rect(8,158,88,38,16,8)}${rect(9,204,88,38,16,8)}
    ${circ(16,200,128,11)}
    <circle cx="${dx}" cy="${dy}" r="34" fill="url(#${u}w)" opacity=".7"/>
    <circle cx="${fx}" cy="${fy}" r="44" fill="url(#${u}w)" opacity=".5"/>
    ${rect(12,dx-9,dy-30,18,21,4)}${rect(13,dx-9,dy+9,18,21,4)}${rect(14,dx-30,dy-9,21,18,4)}${rect(15,dx+9,dy-9,21,18,4)}
    <rect x="${dx-9}" y="${dy-9}" width="18" height="18" fill="#22232c"/>
    ${circ(3,fx,fy-25,13,F.faceColor[3])}${circ(0,fx,fy+25,13,F.faceColor[0])}${circ(2,fx-25,fy,13,F.faceColor[2])}${circ(1,fx+25,fy,13,F.faceColor[1])}
    ${stick('ls',10,lsPos)}${stick('rs',11,rsPos)}
  </svg>`;
}
export function ping(root, id, loop = false){
  const svg = root.querySelector('svg.pad'), el = root.querySelector(`[data-c="${id}"]`);
  if (!svg || !el) return;
  const b = el.getBBox();
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  c.setAttribute('class', loop ? 'ping loop' : 'ping');
  c.setAttribute('cx', b.x + b.width / 2); c.setAttribute('cy', b.y + b.height / 2);
  c.setAttribute('r', Math.max(b.width, b.height) / 2 + 1);
  (el.closest('.cap') || el).parentNode.appendChild(c);
  if (!loop) setTimeout(() => c.remove(), 950);
}

export function paintPad(root){
  root.querySelectorAll('[data-c]').forEach(el => {
    const id = el.dataset.c;
    let on;
    if (id === 'ls') on = Math.hypot(input.cur.a[0]||0, input.cur.a[1]||0) > .5;
    else if (id === 'rs') on = Math.hypot(input.cur.a[2]||0, input.cur.a[3]||0) > .5;
    else if (id[0] === 'a') on = axisMoved(+id.slice(1));
    else on = down(+id.slice(1));
    el.classList.toggle('on', on);
  });
  root.querySelectorAll('.cap').forEach(el => {
    if (el.classList.contains('hint')) return;
    const k = el.dataset.cap === 'ls' ? 0 : 2;
    el.setAttribute('transform', `translate(${(input.cur.a[k]||0)*11} ${(input.cur.a[k+1]||0)*11})`);
  });
}
export function setClass(root, cls, ids){
  root.querySelectorAll('.' + cls).forEach(el => el.classList.remove(cls));
  ids.forEach(id => root.querySelectorAll(`[data-c="${id}"]`).forEach(el => el.classList.add(cls)));
}
export const chipsHTML = ids => `<div class="chips">${ids.map(id => `<span class="chip" data-c="${id}">${id[0]==='a' ? 'Axis ' : 'Btn '}${id.slice(1)}</span>`).join('')}</div>`;
