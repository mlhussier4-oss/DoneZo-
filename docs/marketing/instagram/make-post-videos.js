// Instagram video posts for the demo videos (owner request 2026-12-31). 1080x1350 (4:5).
// Run: node docs/marketing/instagram/make-post-videos.js  (needs ffmpeg)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const dir = __dirname, vids = path.join(dir, '../video'), out = path.join(dir, 'posts2');
const POSTS = [
  { n: 47, src: 'homehire-for-pros.mp4', tag: 'For pros', head: 'Watch a job go from<br><span>bid to paid.</span>', sub: 'Plus invoices with your logo, your crew and your numbers.', cta: 'Join HomeHire', url: 'homehire.us/for-providers' },
  { n: 48, src: 'homehire-for-homeowners.mp4', tag: 'For homeowners', head: 'Post a job.<br><span>Pros bid. You pick.</span>', sub: 'See how it works in about a minute.', cta: 'Post a job free', url: 'homehire.us' },
];
// The frame: headline above, a window for the recording (1000x625 at 40,430), call to action below.
const frame = (p) => `<!doctype html><html><head><style>
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:transparent;font-family:Inter,system-ui,sans-serif;color:#fff;position:relative;overflow:hidden}
.bg{position:absolute;inset:0;background:#14213d;clip-path:polygon(0 0,100% 0,100% 100%,0 100%,0 430px,40px 430px,40px 1055px,1040px 1055px,1040px 430px,0 430px)}
.tag{position:absolute;top:60px;left:60px;background:#f5c21b;color:#14213d;font-weight:800;font-size:28px;padding:12px 26px;border-radius:999px}
.brand{position:absolute;top:62px;right:60px;display:flex;align-items:center;gap:14px;font-weight:800;font-size:34px}.brand i{width:46px;height:46px;border-radius:12px;background:#f5c21b}
h1{position:absolute;top:150px;left:60px;right:60px;font-size:74px;line-height:1.02;font-weight:900;letter-spacing:-2px}h1 span{color:#f5c21b}
.sub{position:absolute;top:340px;left:60px;right:60px;font-size:30px;color:#cfd6e6}
.ring{position:absolute;left:36px;top:426px;width:1008px;height:633px;border:4px solid #f5c21b;border-radius:6px}
.live{position:absolute;top:1080px;left:60px;font-size:22px;color:#8f9bb6}
.cta{position:absolute;left:60px;right:60px;bottom:64px;display:flex;justify-content:space-between;align-items:center}
.cta b{background:#f5c21b;color:#14213d;font-size:34px;padding:18px 32px;border-radius:18px}.cta span{font-size:30px;font-weight:700}
</style></head><body><div class="bg"></div><div class="ring"></div>
<div class="tag">${p.tag}</div><div class="brand"><i></i>HomeHire</div>
<h1>${p.head}</h1><div class="sub">${p.sub}</div>
<div class="live">Real app, demo account</div>
<div class="cta"><b>${p.cta}</b><span>${p.url}</span></div></body></html>`;
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const p of POSTS) {
    const png = path.join(out, `post-${p.n}-frame.png`);
    await pg.setContent(frame(p), { waitUntil: 'load' }); await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: png, omitBackground: true });
    const mp4 = path.join(out, `post-${p.n}-video.mp4`);
    // Recording area of the source is 1440x900 at x=80; scale it into the 1000x625 window.
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(vids, p.src), '-i', png, '-filter_complex',
      `color=c=0x14213d:s=1080x1350:r=30[bg];[0:v]crop=1440:900:80:0,scale=1000:625:flags=lanczos[v];[bg][v]overlay=40:430:shortest=1[a];[a][1:v]overlay=0:0,format=yuv420p[o]`,
      '-map', '[o]', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', p.n === 47 ? '75' : '45', '-i', mp4, '-frames:v', '1', path.join(out, `post-${p.n}-cover.png`)]);
    console.log('made post', p.n);
  }
  await b.close();
})();
