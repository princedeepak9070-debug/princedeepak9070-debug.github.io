// Etch-a-Sketch – The Odin Project, JavaScript Basics
const board = document.getElementById("board");
const MAX_SIZE = 100;
let size = 16;
let mode = "ink";
let mirror = false;   // when true, the square on the other side is painted too

// Build size × size squares. Each square is (100 / size) % wide, so the
// board always keeps the same total size – the flexbox wraps them into rows.
function createGrid(n) {
  board.textContent = "";                     // remove the old squares
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < n * n; i++) {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.style.flexBasis = 100 / n + "%";
    cell.dataset.passes = "0";                // used by heat mode
    fragment.append(cell);
  }
  board.append(fragment);
  document.getElementById("sizeLabel").textContent = `${n} × ${n}`;
  document.getElementById("cellCount").textContent = (n * n).toLocaleString("en");
  updateCoverage();
}

const randomRgb = () => {
  const c = () => Math.floor(Math.random() * 256);
  return `rgb(${c()}, ${c()}, ${c()})`;
};

// heat scale: 0 → pale teal, 10 → dark amber/red (each pass adds 10 %)
function heatColour(passes) {
  const t = passes / 10;
  const from = [42, 127, 122];   // teal
  const to = [185, 71, 58];      // warm red
  const mix = from.map((f, i) => Math.round(f + (to[i] - f) * t));
  return `rgb(${mix.join(", ")})`;
}

function paint(cell) {
  if (mode === "ink") {
    cell.style.backgroundColor = "#301322";
    cell.style.opacity = 1;
  } else if (mode === "random") {
    cell.style.backgroundColor = randomRgb();
    cell.style.opacity = 1;
  } else if (mode === "heat") {
    // extra credit: every pass makes the square 10 % darker; full after 10 passes
    const passes = Math.min(10, Number(cell.dataset.passes) + 1);
    cell.dataset.passes = passes;
    cell.style.backgroundColor = heatColour(passes);
    cell.style.opacity = passes / 10;
  } else {
    cell.style.backgroundColor = "";
    cell.style.opacity = "";
    cell.dataset.passes = "0";
  }
  cell.classList.toggle("on", mode !== "erase");
}

let lastCell = null;
// event delegation: one listener on the board instead of one per square
// Mirror mode: find the square in the same row on the opposite side
function mirrorOf(cell) {
  const cells = board.children;
  const i = Array.prototype.indexOf.call(cells, cell);
  const row = Math.floor(i / size), col = i % size;
  return cells[row * size + (size - 1 - col)];
}
function paintWithMirror(cell) {
  paint(cell);
  const twin = mirror ? mirrorOf(cell) : null;
  if (twin && twin !== cell) paint(twin);
}

board.addEventListener("mouseover", (e) => {
  if (!e.target.classList.contains("cell")) return;
  paintWithMirror(e.target);
  updateCoverage();
});
// touch support for phones
board.addEventListener("touchmove", (e) => {
  const t = e.touches[0];
  const cell = document.elementFromPoint(t.clientX, t.clientY);
  if (cell && cell.classList.contains("cell") && cell !== lastCell) {
    lastCell = cell;
    paintWithMirror(cell);
    updateCoverage();
  }
  e.preventDefault();
}, { passive: false });

function updateCoverage() {
  const total = board.children.length;
  const on = board.querySelectorAll(".cell.on").length;
  document.getElementById("coverage").textContent = `Coloured: ${total ? Math.round((on / total) * 100) : 0} %`;
}

document.getElementById("sizeBtn").addEventListener("click", () => {
  const answer = prompt(`Squares per side? (1–${MAX_SIZE})`, size);
  if (answer === null) return;                // Cancel
  const n = Number(answer);
  if (!Number.isInteger(n) || n < 1 || n > MAX_SIZE) {
    alert(`Please type a whole number from 1 to ${MAX_SIZE}.`);
    return;
  }
  size = n;
  createGrid(size);
});

document.querySelectorAll('input[name="mode"]').forEach((r) =>
  r.addEventListener("change", () => (mode = r.value))
);
document.getElementById("mirrorToggle").addEventListener("change", (e) => {
  mirror = e.target.checked;
  board.classList.toggle("mirror", mirror);
});
document.getElementById("linesToggle").addEventListener("change", (e) => board.classList.toggle("lines", e.target.checked));
document.getElementById("clearBtn").addEventListener("click", () => createGrid(size));

createGrid(size);
