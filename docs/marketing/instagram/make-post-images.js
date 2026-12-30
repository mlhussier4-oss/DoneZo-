const { chromium } = require('playwright');
const posts = require('./posts.json');
const strip = (t) => t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{23F0}-\u{23FF}]/gu, '').trim();
const mark = (c) => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5"/><path d="M8.75 14.25 11 16.5l4.25-4.5"/></svg>`;
const theme = {
  pros: { bg: '#14213d', fg: '#ffffff', sub: '#f5c21b', pillBg: '#f5c21b', pillFg: '#14213d', tile: '#f5c21b', tileMark: '#14213d', ghost: 'rgba(255,255,255,0.06)', tag: 'For pros', url: 'homehire.us/for-providers' },
  home: { bg: '#f5c21b', fg: '#14213d', sub: '#14213d', pillBg: '#14213d', pillFg: '#ffffff', tile: '#14213d', tileMark: '#f5c21b', ghost: 'rgba(20,33,61,0.07)', tag: 'For homeowners', url: 'homehire.us' },
  all: { bg: '#f3f5fa', fg: '#14213d', sub: '#4f5a73', pillBg: '#f5c21b', pillFg: '#14213d', tile: '#f5c21b', tileMark: '#14213d', ghost: 'rgba(20,33,61,0.05)', tag: 'Austin area', url: 'homehire.us' },
};
function body(p, t) {
  let head = strip(p.head), sub = strip(p.sub), extra = '';
  if (p.n === 12) { // carousel steps -> a numbered list
    const steps = head.split('<br>').map((x) => x.replace(/^\d+\.\s*/, ''));
    head = 'How HomeHire works for pros';
    extra = `<ol class="steps">${steps.map((s, i) => `<li><span>${i + 1}</span>${s}</li>`).join('')}</ol>`;
  }
  if (p.n === 19) { extra = `<div class="chips">${sub.split(' · ').map((s) => `<span>${s}</span>`).join('')}</div>`; sub = 'Local pros in the Austin area.'; }
  if (p.n === 24) sub = 'Simple for homeowners. Fair for pros.';
  if (p.n === 25) head = 'Tag someone who needs this.';
  const size = head.length > 40 ? 92 : head.length > 26 ? 108 : 124;
  return `<!doctype html><html><head><style>
  * { box-sizing: border-box; } body { margin: 0; }
  .c { width: 1080px; height: 1350px; background: ${t.bg}; color: ${t.fg}; font-family: Inter, sans-serif; padding: 90px; position: relative; overflow: hidden; display: flex; flex-direction: column; }
  .ghost { position: absolute; right: -160px; bottom: -120px; width: 820px; height: 820px; } .ghost svg path { stroke: ${t.ghost}; }
  .top { display: flex; justify-content: space-between; align-items: center; position: relative; }
  .brand { display: flex; align-items: center; gap: 22px; font-weight: 800; font-size: 46px; letter-spacing: -0.01em; }
  .tile { width: 88px; height: 88px; border-radius: 22px; background: ${t.tile}; display: grid; place-items: center; } .tile div { width: 56px; height: 56px; }
  .tag { font-weight: 700; font-size: 28px; text-transform: uppercase; letter-spacing: 0.08em; padding: 14px 26px; border-radius: 99px; border: 3px solid ${t.fg}; opacity: .9; }
  .mid { flex: 1; display: flex; flex-direction: column; justify-content: center; position: relative; }
  h1 { font-size: ${size}px; line-height: 1.04; letter-spacing: -0.03em; font-weight: 800; margin: 0; text-wrap: balance; }
  .sub { margin-top: 40px; font-size: 50px; line-height: 1.22; font-weight: 600; color: ${t.sub}; text-wrap: balance; }
  .steps { list-style: none; padding: 0; margin: 50px 0 0; display: grid; gap: 26px; }
  .steps li { display: flex; align-items: center; gap: 28px; font-size: 48px; font-weight: 600; }
  .steps span { flex: none; width: 82px; height: 82px; border-radius: 50%; background: ${t.sub}; color: ${t.bg}; display: grid; place-items: center; font-weight: 800; }
  .chips { margin-top: 44px; display: flex; flex-wrap: wrap; gap: 18px; }
  .chips span { font-size: 38px; font-weight: 700; padding: 16px 30px; border-radius: 99px; background: ${t.pillBg}; color: ${t.pillFg}; }
  .url { position: relative; align-self: flex-start; background: ${t.pillBg}; color: ${t.pillFg}; font-weight: 800; font-size: 46px; padding: 26px 44px; border-radius: 28px; }
  </style></head><body><div class="c">
  <div class="ghost">${mark('x')}</div>
  <div class="top"><div class="brand"><span class="tile"><div>${mark(t.tileMark)}</div></span>HomeHire</div><span class="tag">${t.tag}</span></div>
  <div class="mid"><h1>${head}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}${extra}</div>
  <div class="url">${t.url}</div>
  </div></body></html>`;
}
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const p of posts) {
    const t = { ...theme[p.aud] };
    if (p.n === 24) t.tag = 'Founder';
    await pg.setContent(body(p, t)); await pg.evaluate(() => document.fonts.ready);
    const of = await pg.evaluate(() => { const m = document.querySelector('.mid'); return m.scrollHeight - m.clientHeight; });
    if (of > 0) console.log('overflow', p.n, of);
    await pg.screenshot({ path: `' + __dirname + '/posts/post-${String(p.n).padStart(2, '0')}.png` });
  }
  await b.close();
})();
