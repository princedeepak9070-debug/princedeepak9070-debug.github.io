// AI Digital Footprint & Privacy Risk Analyzer – working model (Prince Deepak)
// Runs fully in the browser. Nothing is saved: all data lives in memory and disappears with the tab.
import { readExif, metres, cleanCopy } from "./exif.js";
import { findByRules, mergeEntities, NER_LABEL } from "./pii.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DEMO_EMAIL = "demo.student@example.com", DEMO_USER = "demo_student_04", DEMO_PW = "sunshine123";

const state = { email: null, verified: false, code: null, usernames: [], findings: new Map(), photos: [], startScore: null };

/* ---------------- findings & score ---------------- */
// Points per kind of finding (from the project idea: leaked password 25, home location 20, phone 15 …)
const POINTS = { password: 25, breach: 5, gpsHome: 20, gps: 10, device: 2, phone: 15, address: 15, postcode: 5, birthdate: 10,
  "personal-code": 20, iban: 20, card: 20, email: 5, forgotten: 3, reuse: 4, ORG: 5, LOC: 3, PER: 2 };
const level = p => p >= 20 ? "high" : p >= 10 ? "medium" : "low";

function addFinding(f) {
  f.points = f.points ?? POINTS[f.kind] ?? 2; f.level = level(f.points); f.done = state.findings.get(f.id)?.done || false;
  state.findings.set(f.id, f); refresh();
}
function removeFindings(prefix) { for (const k of [...state.findings.keys()]) if (k.startsWith(prefix)) state.findings.delete(k); refresh(); }
function score(includeDone = false) {
  let keep = 1;
  for (const f of state.findings.values()) if (includeDone || !f.done) keep *= 1 - f.points / 100;
  return Math.round(100 * (1 - keep));
}
const riskLevel = s => s >= 60 ? "high risk" : s >= 30 ? "medium risk" : s > 0 ? "low risk" : "no risk found";

