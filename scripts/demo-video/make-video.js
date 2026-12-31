// Builds the HomeHire demo videos from app screenshots (owner request 2026-12-31).
// Usage: node scripts/demo-video/make-video.js <screenshots dir> <output dir>
// Needs ffmpeg. Slides are 1920x1080: caption on the left, screenshot on the right.
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const [shots, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const SECS = 4.2, FADE = 0.6;

const VIDEOS = {
  "homehire-for-pros": { tag: "For pros", slides: [
    { title: "Win more jobs.<br>Run your business.", sub: "A quick look inside HomeHire for pros.", kind: "intro" },
    { img: "01-signup", title: "Sign up in minutes", sub: "Pick your plan, add your business name and you're in." },
    { img: "02-new-dashboard", title: "Your dashboard on day one", sub: "Simple steps walk you through setup." },
    { img: "13-job-board", title: "Real jobs near you", sub: "See the details and ZIP code before you bid." },
    { img: "14-bid", title: "Bid in seconds", sub: "Your price, the day and the time. Bids are sealed: other pros never see yours." },
    { img: "16-you-were-chosen", title: "You got picked!", sub: "You're alerted right away, on any page." },
    { img: "17-confirm", title: "Confirm the job", sub: "Lock it in with your arrival time." },
    { img: "18-booking-chat", title: "Chat with your customer", sub: "The chat opens once you confirm. The customer shares their address there." },
    { img: "20-finish", title: "Finish and get paid in one step", sub: "No HomeHire fee on cash, Venmo, Cash App or check." },
    { img: "21-done", title: "Receipt sent for you", sub: "Your customer gets a paid receipt in the chat automatically." },
    { title: "HomeHire Pro:<br>your whole business in one place", sub: "Use it with the marketplace, or on its own.", kind: "section" },
    { img: "03-dashboard", title: "Your business at a glance", sub: "Today's jobs, money coming in and what needs attention." },
    { img: "04-customers", title: "Every customer in one place", sub: "Contact info, addresses, notes and job history." },
    { img: "05-calendar", title: "Your week, planned", sub: "Schedule jobs and repeat visits." },
    { img: "10-team", title: "Bring your crew", sub: "Invite team members and assign jobs. They see only their own work." },
    { img: "09-estimate", title: "Estimates in a minute", sub: "Line items, tax and a link your customer can accept." },
    { img: "06-branding", title: "Your logo. Your signature.", sub: "Make every invoice and estimate look like your business." },
    { img: "08-invoice-customer", title: "Invoices that look professional", sub: "What your customer opens: your name, logo and signature." },
    { img: "08b-invoice-phone", title: "Looks great on their phone", sub: "Customers open invoices anywhere.", phone: true },
    { img: "11-payments", title: "Track every payment", sub: "Cash, Venmo, Cash App, check and card, all in one list." },
    { img: "12-reports", title: "Know your numbers", sub: "Revenue, jobs and who owes you, by date range." },
    { title: "Join HomeHire", sub: "homehire.us/for-providers", kind: "outro" },
  ] },
  "homehire-for-homeowners": { tag: "For homeowners", slides: [
    { title: "Get local pros<br>to bid on your job.", sub: "Free to post. No card needed.", kind: "intro" },
    { img: "h01-homepage", title: "Start at homehire.us", sub: "Pick the service you need." },
    { img: "h02-post-photos", title: "Show the job", sub: "Snap 2 or 3 photos so pros can price it right." },
    { img: "h03-post-describe", title: "Tell pros what you need", sub: "Tap what applies and describe the job." },
    { img: "h04-post-when", title: "Pick when", sub: "As soon as possible, this week or a set date." },
    { img: "h05-post-review", title: "Review and post", sub: "Pros only see your ZIP code. Your address and phone stay private." },
    { img: "h06-posted", title: "Bids come to you", sub: "No phone calls. No inbox full of sales pitches." },
    { img: "15-homeowner-bids", title: "Compare prices side by side", sub: "Sealed bids from local pros. Pick the one you like." },
    { img: "h07-bid-profile", title: "See who you're hiring", sub: "Tap a pro's picture for their reviews, badges and photos." },
    { img: "h08-waiting", title: "Choose with one tap", sub: "Your pro confirms within minutes." },
    { img: "19-homeowner-chat", title: "Chat once they confirm", sub: "Share your address only when you're ready." },
    { img: "h10-done", title: "Job done, receipt sent", sub: "You pay your pro after the work is done." },
    { title: "Post your first job free", sub: "homehire.us", kind: "outro" },
  ] },
};

const esc = (s) => s.replace(/&(?![a-z#0-9]+;)/g, "&amp;");
function slideHtml(v, s, img) {
  const center = s.kind;
  const shot = img ? (s.phone
    ? `<div class="phone"><img src="${img}"></div>`
    : `<div class="win"><div class="bar"><i></i><i></i><i></i><span>homehire.us</span></div><div class="vp"><img src="${img}"></div></div>`) : "";
  return `<!doctype html><html><head><style>
  *{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;overflow:hidden;font-family:Inter,system-ui,sans-serif;background:${s.kind === "outro" || s.kind === "intro" ? "#14213d" : s.kind === "section" ? "#f5c21b" : "#14213d"};color:${s.kind === "section" ? "#14213d" : "#fff"};position:relative}
  .logo{position:absolute;top:56px;left:80px;display:flex;align-items:center;gap:14px;font-weight:800;font-size:34px}
  .logo i{width:44px;height:44px;border-radius:12px;background:${s.kind === "section" ? "#14213d" : "#f5c21b"};display:inline-block}
  .tag{display:inline-block;background:${s.kind === "section" ? "#14213d" : "#f5c21b"};color:${s.kind === "section" ? "#fff" : "#14213d"};font-weight:800;font-size:24px;padding:10px 22px;border-radius:999px;margin-bottom:28px}
  .cap{position:absolute;left:80px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center}
  .cap h1{font-size:64px;line-height:1.05;font-weight:900;letter-spacing:-1.5px}
  .cap p{margin-top:24px;font-size:30px;line-height:1.35;color:#cfd6e6}
  .center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 160px}
  .center h1{font-size:${s.kind === "outro" ? 110 : 92}px;line-height:1.02;font-weight:900;letter-spacing:-2px}
  .center p{margin-top:34px;font-size:${s.kind === "outro" ? 52 : 40}px;font-weight:${s.kind === "outro" ? 800 : 500};color:${s.kind === "outro" ? "#f5c21b" : s.kind === "section" ? "#14213d" : "#cfd6e6"}}
  .win{position:absolute;right:70px;top:90px;width:1160px;height:900px;border-radius:22px;overflow:hidden;background:#fff;box-shadow:0 40px 100px rgba(0,0,0,.45)}
  .bar{height:46px;background:#e9edf5;display:flex;align-items:center;gap:9px;padding:0 18px}.bar i{width:13px;height:13px;border-radius:50%;background:#c3cad8}
  .bar span{margin-left:18px;background:#fff;border-radius:8px;padding:5px 16px;font-size:17px;color:#4f5a73}
  .vp{height:854px;overflow:hidden}.vp img{width:100%;display:block}
  .phone{position:absolute;right:330px;top:60px;width:440px;height:960px;border-radius:56px;background:#0b1326;padding:18px;box-shadow:0 40px 100px rgba(0,0,0,.45)}
  .phone img{width:100%;height:100%;object-fit:cover;object-position:top;border-radius:40px;display:block}
  .demo{position:absolute;right:70px;bottom:28px;font-size:18px;color:${s.kind === "section" ? "rgba(20,33,61,.6)" : "rgba(255,255,255,.55)"}}
  </style></head><body>
  ${center ? `<div class="logo"><i></i>HomeHire</div><div class="center"><span class="tag">${v.tag}</span><h1>${esc(s.title)}</h1><p>${esc(s.sub)}</p></div>`
    : `<div class="logo"><i></i>HomeHire</div><div class="cap"><span class="tag" style="align-self:flex-start">${v.tag}</span><h1>${esc(s.title)}</h1><p>${esc(s.sub)}</p></div>${shot}<div class="demo">Demo account shown</div>`}
  </body></html>`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const [name, v] of Object.entries(VIDEOS)) {
    const frames = [];
    for (const [i, s] of v.slides.entries()) {
      let img = null;
      if (s.img) {
        const f = path.join(shots, `${s.img}.png`);
        if (!fs.existsSync(f)) { console.warn("missing", s.img); continue; }
        img = "data:image/png;base64," + fs.readFileSync(f).toString("base64");
      }
      await page.setContent(slideHtml(v, s, img), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const fp = path.join(out, `${name}-${String(i).padStart(2, "0")}.png`);
      await page.screenshot({ path: fp });
      frames.push({ fp, secs: s.kind === "outro" ? 4.5 : s.kind ? 3.2 : SECS });
    }
    // ffmpeg: each slide as a still clip with a gentle zoom, joined with crossfades.
    const args = ["-y"];
    frames.forEach((f) => args.push("-i", f.fp)); // zoompan turns each still into a clip of d frames
    const parts = frames.map((f, i) => `[${i}:v]scale=3840:-1,zoompan=z='min(zoom+0.00025,1.04)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.round(f.secs * 30)}:s=1920x1080:fps=30,format=yuv420p,setsar=1[v${i}]`);
    let last = "v0", t = frames[0].secs;
    for (let i = 1; i < frames.length; i++) {
      const offset = (t - FADE).toFixed(2);
      parts.push(`[${last}][v${i}]xfade=transition=fade:duration=${FADE}:offset=${offset}[x${i}]`);
      last = `x${i}`; t = t - FADE + frames[i].secs;
    }
    args.push("-filter_complex", parts.join(";"), "-map", `[${last}]`, "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", path.join(out, `${name}.mp4`));
    execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "inherit"] });
    console.log("made", name, `${t.toFixed(1)}s`);
  }
  await browser.close();
})();
