// HTML Element Browser – builds a two-pane browser from the GROUPS data in elements.js
const tree = document.getElementById("tree");
const detail = document.getElementById("detail");
const q = document.getElementById("q");
const hideOld = document.getElementById("hide-old");
const countEl = document.getElementById("count");

// Flatten the data into one array of objects
const items = [];
Object.entries(GROUPS).forEach(([group, rows]) => {
  rows.forEach(([tag, text, html, opts = {}]) =>
    items.push({ group, tag, text, html, codeOnly: !!opts.code, old: !!opts.old, draw: !!opts.draw }));
});

const escapeHTML = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
let visible = [];          // items that pass the current filter
let current = null;        // the selected item

// ---- Summary numbers
document.getElementById("s-total").textContent = items.length;
document.getElementById("s-groups").textContent = Object.keys(GROUPS).length;
document.getElementById("s-live").textContent = items.filter((i) => !i.codeOnly).length;
document.getElementById("s-old").textContent = items.filter((i) => i.old).length;
document.getElementById("total").textContent = items.length;

// ---- Left side: one collapsible <details> per category
function renderTree() {
  const term = q.value.trim().toLowerCase();
  tree.innerHTML = "";
  visible = [];
  Object.keys(GROUPS).forEach((group) => {
    const rows = items.filter((i) => i.group === group)
      .filter((i) => !(hideOld.checked && i.old))
      .filter((i) => !term || i.tag.includes(term) || i.text.toLowerCase().includes(term));
    if (!rows.length) return;
    const box = document.createElement("details");
    box.open = true;
    box.innerHTML = `<summary>${group} <span>${rows.length}</span></summary>`;
    const ul = document.createElement("ul");
    rows.forEach((item) => {
      visible.push(item);
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tag" + (item.old ? " is-old" : "") + (item === current ? " is-active" : "");
      b.textContent = `<${item.tag}>`;
      b.addEventListener("click", () => select(item));
      item.button = b;
      li.appendChild(b);
      ul.appendChild(li);
    });
    box.appendChild(ul);
    tree.appendChild(box);
  });
  countEl.textContent = `${visible.length} of ${items.length} elements`;
  if (!visible.length) tree.innerHTML = '<p class="empty">No element matches.</p>';
  if (visible.length && !visible.includes(current)) select(visible[0], false);
}

// ---- Right side: details of one element
function select(item, focus = true) {
  current = item;
  tree.querySelectorAll(".tag").forEach((b) => b.classList.remove("is-active"));
  if (item.button) {
    item.button.classList.add("is-active");
    item.button.scrollIntoView({ block: "nearest" });
  }
  const idx = items.indexOf(item) + 1;
  detail.innerHTML = `
    <p class="crumb">${item.group} <span>· #${idx} of ${items.length}</span></p>
    <h2><code>&lt;${item.tag}&gt;</code> ${item.old ? '<span class="badge-old">obsolete</span>' : ""}</h2>
    <p class="desc">${item.text}</p>
    <section class="pane">
      <h3>Live example</h3>
      <div class="preview"></div>
    </section>
    <section class="pane code">
      <h3>Code <button class="copy" type="button">Copy</button></h3>
      <pre><code>${escapeHTML(item.html)}</code></pre>
    </section>
    <div class="nav">
      <button type="button" data-step="-1">← Previous</button>
      <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/${/^h[1-6]$/.test(item.tag) ? "Heading_Elements" : item.tag}" target="_blank" rel="noopener">Read on MDN ↗</a>
      <button type="button" data-step="1">Next →</button>
    </div>`;

  const preview = detail.querySelector(".preview");
  if (item.codeOnly) {
    preview.innerHTML = `<em class="muted">${item.old ? "Obsolete – shown as code only." : "This element works in the page’s structure or needs extra files, so it is shown as code only."}</em>`;
  } else {
    preview.innerHTML = item.html;
    if (item.draw) drawCanvas(preview.querySelector("canvas"));
  }

  detail.querySelector(".copy").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(item.html); e.target.textContent = "Copied ✓"; }
    catch { e.target.textContent = "Select & copy"; }
    setTimeout(() => (e.target.textContent = "Copy"), 1800);
  });
  detail.querySelectorAll("[data-step]").forEach((b) =>
    b.addEventListener("click", () => step(Number(b.dataset.step))));
  history.replaceState(null, "", "#" + item.tag);
  if (focus && window.innerWidth < 860) detail.focus();
}

function step(dir) {
  if (!visible.length) return;
  const i = visible.indexOf(current);
  select(visible[(i + dir + visible.length) % visible.length], false);
}

// Small "uptime" chart for the <canvas> example
function drawCanvas(c) {
  if (!c) return;
  const ctx = c.getContext("2d");
  [18, 30, 24, 42, 36].forEach((v, i) => {
    ctx.fillStyle = i === 3 ? "#c18100" : "#db1866";
    ctx.fillRect(10 + i * 30, 50 - v, 20, v);
  });
}

// ---- Events
q.addEventListener("input", renderTree);
hideOld.addEventListener("change", renderTree);
document.getElementById("random").addEventListener("click", () => {
  if (visible.length) select(visible[Math.floor(Math.random() * visible.length)]);
});
document.addEventListener("keydown", (e) => {
  const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
  if (e.key === "/" && !typing) { e.preventDefault(); q.focus(); return; }
  if (typing && document.activeElement !== q) return;
  if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
  if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
});
// Demo forms should not reload the page when their buttons are clicked
detail.addEventListener("submit", (e) => {
  if (e.target.getAttribute("method") !== "dialog") e.preventDefault();
});

// Start with the tag from the address bar (e.g. #table) or the first one
const start = items.find((i) => i.tag === location.hash.slice(1));
current = start || null;
renderTree();
if (start) select(start, false);