/* ---------------- advisor: explanation + fix for each finding ---------------- */
const ADVICE = {
  password: f => ({ why: `This password appears ${f.meta.count.toLocaleString("en")} times in known leaks. Attackers try leaked passwords on email, bank and social media accounts first.`,
    fix: "Change this password everywhere you use it, use a password manager for unique passwords, and turn on two-factor authentication (2FA) for your email first.", link: ["https://haveibeenpwned.com/Passwords", "About Pwned Passwords"] }),
  breach: f => ({ why: `${f.meta.site} was hacked in ${f.meta.year}. The leaked data (${f.meta.data}) can be used for phishing or for logging in with your old password.`,
    fix: `Change the password for ${f.meta.site} (or delete the account with a GDPR letter) and change it on every site where you used the same one.`, gdpr: f.meta.site }),
  forgotten: f => ({ why: `You still have an account on ${f.meta.site} that you do not use. Old accounts are often on old, less secure systems and keep your data for years.`,
    fix: `Log in to ${f.meta.site} and delete the account – or send a GDPR deletion letter if you cannot log in.`, gdpr: f.meta.site, link: [f.meta.url, "Open profile"] }),
  reuse: f => ({ why: `The username “${f.meta.user}” is the same on ${f.meta.n} sites, so anyone can connect all these profiles to one person.`,
    fix: "Use different usernames for private accounts, or make the profiles private." }),
  gpsHome: f => ({ why: `${f.meta.n} photos were taken at the same place (${f.meta.where}). If you post them, people can guess where you live, study or work.`,
    fix: "Download the clean copies (without GPS) in step 4 and use those. Turn off “Save location” in your phone's camera settings.", link: ["https://support.apple.com/en-us/102515", "iPhone: location services"] }),
  gps: f => ({ why: `The photo “${f.meta.name}” contains the exact GPS position where it was taken (${f.meta.where}).`,
    fix: "Use the clean copy from step 4 when you share it, and turn off location in the camera app." }),
  device: f => ({ why: "Your photos show the phone model and the exact time they were taken.", fix: "The clean copies in step 4 remove this too." }),
  phone: f => ({ why: `Your phone number (“${f.meta.value}”) is in a public text. It can be used for spam, scam calls, SIM-swap attacks and to find your other accounts.`,
    fix: "Remove the number from your bio and old posts. In the app settings, hide your number and turn off “find me by phone number”." }),
  address: f => ({ why: `A home address (“${f.meta.value}”) is written in a public post. Together with photos it shows exactly where you live.`,
    fix: "Delete or edit the post. Never write your street and house number in public posts." }),
  postcode: f => ({ why: `A post code (“${f.meta.value}”) narrows down where you live.`, fix: "Edit the post and remove the post code." }),
  birthdate: f => ({ why: `Your birth date (“${f.meta.value}”) is public. It is often a security question and helps criminals pretend to be you.`,
    fix: "Remove the birth date from your bio and set your birthday to “only me” in the app's settings." }),
  "personal-code": f => ({ why: "A personal identity code is public. It can be used for identity theft.", fix: "Delete the post right away and ask the platform to remove copies." }),
  iban: f => ({ why: "A bank account number is public.", fix: "Delete the post; watch your bank statements for strange payments." }),
  card: f => ({ why: "A payment card number is public.", fix: "Delete the post and block the card in your bank app now." }),
  email: f => ({ why: `An email address (“${f.meta.value}”) is written in a public text – it will receive spam and phishing.`,
    fix: "Remove it from public posts, or use a separate address for public contact." }),
  ORG: f => ({ why: `Your posts name “${f.meta.value}”. A school or workplace tells people where to find you during the day.`,
    fix: "Remove the name from public posts, or make old posts visible to friends only." }),
  LOC: f => ({ why: `Your posts name the place “${f.meta.value}”.`, fix: "Avoid naming exact places you visit often in public posts." }),
  PER: f => ({ why: `Your posts name another person, “${f.meta.value}”. Their privacy matters too.`, fix: "Ask before you tag or name friends in public posts." }),
};

/* ---------------- AI model (named entities) ---------------- */
const ai = { ready: false, failed: false, ner: null };
const files = new Map();
function setChip(state2, text) { const c = $("#aiChip"); c.classList.remove("ready", "off"); if (state2) c.classList.add(state2); $("#aiText").textContent = text; }
function progress(p) {
  if (p.status === "progress" && p.total) files.set(p.file, [p.loaded, p.total]);
  let a = 0, b = 0; files.forEach(([l, t]) => { a += l; b += t; }); if (!b) return;
  const pct = Math.round(100 * a / b);
  $("#aiBar").style.width = pct + "%"; $("#aiDetail").textContent = `Downloading the AI model: ${(a / 1e6).toFixed(0)} of ${(b / 1e6).toFixed(0)} MB (${pct} %)`;
  setChip(null, `AI: loading ${pct} %`);
}
async function initAI() {
  setChip(null, "AI: loading…");
  try {
    const T = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1");
    T.env.allowLocalModels = false;
    ai.ner = await T.pipeline("token-classification", "Xenova/bert-base-NER", { dtype: "q8", progress_callback: progress });
    ai.ready = true; $("#aiBar").style.width = "100%";
    $("#aiDetail").textContent = "Ready. bert-base-NER is running in this browser.";
    setChip("ready", "AI: ready (in browser)");
  } catch (e) {
    console.error(e); ai.failed = true;
    $("#aiDetail").textContent = "The AI model could not be loaded (no internet or an old browser). Text is checked with the fixed rules only.";
    setChip("off", "AI: offline – rules only");
  }
}
const waitAI = () => new Promise(r => { const t = setInterval(() => { if (ai.ready || ai.failed) { clearInterval(t); r(); } }, 200); });

