/* Tic Tac Toe – The Odin Project
   Lesson: Factory Functions and the Module Pattern
   Only five names are global: Gameboard, createPlayer, GameController, Bot, DisplayController.
   Everything else is private inside closures. Look for "ODIN:" comments. */

// ODIN: module pattern (IIFE) – there is only ONE board, so it runs once
const Gameboard = (() => {
  const board = Array(9).fill(""); // ODIN: private – not reachable from outside

  const getBoard = () => [...board]; // return a copy, so nobody can change the real board
  const placeMark = (index, mark) => {
    if (index < 0 || index > 8 || board[index] !== "") return false;
    board[index] = mark;
    return true;
  };
  const reset = () => board.fill("");
  const print = () => {
    const b = board.map((c) => c || "·");
    console.log(`\n ${b[0]} | ${b[1]} | ${b[2]}\n ${b[3]} | ${b[4]} | ${b[5]}\n ${b[6]} | ${b[7]} | ${b[8]}\n`);
  };
  return { getBoard, placeMark, reset, print };
})();

// ODIN: factory function – a normal function that returns an object (no `new`, no `this`)
function createPlayer(name, mark) {
  let wins = 0; // ODIN: private variable kept alive by a closure
  return {
    mark,
    getName: () => name,
    setName: (newName) => { name = newName.trim() || name; },
    getWins: () => wins,
    addWin: () => ++wins,
    resetWins: () => { wins = 0; },
  };
}

// ODIN: module pattern – game rules only, NO DOM code (so it also works in the console)
const GameController = (() => {
  const players = [createPlayer("Prince", "X"), createPlayer("Guest", "O")];
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const history = []; // finished rounds – the data for the match report
  let ties = 0;
  let current = 0;      // index of the player whose turn it is
  let starter = 0;      // players take turns starting a round
  let moves = 0;
  let result = null;    // null while playing, then { winner, line } or { tie: true }

  const getCurrentPlayer = () => players[current];
  const getPlayers = () => players;
  const getResult = () => result;
  const getTies = () => ties;
  const getHistory = () => history.map((r) => ({ ...r }));

  const findWinningLine = (b) => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]);

  function playRound(index) {
    if (result) return result;                                   // round already over
    if (!Gameboard.placeMark(index, getCurrentPlayer().mark)) return null; // taken / invalid
    moves++;
    const board = Gameboard.getBoard();
    const line = findWinningLine(board);
    if (line) {
      const winner = getCurrentPlayer();
      winner.addWin();
      result = { winner, line };
      history.push({ round: history.length + 1, result: `${winner.getName()} (${winner.mark}) won`, moves });
    } else if (board.every((c) => c !== "")) {
      ties++;
      result = { tie: true };
      history.push({ round: history.length + 1, result: "Tie", moves });
    } else {
      current = 1 - current;                                     // switch turns
    }
    if (result) Gameboard.print();
    return result;
  }

  function nextRound() {
    Gameboard.reset();
    starter = 1 - starter;  // the other player starts the next round
    current = starter;
    moves = 0;
    result = null;
  }

  function resetMatch() {
    players.forEach((p) => p.resetWins());
    history.length = 0;
    ties = 0;
    starter = 1;            // nextRound() flips this back to player X
    nextRound();
  }

  const setPlayerNames = (x, o) => { players[0].setName(x); players[1].setName(o); };

  return { playRound, nextRound, resetMatch, setPlayerNames, getCurrentPlayer, getPlayers, getResult, getTies, getHistory };
})();

// ODIN: module pattern – a simple computer player (pure logic, no DOM)
// Order of preference: win now → block the other player → centre → a corner → any square
const Bot = (() => {
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const free = (b) => b.map((v, i) => (v ? null : i)).filter((i) => i !== null);

  function finishingMove(b, mark) {
    for (const line of LINES) {
      const marks = line.map((i) => b[i]);
      if (marks.filter((m) => m === mark).length === 2 && marks.includes("")) return line[marks.indexOf("")];
    }
    return null;
  }

  function chooseMove(board, mark) {
    const other = mark === "X" ? "O" : "X";
    const win = finishingMove(board, mark);
    if (win !== null) return win;
    const block = finishingMove(board, other);
    if (block !== null) return block;
    if (!board[4]) return 4;
    const corners = [0, 2, 6, 8].filter((i) => !board[i]);
    const options = corners.length ? corners : free(board);
    return options[Math.floor(Math.random() * options.length)];
  }

  return { chooseMove };
})();

