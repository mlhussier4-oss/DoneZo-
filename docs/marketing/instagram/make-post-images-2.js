// Renders posts 26-45 (1080x1350). Scene posts get a flat illustration of a pro and a homeowner shaking hands.
const { chromium } = require('playwright');
const posts = require('./posts2.json');
const mark = (c) => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5"/><path d="M8.75 14.25 11 16.5l4.25-4.5"/></svg>`;
const theme = {
  pros: { bg: '#14213d', fg: '#fff', sub: '#f5c21b', pillBg: '#f5c21b', pillFg: '#14213d', tile: '#f5c21b', tileMark: '#14213d', ghost: 'rgba(255,255,255,0.06)', tag: 'For pros', url: 'homehire.us/for-providers', sky: '#1f3260' },
  home: { bg: '#f5c21b', fg: '#14213d', sub: '#14213d', pillBg: '#14213d', pillFg: '#fff', tile: '#14213d', tileMark: '#f5c21b', ghost: 'rgba(20,33,61,0.07)', tag: 'For homeowners', url: 'homehire.us', sky: '#fbe08a' },
  all: { bg: '#f3f5fa', fg: '#14213d', sub: '#4f5a73', pillBg: '#f5c21b', pillFg: '#14213d', tile: '#f5c21b', tileMark: '#14213d', ghost: 'rgba(20,33,61,0.05)', tag: 'Austin area', url: 'homehire.us', sky: '#dfe6f3' },
};
// A person: x = center, facing = 1 (right) or -1 (left). Arm reaches toward the handshake point.
function person(x, facing, o) {
  const hx = 500 - facing * 8, hy = 430; // shared handshake point
  const sx = x + facing * 52, sy = 345;   // shoulder
  return `<g>
    <rect x="${x - 34}" y="470" width="30" height="150" rx="14" fill="${o.pants}"/><rect x="${x + 4}" y="470" width="30" height="150" rx="14" fill="${o.pants}"/>
    <rect x="${x - 44}" y="606" width="44" height="22" rx="10" fill="#1a2235"/><rect x="${x + 2}" y="606" width="44" height="22" rx="10" fill="#1a2235"/>
    <path d="M${x - 62} 500 V370 a62 62 0 0 1 124 0 V500 Z" fill="${o.shirt}"/>
    ${o.belt ? `<rect x="${x - 62}" y="470" width="124" height="18" fill="#8a5a2b"/><rect x="${x - 20}" y="466" width="22" height="34" rx="4" fill="#6b4420"/>` : ''}
    ${o.logo ? `<rect x="${x + (facing > 0 ? -44 : 14)}" y="372" width="30" height="30" rx="7" fill="#f5c21b"/>` : ''}
    <line x1="${x - facing * 52}" y1="${sy}" x2="${x - facing * 70}" y2="470" stroke="${o.shirt}" stroke-width="34" stroke-linecap="round"/>
    <circle cx="${x - facing * 70}" cy="476" r="18" fill="${o.skin}"/>
    <path d="M${sx} ${sy} Q ${(sx + hx) / 2} ${sy + 40} ${hx} ${hy}" stroke="${o.shirt}" stroke-width="34" fill="none" stroke-linecap="round"/>
    <rect x="${x - 14}" y="270" width="28" height="34" fill="${o.skin}"/>
    <circle cx="${x}" cy="236" r="56" fill="${o.skin}"/>
    ${o.hair}
    ${o.cap ? `<path d="M${x - 58} 222 a58 58 0 0 1 116 0 Z" fill="${o.cap}"/><rect x="${x + (facing > 0 ? 20 : -78)}" y="214" width="58" height="14" rx="7" fill="${o.cap}"/>` : ''}
    <circle cx="${x + facing * 20}" cy="236" r="6" fill="#1a2235"/><circle cx="${x + facing * 44}" cy="236" r="6" fill="#1a2235"/>
    <path d="M${x + facing * 18} 262 q ${facing * 14} 12 ${facing * 28} 0" stroke="#1a2235" stroke-width="5" fill="none" stroke-linecap="round"/>
  </g>`;
}
const hairShort = (x, c) => `<path d="M${x - 56} 230 a56 56 0 0 1 112 0 q -20 -30 -56 -30 q -36 0 -56 30 Z" fill="${c}"/>`;
const hairLong = (x, c) => `<path d="M${x - 60} 300 V230 a60 60 0 0 1 120 0 V300 q -12 -60 -30 -84 q -30 18 -90 14 Z" fill="${c}"/>`;
const casts = [
  { pro: { skin: '#8d5a3b', shirt: '#14213d', pants: '#3b4a6b', belt: true, logo: true, cap: '#f5c21b', hair: '' }, home: { skin: '#f1c7a5', shirt: '#4a90c2', pants: '#2f3a52', hair: hairLong(680, '#6b3f1f') } },
  { pro: { skin: '#f0c39e', shirt: '#14213d', pants: '#3b4a6b', belt: true, logo: true, cap: '#f5c21b', hair: '' }, home: { skin: '#5c3a26', shirt: '#2e8b6e', pants: '#2f3a52', hair: hairShort(680, '#1a1a1a') } },
  { pro: { skin: '#c98e62', shirt: '#14213d', pants: '#3b4a6b', belt: true, logo: true, cap: '#f5c21b', hair: '' }, home: { skin: '#e8b48c', shirt: '#c0504d', pants: '#2f3a52', hair: hairLong(680, '#2a1a10') } },
];
function scene(kind, t, i) {
  const c = casts[i % casts.length];
  const bgStuff = {
    house: `<path d="M560 230 L760 110 L960 230 V600 H560 Z" fill="#fff"/><path d="M540 240 L760 100 L980 240" stroke="#14213d" stroke-width="22" fill="none" stroke-linejoin="round"/><rect x="800" y="440" width="90" height="160" rx="8" fill="#14213d"/><rect x="800" y="280" width="90" height="80" rx="8" fill="#9cc3e6"/>`,
    door: `<rect x="40" y="90" width="920" height="510" fill="#fff"/><rect x="390" y="150" width="220" height="450" rx="10" fill="#14213d"/><circle cx="580" cy="390" r="10" fill="#f5c21b"/><rect x="100" y="180" width="200" height="160" rx="8" fill="#9cc3e6"/><rect x="700" y="180" width="200" height="160" rx="8" fill="#9cc3e6"/>`,
    truck: `<rect x="40" y="330" width="380" height="220" rx="24" fill="#fff"/><path d="M420 400 h110 l70 80 v70 h-180 Z" fill="#fff"/><rect x="440" y="415" width="80" height="60" rx="8" fill="#9cc3e6"/><circle cx="140" cy="560" r="44" fill="#1a2235"/><circle cx="500" cy="560" r="44" fill="#1a2235"/><rect x="90" y="380" width="60" height="60" rx="14" fill="#f5c21b"/>`,
  }[kind];
  return `<svg viewBox="0 0 1000 680" width="100%" height="100%">
    <rect width="1000" height="680" rx="36" fill="${t.sky}"/>
    ${bgStuff}
    <rect y="600" width="1000" height="80" fill="#7cb56b"/>
    <g transform="${kind === 'truck' ? 'translate(120 0)' : ''}">
      ${person(320, 1, c.pro)}${person(680, -1, c.home)}
      <ellipse cx="500" cy="430" rx="34" ry="24" fill="${c.pro.skin}"/><ellipse cx="514" cy="436" rx="22" ry="18" fill="${c.home.skin}"/>
    </g>
  </svg>`;
}
function page(p, t, i) {
  let mid;
  const size = p.head.length > 34 ? 84 : p.head.length > 24 ? 98 : 112;
  if (p.scene) {
    mid = `<div class="art">${scene(p.scene, t, i)}</div><h1 style="font-size:${Math.min(size, 86)}px">${p.head}</h1>${p.sub ? `<div class="sub" style="font-size:40px;margin-top:22px">${p.sub}</div>` : ''}`;
  } else if (p.list) {
    mid = `<h1 style="font-size:84px">${p.head}</h1><ul class="checks">${p.list.map((x) => `<li><span>✓</span>${x}</li>`).join('')}</ul>`;
  } else {
    mid = `<h1 style="font-size:${size + 12}px">${p.head}</h1>${p.sub ? `<div class="sub">${p.sub}</div>` : ''}`;
  }
  return `<!doctype html><html><head><style>
  *{box-sizing:border-box} body{margin:0}
  .c{width:1080px;height:1350px;background:${t.bg};color:${t.fg};font-family:Inter,sans-serif;padding:80px 90px;position:relative;overflow:hidden;display:flex;flex-direction:column}
  .ghost{position:absolute;right:-160px;bottom:-120px;width:820px;height:820px} .ghost svg path{stroke:${t.ghost}}
  .top{display:flex;justify-content:space-between;align-items:center;position:relative}
  .brand{display:flex;align-items:center;gap:22px;font-weight:800;font-size:46px}
  .tile{width:88px;height:88px;border-radius:22px;background:${t.tile};display:grid;place-items:center} .tile div{width:56px;height:56px}
  .tag{font-weight:700;font-size:28px;text-transform:uppercase;letter-spacing:.08em;padding:14px 26px;border-radius:99px;border:3px solid ${t.fg}}
  .mid{flex:1;display:flex;flex-direction:column;justify-content:center;position:relative}
  .art{height:610px;margin:10px 0 40px}
  h1{line-height:1.04;letter-spacing:-.03em;font-weight:800;margin:0;text-wrap:balance}
  .sub{margin-top:40px;font-size:50px;line-height:1.22;font-weight:600;color:${t.sub};text-wrap:balance}
  .checks{list-style:none;padding:0;margin:56px 0 0;display:grid;gap:30px}
  .checks li{display:flex;align-items:center;gap:30px;font-size:54px;font-weight:700}
  .checks span{flex:none;width:84px;height:84px;border-radius:50%;background:${t.pillBg};color:${t.pillFg};display:grid;place-items:center;font-size:48px}
  .url{position:relative;align-self:flex-start;background:${t.pillBg};color:${t.pillFg};font-weight:800;font-size:46px;padding:26px 44px;border-radius:28px}
  </style></head><body><div class="c">
  ${p.scene ? '' : `<div class="ghost">${mark('x')}</div>`}
  <div class="top"><div class="brand"><span class="tile"><div>${mark(t.tileMark)}</div></span>HomeHire</div><span class="tag">${t.tag}</span></div>
  <div class="mid">${mid}</div>
  <div class="url">${t.url}</div></div></body></html>`;
}
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  let i = 0;
  for (const p of posts) {
    const t = { ...theme[p.aud] };
    await pg.setContent(page(p, t, p.scene ? i++ : 0)); await pg.evaluate(() => document.fonts.ready);
    const of = await pg.evaluate(() => { const m = document.querySelector('.mid'); return m.scrollHeight - m.clientHeight; });
    if (of > 0) console.log('overflow', p.n, of);
    await pg.screenshot({ path: `${__dirname}/posts2/post-${p.n}.png` });
  }
  await b.close();
})();