/* ---------------- navigation ---------------- */
const VIEWS = ["start", "verify", "breaches", "usernames", "uploads", "report"];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "start";
  VIEWS.forEach(n => { $("#view-" + n).hidden = n !== v; });
  document.querySelectorAll(".steps a").forEach(a => { if (a.dataset.tab === v) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
  document.querySelectorAll(".locked").forEach(l => { l.hidden = state.verified; l.nextElementSibling?.classList.toggle("dim", !state.verified); });
  if (v === "report") renderReport();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); }

/* ---------------- 1. verify ---------------- */
$("#verifyForm").addEventListener("submit", e => {
  e.preventDefault();
  const email = e.target.email.value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $("#verifyErr").textContent = "Please type a valid email address."; return; }
  $("#verifyErr").textContent = "";
  state.email = email; state.code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
  $("#inboxCode").textContent = state.code; $("#inbox").hidden = false; $("#codeBox").hidden = false; $("#sendCode").textContent = "Send a new code";
  e.target.code.focus();
});
$("#checkCode").addEventListener("click", () => {
  const f = $("#verifyForm");
  if (f.code.value.trim() !== state.code) { $("#verifyErr").textContent = "The code is not correct. Look at the demo inbox."; return; }
  verified(state.email);
});
function verified(email) {
  state.email = email; state.verified = true;
  $("#verifyErr").textContent = ""; $("#verified").hidden = false; $("#verifiedEmail").textContent = email; $("#inbox").hidden = true; $("#codeBox").hidden = true;
  $("#brEmail").textContent = email; $("#gName").value ||= email === DEMO_EMAIL ? "Demo Student" : "";
  renderBreaches(); route();
}

/* ---------------- 2. breaches ---------------- */
const DEMO_BREACHES = [
  { site: "OldGameForum", year: 2019, data: "email, username, hashed password" },
  { site: "ShopExample", year: 2021, data: "email, name, phone number, delivery address" }];
function renderBreaches() {
  if (state.email === DEMO_EMAIL) DEMO_BREACHES.forEach(b => addFinding({ id: "breach:" + b.site, kind: "breach", title: `Email found in the ${b.site} breach (${b.year})`, evidence: b.data, meta: b, cat: "Breaches" }));
  const list = [...state.findings.values()].filter(f => f.kind === "breach");
  $("#breachList").innerHTML = list.length
    ? `<p class="note warn">Your email was found in <b>${list.length}</b> breach${list.length > 1 ? "es" : ""}.</p>` + list.map(f => `<div class="breach"><b>${esc(f.meta.site)}</b> <span class="badge">${esc(f.meta.year)}</span><p class="small">Leaked: ${esc(f.meta.data)}</p></div>`).join("")
    : `<p class="note ok">No breaches added for this email.</p>`;
}
$("#addBreach").addEventListener("submit", e => {
  e.preventDefault(); if (!state.verified) return toast("Confirm your email first.");
  const site = e.target.site.value.trim(), year = e.target.year.value.trim();
  if (!site) return;
  addFinding({ id: "breach:" + site, kind: "breach", title: `Email found in the ${site} breach${year ? ` (${year})` : ""}`, evidence: "added by you", meta: { site, year: year || "?", data: "see haveibeenpwned.com" }, cat: "Breaches" });
  e.target.reset(); renderBreaches();
});

async function sha1(text) {
  const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}
