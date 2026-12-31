// Joins the screen recordings from tests/e2e/demo-recording.spec.ts into the two demo videos
// (owner request 2026-12-31): one for pros, one for homeowners.
// Usage: node scripts/demo-video/make-recording.js <recordings dir> <output dir>
// Needs ffmpeg and ffprobe. Output: 1600x900 H.264 MP4s.
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const [rec, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(out, "work-"));
const trims = JSON.parse(fs.readFileSync(path.join(rec, "trims.json"), "utf8"));
const W = 1600, H = 900, FPS = 30, NAVY = "0x14213d";

const VIDEOS = {
  "homehire-for-pros": {
    tag: "For pros",
    intro: ["Win more jobs.<br>Run your business.", "Watch how it works on HomeHire."],
    outro: ["Join HomeHire", "homehire.us/for-providers"],
    clips: ["p01-signup", "p02-dashboard", "p03-bid", "p04-confirm", "p05-chat", "p06-finish",
      { card: ["HomeHire Pro", "Your whole business in one place. Use it with the marketplace or on its own."] },
      "p07-crm", "p08-branding", "p09-invoice", "p10-estimate", "p11-team", "p12-money"],
  },
  "homehire-for-homeowners": {
    tag: "For homeowners",
    intro: ["Get local pros<br>to bid on your job.", "Free to post. No card needed."],
    outro: ["Post your first job free", "homehire.us"],
    clips: ["h01-home", "h02-post", "h03-choose", "h04-chat", "h05-reply", "h06-done"],
  },
};

const card = (tag, title, sub, big) => `<!doctype html><html><head><style>
*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;background:#14213d;color:#fff;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 140px;position:relative}
.logo{position:absolute;top:48px;left:64px;display:flex;align-items:center;gap:12px;font-weight:800;font-size:30px}.logo i{width:38px;height:38px;border-radius:10px;background:#f5c21b;display:inline-block}
.tag{background:#f5c21b;color:#14213d;font-weight:800;font-size:22px;padding:9px 20px;border-radius:999px;margin-bottom:28px}
h1{font-size:${big ? 92 : 76}px;line-height:1.04;font-weight:900;letter-spacing:-2px}p{margin-top:28px;font-size:${big ? 46 : 34}px;font-weight:${big ? 800 : 500};color:${big ? "#f5c21b" : "#cfd6e6"}}
</style></head><body><div class="logo"><i></i>HomeHire</div><span class="tag">${tag}</span><h1>${title}</h1><p>${sub}</p></body></html>`;

const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["ignore", "ignore", "inherit"] });
const enc = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS)];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  let n = 0;
  const still = async (html, secs) => {
    const png = path.join(tmp, `card-${n}.png`), mp4 = path.join(tmp, `part-${n++}.mp4`);
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: png });
    ff(["-loop", "1", "-t", String(secs), "-i", png, "-vf", `fade=in:st=0:d=0.3,fade=out:st=${secs - 0.3}:d=0.3`, ...enc, mp4]);
    return mp4;
  };
  const recording = (name) => {
    const src = path.join(rec, `${name}.webm`), mp4 = path.join(tmp, `part-${n++}.mp4`);
    const start = Math.max(0, (trims[name] ?? 0) - 0.1);
    const dur = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]).toString()) - start;
    ff(["-ss", start.toFixed(2), "-i", src, "-vf", `fps=${FPS},scale=1440:900:flags=lanczos,pad=${W}:${H}:80:0:color=${NAVY},fade=in:st=0:d=0.25,fade=out:st=${(dur - 0.3).toFixed(2)}:d=0.3`, ...enc, mp4]);
    return mp4;
  };
  for (const [name, v] of Object.entries(VIDEOS)) {
    const parts = [await still(card(v.tag, ...v.intro), 3.2)];
    for (const c of v.clips) parts.push(typeof c === "string" ? recording(c) : await still(card(v.tag, ...c.card), 3));
    parts.push(await still(card(v.tag, ...v.outro, true), 4.5));
    const list = path.join(tmp, `${name}.txt`);
    fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
    const dest = path.join(out, `${name}.mp4`);
    ff(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", dest]);
    const secs = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", dest]).toString().trim();
    console.log("made", name, `${parseFloat(secs).toFixed(1)}s`);
  }
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})();
