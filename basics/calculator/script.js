// Calculator – The Odin Project, JavaScript Basics (final project)

// ---- 1. The four maths functions + operate() ----
const add = (a, b) => a + b;
const subtract = (a, b) => a - b;
const multiply = (a, b) => a * b;
const divide = (a, b) => (b === 0 ? null : a / b); // null = cannot divide by zero

function operate(operator, a, b) {
  switch (operator) {
    case "+": return add(a, b);
    case "-": return subtract(a, b);
    case "*": return multiply(a, b);
    case "/": return divide(a, b);
    default: return null;
  }
}

const SYMBOL = { "+": "+", "-": "−", "*": "×", "/": "÷" };

// ---- 2. The calculator's state ----
let firstNumber = null;   // number before the operator
let operator = null;      // "+", "-", "*" or "/"
let current = "0";        // what is being typed now (a string)
let justEvaluated = false; // true right after "=" – a new digit starts fresh
let waitingForSecond = false; // true right after an operator was chosen

const currentEl = document.getElementById("current");
const historyEl = document.getElementById("historyLine");
const tapeEl = document.getElementById("tape");

// long decimals are rounded so they fit: 2 ÷ 3 → 0.66666667
function format(n) {
  if (!Number.isFinite(n)) return "Error";
  const rounded = Math.round(n * 1e8) / 1e8;
  const text = String(rounded);
  return text.length > 14 ? rounded.toExponential(6) : text;
}

// Extra for an IT student: show whole numbers in binary and hexadecimal
const basesEl = document.getElementById("bases");
function showBases() {
  const n = Number(current);
  if (!Number.isInteger(n) || Math.abs(n) > 2 ** 31) { basesEl.textContent = "BIN – · HEX – (whole numbers only)"; return; }
  const sign = n < 0 ? "-" : "";
  const bin = Math.abs(n).toString(2);
  basesEl.textContent = `BIN ${sign}${bin.length > 16 ? "…" + bin.slice(-16) : bin} · HEX ${sign}${Math.abs(n).toString(16).toUpperCase()}`;
}

function updateDisplay() {
  currentEl.textContent = current;
  showBases();
  currentEl.classList.toggle("long", current.length > 10);
  historyEl.innerHTML = firstNumber !== null && operator
    ? `${format(firstNumber)} ${SYMBOL[operator]}` : "&nbsp;";
}

// ---- 3. Button actions ----
function inputDigit(d) {
  if (justEvaluated || waitingForSecond) {
    current = d;                         // start a new number
    justEvaluated = false;
    waitingForSecond = false;
  } else {
    if (current.replace("-", "").replace(".", "").length >= 12) return; // limit length
    current = current === "0" ? d : current + d;
  }
  updateDisplay();
}

function inputDecimal() {
  if (justEvaluated || waitingForSecond) { current = "0."; justEvaluated = waitingForSecond = false; }
  else if (!current.includes(".")) current += ".";   // only one decimal point
  updateDisplay();
}

function chooseOperator(op) {
  if (operator && waitingForSecond) {   // two operators in a row → just switch
    operator = op;
    updateDisplay();
    return;
  }
  if (firstNumber !== null && operator) { // evaluate the pair first: 12 + 7 - …
    if (!evaluate(false)) return;
  }
  firstNumber = Number(current);
  operator = op;
  waitingForSecond = true;
  justEvaluated = false;
  updateDisplay();
}

// returns false if it failed (divide by zero)
function evaluate(fromEquals = true) {
  if (firstNumber === null || !operator || waitingForSecond) return true; // nothing to do
  const a = firstNumber, b = Number(current);
  const result = operate(operator, a, b);
  if (result === null) {
    clearAll();
    current = "Nice try – no ÷ 0 😅";
    justEvaluated = true;
    updateDisplay();
    return false;
  }
  addToTape(`${format(a)} ${SYMBOL[operator]} ${format(b)}`, format(result));
  current = format(result);
  firstNumber = null;
  operator = null;
  justEvaluated = fromEquals;
  updateDisplay();
  return true;
}

function clearAll() {
  firstNumber = null; operator = null; current = "0";
  justEvaluated = false; waitingForSecond = false;
  updateDisplay();
}

function backspace() {
  if (justEvaluated || waitingForSecond) return;
  current = current.length > 1 && !(current.length === 2 && current.startsWith("-")) ? current.slice(0, -1) : "0";
  updateDisplay();
}

function toggleSign() {
  if (current === "0" || isNaN(Number(current))) return;
  current = current.startsWith("-") ? current.slice(1) : "-" + current;
  if (waitingForSecond) waitingForSecond = false;
  updateDisplay();
}

// ---- 4. History tape (the "analyst" extra) ----
const tape = [];
function addToTape(expression, result) {
  tape.unshift({ expression, result });
  if (tape.length > 12) tape.pop();
  renderTape();
}
function renderTape() {
  tapeEl.textContent = "";
  if (!tape.length) {
    tapeEl.innerHTML = '<li class="none">Your calculations appear here. Click one to reuse the result.</li>';
    return;
  }
  tape.forEach(({ expression, result }) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = `<span>${expression} =</span><b>${result}</b>`;
    btn.addEventListener("click", () => { clearAll(); current = result; justEvaluated = true; updateDisplay(); });
    li.append(btn);
    tapeEl.append(li);
  });
}
document.getElementById("clearTape").addEventListener("click", () => { tape.length = 0; renderTape(); });

// ---- 5. Wire up the buttons (event delegation) ----
document.querySelector(".keys").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (current.startsWith("Nice try") && !b.dataset.action) clearAll();
  if (b.dataset.digit) inputDigit(b.dataset.digit);
  else if (b.dataset.op) chooseOperator(b.dataset.op);
  else ({ clear: clearAll, backspace, sign: toggleSign, decimal: inputDecimal, equals: () => evaluate(true) })[b.dataset.action]();
});

// ---- 6. Keyboard support (extra credit) ----
document.addEventListener("keydown", (e) => {
  const k = e.key;
  let handled = true;
  if (current.startsWith("Nice try")) clearAll();
  if (/^[0-9]$/.test(k)) inputDigit(k);
  else if (k === "." || k === ",") inputDecimal();
  else if (["+", "-", "*", "/"].includes(k)) chooseOperator(k);
  else if (k === "Enter" || k === "=") evaluate(true);
  else if (k === "Backspace") backspace();
  else if (k === "Escape" || k === "Delete") clearAll();
  else handled = false;
  if (handled) {
    e.preventDefault();
    const sel = /^[0-9]$/.test(k) ? `[data-digit="${k}"]` : ["+", "-", "*", "/"].includes(k) ? `[data-op="${k}"]` : null;
    const btn = sel && document.querySelector(sel);
    if (btn) { btn.classList.add("pressed"); setTimeout(() => btn.classList.remove("pressed"), 120); }
  }
});

updateDisplay();