$("#demoPw").addEventListener("click", () => { $("#pwForm").pw.value = DEMO_PW; $("#pwForm").requestSubmit(); });
$("#pwForm").addEventListener("submit", async e => {
  e.preventDefault(); if (!state.verified) return toast("Confirm your email first.");
  const pw = e.target.pw.value; if (!pw) return;
  const hash = await sha1(pw), prefix = hash.slice(0, 5), suffix = hash.slice(5);
  e.target.pw.value = "";                                   // forget the password right away
  const box = $("#pwResult");
  box.innerHTML = `<p class="small">Sent to the API: <code>${prefix}</code> · kept on this computer: <code>${suffix.slice(0, 10)}…</code></p><p>Checking…</p>`;
  try {
    const r = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { headers: { "Add-Padding": "true" } });
    const lines = (await r.text()).split("\n");
    const hit = lines.map(l => l.trim().split(":")).find(([s, n]) => s === suffix && +n > 0);
    const count = hit ? +hit[1] : 0;
    box.innerHTML = `<p class="small">Sent to the API: <code>${prefix}</code> · answer: ${lines.length} hash endings · compared here: <code>${suffix.slice(0, 10)}…</code></p>` +
      (count ? `<p class="note bad">⚠ This password was found <b>${count.toLocaleString("en")}</b> times in data leaks. Do not use it anywhere.</p>`
        : `<p class="note ok">✓ Not found in known leaks. Still use it on one site only.</p>`);
    const id = "password:" + prefix;
    if (count) addFinding({ id, kind: "password", title: "A password you use is in leaked-password lists", evidence: `SHA-1 prefix ${prefix} · seen ${count.toLocaleString("en")} times`, meta: { count }, cat: "Breaches" });
  } catch {
    box.innerHTML = `<p class="note warn">Could not reach the Pwned Passwords API (offline?). Nothing was sent.</p>`;
  }
});

/* ---------------- 3. usernames ---------------- */
const SITES = [
  ["GitHub", "https://github.com/{}"], ["Reddit", "https://www.reddit.com/user/{}"], ["Instagram", "https://www.instagram.com/{}/"],
  ["TikTok", "https://www.tiktok.com/@{}"], ["X (Twitter)", "https://x.com/{}"], ["Pinterest", "https://www.pinterest.com/{}/"],
  ["Twitch", "https://www.twitch.tv/{}"], ["Steam", "https://steamcommunity.com/id/{}"], ["SoundCloud", "https://soundcloud.com/{}"],
  ["Medium", "https://medium.com/@{}"], ["Duolingo", "https://www.duolingo.com/profile/{}"], ["DeviantArt", "https://www.deviantart.com/{}"]];
const DEMO_FOUND = { GitHub: "active", Reddit: "active", Instagram: "active", TikTok: "active", "X (Twitter)": "active", Pinterest: "active", Steam: "active",
  SoundCloud: "last active 2017", DeviantArt: "last active 2016" };
