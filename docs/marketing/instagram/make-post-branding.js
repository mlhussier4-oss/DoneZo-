// Instagram post: HomeHire Pro invoice branding (owner request 2026-12-30). Run: node make-post-branding.js
const { chromium } = require('playwright');
const fs = require('fs');
const sample = 'data:image/png;base64,' + fs.readFileSync(`${__dirname}/sample-logo.png`).toString('base64');
const html = `<!doctype html><html><head><style>
@import url('https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600&display=swap');
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:#14213d;font-family:Inter,system-ui,sans-serif;color:#fff;position:relative;overflow:hidden}
.tag{position:absolute;top:64px;left:72px;background:#f5c21b;color:#14213d;font-weight:800;font-size:28px;padding:12px 26px;border-radius:999px}
.brand{position:absolute;top:66px;right:72px;display:flex;align-items:center;gap:14px;font-weight:800;font-size:34px}
.brand i{width:46px;height:46px;border-radius:12px;background:#f5c21b;display:inline-block}
h1{position:absolute;top:170px;left:72px;right:72px;font-size:84px;line-height:1.02;font-weight:900;letter-spacing:-2px}
h1 span{color:#f5c21b}
.sub{position:absolute;top:448px;left:72px;right:72px;font-size:34px;line-height:1.35;color:#cfd6e6}
.card{position:absolute;top:560px;left:110px;right:110px;background:#fff;color:#14213d;border-radius:28px;padding:44px 48px;box-shadow:0 30px 80px rgba(0,0,0,.45);transform:rotate(-1.5deg)}
.row{display:flex;justify-content:space-between;align-items:flex-start}
.biz{display:flex;gap:20px;align-items:center}.biz img{width:92px;height:92px;border-radius:18px}
.biz b{display:block;font-size:34px}.biz small{font-size:22px;color:#6b7590}
.inv{text-align:right}.inv b{font-size:32px;display:block}.inv small{font-size:22px;color:#6b7590}
.lines{margin:34px 0 0;border-top:2px solid #e5e8f0;border-bottom:2px solid #e5e8f0;padding:20px 0;font-size:26px}
.lines div{display:flex;justify-content:space-between;padding:6px 0}.tot{font-weight:800;font-size:30px}
.foot{display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px}.paid{display:inline-block;background:#e3f5ea;color:#15803d;font-weight:800;font-size:24px;padding:8px 18px;border-radius:999px}
.sig{text-align:right}.sig p{font-family:'Dancing Script',cursive;font-size:64px;color:#14213d;border-bottom:2px solid #9aa3b8;padding:0 10px 4px}
.sig small{font-size:20px;color:#6b7590}
.note{position:absolute;top:1170px;left:72px;font-size:22px;color:#8f9bb6}
.cta{position:absolute;left:72px;right:72px;bottom:60px;display:flex;justify-content:space-between;align-items:center}
.cta b{background:#f5c21b;color:#14213d;font-size:32px;padding:18px 32px;border-radius:18px}.cta span{font-size:30px;font-weight:700}
</style></head><body>
<div class="tag">For pros · HomeHire Pro</div><div class="brand"><i></i>HomeHire</div>
<h1>Your logo.<br>Your name.<br><span>Your signature.</span></h1>
<div class="sub">Every invoice and estimate looks like it came from a real business, because it did.</div>
<div class="card">
 <div class="row"><div class="biz"><img src="${sample}"><div><b>Your Business Name</b><small>(512) 555-0100</small></div></div><div class="inv"><b>Invoice #1042</b><small>Dec 30, 2026</small></div></div>
 <div class="lines"><div><span>Weekly mow + edging</span><span>$65.00</span></div><div><span>Hedge trimming</span><span>$45.00</span></div><div class="tot"><span>Total</span><span>$110.00</span></div></div>
 <div class="foot"><span class="paid">✓ Paid</span><div class="sig"><p>Your Name</p><small>Your Name, Owner</small></div></div>
</div>
<div class="note">Sample invoice. Branding is included with HomeHire Pro and Priority.</div>
<div class="cta"><b>Included with HomeHire Pro</b><span>homehire.us/for-providers</span></div>
</body></html>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.setContent(html, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
  fs.mkdirSync(`${__dirname}/posts2`, { recursive: true });
  await p.screenshot({ path: `${__dirname}/posts2/post-46-pro-branding.png` }); await b.close(); console.log('ok');
})();
