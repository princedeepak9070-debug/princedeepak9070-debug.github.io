// Status Pulse – JavaScript only adds/removes classes and counts numbers.
// All the movement itself is done in CSS.
const dash = document.getElementById("dash");
const replayBtn = document.getElementById("replay");
const motionBtn = document.getElementById("motion");
const systemCalm = window.matchMedia("(prefers-reduced-motion: reduce)");

const isCalm = () => systemCalm.matches || document.body.classList.contains("calm");

function format(el, value) {
  const decimals = Number(el.dataset.decimals || 0);
  const text = value.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/,/g, " ");
  el.textContent = (el.dataset.prefix || "") + text + (el.dataset.suffix || "");
}

function countUp(el) {
  const target = Number(el.dataset.count);
  if (isCalm()) return format(el, target);
  const duration = 1400;
  const start = performance.now();
  function frame(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
    format(el, target * eased);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function play() {
  dash.classList.remove("play");
  void dash.offsetWidth; // force a reflow so the animations start again
  dash.classList.add("play");
  document.querySelectorAll("[data-count]").forEach(countUp);
}

replayBtn.addEventListener("click", play);
motionBtn.addEventListener("click", () => {
  const calm = document.body.classList.toggle("calm");
  motionBtn.setAttribute("aria-pressed", String(calm));
  motionBtn.textContent = calm ? "Motion is reduced" : "Reduce motion";
});

play();