$("#userForm").addEventListener("submit", e => {
  e.preventDefault(); if (!state.verified) return toast("Confirm your email first.");
  const u = e.target.u.value.trim().replace(/^@/, "");
  if (!/^[\w.-]{2,40}$/.test(u)) return toast("Usernames can have letters, numbers, dot, dash and underscore.");
  if (state.usernames.includes(u)) return;
  if (state.usernames.length >= 3) return toast("Maximum 3 usernames – only check your own.");
  state.usernames.push(u); e.target.reset(); $("#userCount").textContent = `${state.usernames.length} / 3 usernames`;
  renderUser(u);
});
function renderUser(u) {
  const demo = u === DEMO_USER;
  const box = document.createElement("div"); box.className = "card user"; box.dataset.user = u;
  box.innerHTML = `<div class="user-head"><h2>@${esc(u)}</h2><span class="small">${demo ? "demo results (made up)" : "open each link and mark what you find"}</span></div>
    <table class="sites"><thead><tr><th>Site</th><th>Profile</th><th>Result</th></tr></thead><tbody>${SITES.map(([s, t]) => {
      const url = t.replace("{}", encodeURIComponent(u)), d = DEMO_FOUND[s];
      const res = demo ? (d ? `<span class="badge ${d === "active" ? "" : "warn"}">${d === "active" ? "account found" : "found · " + d}</span>` : `<span class="small">no account</span>`)
        : `<label class="chk"><input type="checkbox" data-mine="${esc(s)}"> mine</label><label class="chk"><input type="checkbox" data-old="${esc(s)}"> forgotten</label>`;
      return `<tr><td>${s}</td><td><a href="${url}" target="_blank" rel="noopener noreferrer">${esc(url.replace(/^https:\/\/(www\.)?/, ""))}</a></td><td>${res}</td></tr>`;
    }).join("")}</tbody></table>`;
  $("#userResults").prepend(box);
  if (demo) {
    Object.entries(DEMO_FOUND).forEach(([s, d]) => { if (d !== "active") addForgotten(u, s); });
    addReuse(u, Object.keys(DEMO_FOUND).length);
  }
  box.addEventListener("change", () => {
    const mine = [...box.querySelectorAll("[data-mine]:checked")].map(x => x.dataset.mine);
    const old = [...box.querySelectorAll("[data-old]:checked")].map(x => x.dataset.old);
    removeFindings(`forgotten:${u}:`); old.forEach(s => addForgotten(u, s));
    removeFindings(`reuse:${u}`); const n = new Set([...mine, ...old]).size; if (n >= 3) addReuse(u, n);
  });
}
function addForgotten(u, s) {
  const url = SITES.find(x => x[0] === s)[1].replace("{}", u);
  addFinding({ id: `forgotten:${u}:${s}`, kind: "forgotten", title: `Forgotten account on ${s}`, evidence: `@${u}`, meta: { site: s, url }, cat: "Accounts" });
}
function addReuse(u, n) { addFinding({ id: `reuse:${u}`, kind: "reuse", title: `Same username on ${n} sites`, evidence: `@${u}`, meta: { user: u, n }, cat: "Accounts" }); }

/* ---------------- 4a. photos ---------------- */
$("#photoInput").addEventListener("change", e => handlePhotos([...e.target.files]));
const drop = $("#photoDrop");
["dragover", "dragenter"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove("over")));
drop.addEventListener("drop", e => { e.preventDefault(); handlePhotos([...e.dataTransfer.files].filter(f => /jpe?g$/i.test(f.name) || f.type === "image/jpeg")); });

async function handlePhotos(list) {
  if (!state.verified) return toast("Confirm your email first.");
  for (const file of list) {
    const ex = await readExif(file);
    state.photos.push({ file, ex, url: URL.createObjectURL(file) });
  }
  analysePhotos(); renderPhotos();
}
const fmt = g => `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)}`;
function analysePhotos() {
  removeFindings("gps"); removeFindings("device");
  const withGps = state.photos.filter(p => p.ex.gps);
  const groups = [];                                         // photos within 150 m of each other = the same place
  for (const p of withGps) { const g = groups.find(g => metres(g[0].ex.gps, p.ex.gps) < 150); g ? g.push(p) : groups.push([p]); }
  groups.forEach((g, i) => {
    const where = fmt(g[0].ex.gps);
    if (g.length >= 2) addFinding({ id: `gpsHome:${i}`, kind: "gpsHome", title: `${g.length} photos show the same place`, evidence: `GPS ${where} · ${g.map(p => p.file.name).join(", ")}`, meta: { n: g.length, where }, cat: "Photos" });
    else addFinding({ id: `gps:${i}`, kind: "gps", title: `GPS position in “${g[0].file.name}”`, evidence: `GPS ${where}`, meta: { name: g[0].file.name, where }, cat: "Photos" });
  });
  const dev = state.photos.filter(p => p.ex.model);
  if (dev.length) addFinding({ id: "device", kind: "device", title: "Phone model and time in photos", evidence: [...new Set(dev.map(p => p.ex.model))].join(", "), cat: "Photos" });
}
function renderPhotos() {
  $("#photoList").innerHTML = state.photos.map((p, i) => {
    const g = p.ex.gps;
    return `<div class="photo"><img src="${p.url}" alt="">
      <div><b>${esc(p.file.name)}</b>
      ${g ? `<p class="bad-t">📍 GPS ${fmt(g)} · <a href="https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=17/${g.lat}/${g.lon}" target="_blank" rel="noopener">show on map</a></p>` : `<p class="ok-t">No GPS position</p>`}
      <p class="small">${p.ex.model ? `Device: ${esc(p.ex.model.startsWith(p.ex.make) ? p.ex.model : (p.ex.make + " " + p.ex.model).trim())}` : p.ex.type === "jpeg" ? "No device data" : "Not a JPEG – not checked"}${p.ex.date ? ` · taken ${esc(p.ex.date)}` : ""}</p>
      ${p.ex.gps || p.ex.model ? `<button class="btn sm ghost" type="button" data-clean="${i}">Download clean copy</button>` : ""}</div></div>`;
  }).join("");
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-clean]"); if (!b) return;
  const p = state.photos[+b.dataset.clean]; const blob = await cleanCopy(p.file);
  const check = await readExif(new File([blob], "x.jpg"));
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = p.file.name.replace(/\.jpe?g$/i, "") + "_clean.jpg"; a.click();
  toast(check.gps || check.model ? "Clean copy saved" : "Clean copy saved – GPS and device data removed ✓");
});

