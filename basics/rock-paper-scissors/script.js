// Rock Paper Scissors – button version ("Revisiting Rock Paper Scissors" lesson)

const CHOICES = ["rock", "paper", "scissors"];
const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" }; // key beats value
const ICON = { rock: "✊", paper: "✋", scissors: "✌️" };
const WIN_SCORE = 3;

let humanScore = 0;
let computerScore = 0;
let ties = 0;
let streak = 0;      // wins in a row (a loss resets it, a tie does not)
let bestStreak = 0;
const history = [];                                   // every round, for the stats panel
const choiceCount = { rock: 0, paper: 0, scissors: 0 };

const $ = (id) => document.getElementById(id);
const moveButtons = document.querySelectorAll(".moves button");

function getComputerChoice() {
  return CHOICES[Math.floor(Math.random() * CHOICES.length)];
}

// returns "win", "lose" or "tie" from the human's point of view
function getResult(human, computer) {
  if (human === computer) return "tie";
  return BEATS[human] === computer ? "win" : "lose";
}

function playRound(human) {
  const computer = getComputerChoice();
  const result = getResult(human, computer);
  if (result === "win") { humanScore++; streak++; bestStreak = Math.max(bestStreak, streak); }
  else if (result === "lose") { computerScore++; streak = 0; }
  else ties++;

  choiceCount[human]++;
  history.push({ human, computer, result });

  const text = {
    win: `You win! ${human} beats ${computer}.`,
    lose: `You lose! ${computer} beats ${human}.`,
    tie: `Tie – you both picked ${human}.`,
  }[result];
  $("message").textContent = `${ICON[human]} vs ${ICON[computer]}  ${text}`;
  $("message").className = "message " + result;

  if (humanScore === WIN_SCORE || computerScore === WIN_SCORE) endGame();
  render();
}

function endGame() {
  const won = humanScore === WIN_SCORE;
  $("message").textContent = won ? `🏆 You reached ${WIN_SCORE} first – you win the game!` : `💻 The computer reached ${WIN_SCORE} first.`;
  $("message").className = "message " + (won ? "win" : "lose");
  moveButtons.forEach((b) => (b.disabled = true));
  $("againBtn").hidden = false;
}

function render() {
  $("humanScore").textContent = humanScore;
  $("computerScore").textContent = computerScore;

  // stats
  const rounds = history.length;
  const decided = rounds - ties;
  $("statRounds").textContent = rounds;
  $("statTies").textContent = ties;
  $("statStreak").textContent = streak;
  $("streakLabel").textContent = bestStreak ? `Streak · best ${bestStreak}` : "Win streak";
  $("statRate").textContent = decided ? Math.round((humanScore / decided) * 100) + " %" : "–";

  const bars = $("choiceBars");
  bars.textContent = "";
  for (const choice of CHOICES) {
    const pct = rounds ? Math.round((choiceCount[choice] / rounds) * 100) : 0;
    const row = document.createElement("div");
    row.className = "bar";
    row.innerHTML = `<span>${ICON[choice]} ${choice}</span><div class="track"><i style="width:${pct}%"></i></div><b>${choiceCount[choice]}</b>`;
    bars.append(row);
  }

  const log = $("log");
  log.textContent = "";
  if (!rounds) { log.innerHTML = '<li class="none">No rounds yet.</li>'; return; }
  history.slice(-6).reverse().forEach((r, i) => {
    const li = document.createElement("li");
    li.className = r.result;
    li.textContent = `Round ${rounds - i}: ${ICON[r.human]} vs ${ICON[r.computer]} – ${r.result}`;
    log.append(li);
  });
}

function resetGame() {
  humanScore = computerScore = ties = streak = 0;
  history.length = 0;
  for (const c of CHOICES) choiceCount[c] = 0;
  moveButtons.forEach((b) => (b.disabled = false));
  $("againBtn").hidden = true;
  $("message").textContent = "Pick your move to start.";
  $("message").className = "message";
  render();
}

// one listener per button; data-choice says which move it is
moveButtons.forEach((btn) => btn.addEventListener("click", () => playRound(btn.dataset.choice)));
$("againBtn").addEventListener("click", resetGame);
render();