// ODIN: module pattern – the ONLY part that touches the page
const DisplayController = (() => {
  const boardEl = document.getElementById("board");
  const statusEl = document.getElementById("status");

  // build the 9 cells once
  for (let i = 0; i < 9; i++) {
    const cell = document.createElement("button");
    cell.className = "cell";
    cell.type = "button";
    cell.dataset.index = i;
    boardEl.append(cell);
  }
  const cells = [...boardEl.children];

  function render() {
    const board = Gameboard.getBoard();
    const result = GameController.getResult();
    cells.forEach((cell, i) => {
      cell.textContent = board[i];
      cell.className = "cell" + (board[i] ? " " + board[i].toLowerCase() : "");
      cell.disabled = Boolean(board[i]) || Boolean(result);
      cell.setAttribute("aria-label", `Square ${i + 1}: ${board[i] || "empty"}`);
    });
    if (result && result.line) result.line.forEach((i) => cells[i].classList.add("win"));

    const p = GameController.getCurrentPlayer();
    statusEl.textContent = !result ? `${p.getName()}'s turn (${p.mark})`
      : result.tie ? "It's a tie! Click Next round."
      : `${result.winner.getName()} wins this round! 🎉`;
    renderReport();
  }

  function renderReport() {
    const [x, o] = GameController.getPlayers();
    const ties = GameController.getTies();
    const history = GameController.getHistory();
    document.getElementById("labelX").textContent = x.getName() + " (X)";
    document.getElementById("labelO").textContent = o.getName() + " (O)";
    document.getElementById("scoreX").textContent = x.getWins();
    document.getElementById("scoreO").textContent = o.getWins();
    document.getElementById("scoreT").textContent = ties;

    const total = history.length;
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    document.getElementById("barX").style.width = pct(x.getWins()) + "%";
    document.getElementById("barT").style.width = pct(ties) + "%";
    document.getElementById("barO").style.width = pct(o.getWins()) + "%";
    document.getElementById("shareText").textContent = total
      ? `${total} round${total > 1 ? "s" : ""}: ${x.getName()} ${pct(x.getWins())} % · ties ${pct(ties)} % · ${o.getName()} ${pct(o.getWins())} %`
      : "No rounds played yet.";

    const body = document.getElementById("logBody");
    body.textContent = "";
    if (!total) {
      body.innerHTML = '<tr class="none"><td colspan="3">Finished rounds appear here.</td></tr>';
      return;
    }
    history.slice().reverse().forEach((r) => {
      const tr = document.createElement("tr");
      [r.round, r.result, r.moves].forEach((v) => { const td = document.createElement("td"); td.textContent = v; tr.append(td); });
      body.append(tr);
    });
  }

  const botBox = document.getElementById("botMode");
  const nameO = document.getElementById("nameO");
  let botTimer = null;

  // If the computer is on and it is O's turn, it moves after a short "thinking" pause
  function maybeBotMove() {
    clearTimeout(botTimer);
    boardEl.classList.remove("thinking");
    if (!botBox.checked || GameController.getResult()) return;
    const p = GameController.getCurrentPlayer();
    if (p.mark !== "O") return;
    boardEl.classList.add("thinking");
    statusEl.textContent = "The computer is thinking…";
    botTimer = setTimeout(() => {
      boardEl.classList.remove("thinking");
      GameController.playRound(Bot.chooseMove(Gameboard.getBoard(), "O"));
      render();
    }, 550);
  }

  function update() { render(); maybeBotMove(); }

  boardEl.addEventListener("click", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell) return;
    GameController.playRound(Number(cell.dataset.index));
    update();
  });
  document.getElementById("nextBtn").addEventListener("click", () => { GameController.nextRound(); update(); });
  document.getElementById("resetBtn").addEventListener("click", () => { GameController.resetMatch(); update(); });
  botBox.addEventListener("change", () => {
    nameO.value = botBox.checked ? "Computer" : "Guest";
    nameO.disabled = botBox.checked;
    GameController.setPlayerNames(document.getElementById("nameX").value, nameO.value);
    GameController.resetMatch();
    update();
  });
  document.getElementById("namesForm").addEventListener("submit", (e) => {
    e.preventDefault();
    GameController.setPlayerNames(document.getElementById("nameX").value, document.getElementById("nameO").value);
    render();
  });

  render();
  return { render };
})();