/* ---------------- 4b. text ---------------- */
$("#textInput").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  let t = await f.text();
  if (/\.json$/i.test(f.name)) { try { t = flattenJson(JSON.parse(t)).join("\n"); } catch { /* use raw text */ } }
  if (/\.html?$/i.test(f.name)) t = new DOMParser().parseFromString(t, "text/html").body.innerText;
  $("#textArea").value = t; scanText();
});
function flattenJson(o, out = []) {
  if (o == null) return out;
  if (typeof o === "string") { if (o.trim()) out.push(o.trim()); return out; }
  if (Array.isArray(o)) { o.forEach(x => flattenJson(x, out)); return out; }
  if (typeof o === "object") { for (const [k, v] of Object.entries(o)) { if (v && typeof v === "object" && "value" in v && typeof v.value === "string") { if (v.value.trim()) out.push(`${k}: ${v.value}`); } else flattenJson(v, out); } }
  return out;
}
$("#scanText").addEventListener("click", () => scanText());
const OWN_FIELD = /^\s*(name|username|email)\s*:/i;
const lineAt = (text, i) => text.slice(text.lastIndexOf("\n", i - 1) + 1, (text.indexOf("\n", i) + 1 || text.length + 1) - 1);
async function scanText() {
  if (!state.verified) return toast("Confirm your email first.");
  const text = $("#textArea").value; if (!text.trim()) return;
  const box = $("#textResult"); box.innerHTML = `<p class="small">Scanning… ${ai.ready ? "" : ai.failed ? "(rules only)" : "(waiting for the AI model)"}</p>`;
  removeFindings("text:");
  const hits = findByRules(text).filter(h => !OWN_FIELD.test(lineAt(text, h.start)));
  await waitAI();
  const ents = [];
  if (ai.ready) {
    let base = 0;
    for (const line of text.split("\n")) {
      const lineStart = base; base += line.length + 1;
      if (!line.trim() || OWN_FIELD.test(line)) continue;   // the account's own name / username / email
      const toks = await ai.ner(line.slice(0, 1000));
      for (const en of mergeEntities(toks)) {
        let s = line.indexOf(en.word); if (s < 0) s = line.toLowerCase().indexOf(en.word.toLowerCase());
        if (s < 0) continue;
        let e = s + en.word.length;                            // grow to whole words ("Berz" + "ina")
        while (s > 0 && /[\p{L}\d]/u.test(line[s - 1])) s--;
        while (e < line.length && /[\p{L}\d]/u.test(line[e])) e++;
        const start = lineStart + s, end = lineStart + e;
        if (hits.some(h => start < h.end && end > h.start)) continue;
        ents.push({ ...en, word: text.slice(start, end), start, end });
      }
    }
  }
  // own account fields are not public findings
  const own = new Set([state.email?.toLowerCase(), "demo student"]);
  hits.filter(h => !own.has(h.value.toLowerCase())).forEach((h, i) =>
    addFinding({ id: `text:${h.kind}:${h.value}`, kind: h.kind, title: `${h.label} in your text`, evidence: `“${h.value}” · found by a rule`, meta: { value: h.value }, cat: "Posts & profile" }));
  const seen = new Set();
  ents.filter(en => !own.has(en.word.toLowerCase()) && ["PER", "ORG", "LOC"].includes(en.type)).forEach(en => {
    const key = en.type + en.word.toLowerCase(); if (seen.has(key)) return; seen.add(key);
    addFinding({ id: `text:${en.type}:${en.word}`, kind: en.type, title: `${NER_LABEL[en.type]} in your text`, evidence: `“${en.word}” · AI ${(en.score * 100).toFixed(0)} % sure`, meta: { value: en.word }, cat: "Posts & profile" });
  });
  // highlighted text
  const marks = [...hits.map(h => ({ ...h, cls: "rule", tip: h.label })), ...ents.filter(e => e.start >= 0).map(e => ({ ...e, cls: "ai", tip: NER_LABEL[e.type] + " (AI)" }))]
    .sort((a, b) => a.start - b.start).filter((m, i, arr) => !arr.slice(0, i).some(o => m.start < o.end));
  let html = "", pos = 0;
  for (const m of marks) { html += esc(text.slice(pos, m.start)) + `<mark class="${m.cls}" title="${esc(m.tip)}">${esc(text.slice(m.start, m.end))}<sup>${esc(m.tip)}</sup></mark>`; pos = m.end; }
  html += esc(text.slice(pos));
  box.innerHTML = `<p class="small">${hits.length} found by rules · ${ents.length} found by the AI model</p><div class="marked">${html}</div>`;
}

/* ---------------- 5. report ---------------- */
function refresh() {
  const s = score();
  $("#chipScore").textContent = state.findings.size ? s : "–";
  $("#scoreChip").className = "score-chip " + (s >= 60 ? "high" : s >= 30 ? "medium" : state.findings.size ? "low" : "");
  if (!$("#view-report").hidden) renderReport();
}
function renderReport() {
  const all = [...state.findings.values()].sort((a, b) => b.points - a.points);
  const now = score(), before = score(true);
  $("#gScore").textContent = now; $("#gLevel").textContent = riskLevel(now);
  const circ = 2 * Math.PI * 50; const gv = $("#gaugeVal");
  gv.style.strokeDasharray = circ; gv.style.strokeDashoffset = circ * (1 - now / 100);
  $("#gauge").className = "gauge " + (now >= 60 ? "high" : now >= 30 ? "medium" : "low");
  $("#gauge").setAttribute("aria-label", `Risk score ${now} of 100, ${riskLevel(now)}`);
  const open = all.filter(f => !f.done);
  $("#reportSummary").textContent = all.length
    ? `${all.length} findings: ${all.filter(f => f.level === "high").length} high, ${all.filter(f => f.level === "medium").length} medium, ${all.filter(f => f.level === "low").length} low.`
    : "Run the checks in steps 2–4 (or press “Try with demo data” on the start page) to see your findings.";
  $("#progressLine").innerHTML = all.length && before !== now ? `Before fixes: <b>${before}</b> → now: <b>${now}</b> (${all.length - open.length} of ${all.length} steps done)` : "";

  const cats = [...new Set(all.map(f => f.cat))];
  $("#findings").innerHTML = all.length ? cats.map(c => `<h3 class="cat">${esc(c)}</h3>` + all.filter(f => f.cat === c).map(f => {
    const a = ADVICE[f.kind]?.(f) || { why: "", fix: "" };
    return `<details class="finding ${f.level} ${f.done ? "done" : ""}"><summary><span class="lvl">${f.level}</span><span class="ft">${esc(f.title)}</span><b>+${f.points}</b></summary>
      <p class="small"><b>Evidence:</b> ${esc(f.evidence)}</p><p>${esc(a.why)}</p></details>`;
  }).join("")).join("") : `<div class="card empty">No findings yet.</div>`;

  $("#plan").innerHTML = all.length ? `<ol class="plan">${all.map(f => {
    const a = ADVICE[f.kind]?.(f) || { fix: "" };
    return `<li class="${f.done ? "done" : ""}"><label><input type="checkbox" data-done="${esc(f.id)}" ${f.done ? "checked" : ""}>
      <span><b>${esc(f.title)}</b><br>${esc(a.fix)}</span></label>
      <span class="plan-links">${a.link ? `<a href="${a.link[0]}" target="_blank" rel="noopener">${esc(a.link[1])} ↗</a>` : ""}${a.gdpr ? `<button type="button" class="link-btn" data-gdpr="${esc(a.gdpr)}">GDPR letter</button>` : ""}</span></li>`;
  }).join("")}</ol>` : `<div class="card empty">Your plan appears here.</div>`;
  letter();
}
document.addEventListener("change", e => {
  const c = e.target.closest("[data-done]"); if (!c) return;
  const f = state.findings.get(c.dataset.done); if (f) { f.done = c.checked; refresh(); renderReport(); }
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-gdpr]"); if (!b) return;
  $("#gCompany").value = b.dataset.gdpr; $("#gType").value = "17"; letter(); $("#gText").scrollIntoView({ behavior: "smooth", block: "center" });
});
function letter() {
  const co = $("#gCompany").value.trim() || "[company]", nm = $("#gName").value.trim() || "[your name]", em = state.email || "[your email]";
  const del = $("#gType").value === "17";
  $("#gText").value = `To: Data Protection Officer, ${co}
Subject: ${del ? "Request to erase my personal data (GDPR Article 17)" : "Request for a copy of my personal data (GDPR Article 15)"}

Hello,

I am writing to you as a data subject under the General Data Protection Regulation.
${del ? `Under Article 17, I ask you to delete my account and all personal data you hold about me without undue delay, and to confirm the deletion in writing.`
    : `Under Article 15, I ask you to confirm whether you process my personal data and to send me a copy of it, with the purposes, recipients and how long you keep it.`}

My account is linked to the email address: ${em}

Please reply within one month, as required by Article 12(3).

Kind regards,
${nm}`;
}
["#gCompany", "#gName", "#gType"].forEach(s => $(s).addEventListener("input", letter));
$("#gCopy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#gText").value); toast("Letter copied"); } catch { $("#gText").select(); } });

/* ---------------- demo ---------------- */
$("#demoBtn").addEventListener("click", async () => {
  const b = $("#demoBtn"); b.disabled = true; b.textContent = "Running the demo…";
  verified(DEMO_EMAIL);
  $("#pwForm").pw.value = DEMO_PW; $("#pwForm").requestSubmit();
  if (!state.usernames.includes(DEMO_USER)) { state.usernames.push(DEMO_USER); renderUser(DEMO_USER); $("#userCount").textContent = `${state.usernames.length} / 3 usernames`; }
  const names = ["park_sunday.jpg", "morning_coffee.jpg", "lake_trip.jpg"];
  const photos = await Promise.all(names.map(async n => new File([await (await fetch("samples/" + n)).blob()], n, { type: "image/jpeg" })));
  state.photos = []; await handlePhotos(photos);
  const ex = await (await fetch("samples/instagram_export_demo.json")).json();
  $("#textArea").value = flattenJson(ex).join("\n");
  await scanText();
  b.disabled = false; b.textContent = "Try with demo data";
  location.hash = "#report";
});

/* ---------------- start ---------------- */
route(); refresh(); initAI();
window.__pa = { state, score, findByRules, ai };
