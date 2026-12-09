// Rock Paper Scissors – console version (The Odin Project, JavaScript Basics)
// Open DevTools → Console, then click "Start" or type playGame().

// Step 1: the computer picks rock, paper or scissors at random
function getComputerChoice() {
  const n = Math.floor(Math.random() * 3); // 0, 1 or 2
  if (n === 0) return "rock";
  else if (n === 1) return "paper";
  else return "scissors";
}

// Step 2: ask the human; trim + lowercase so " ROCK " also works
function getHumanChoice() {
  const answer = prompt("Rock, paper or scissors?");
  if (answer === null) return null; // the player pressed Cancel
  return answer.trim().toLowerCase();
}

// Step 4: play 5 rounds and keep the score
function playGame() {
  let humanScore = 0;
  let computerScore = 0;

  // Step 3: one round. It is declared INSIDE playGame,
  // so it can change humanScore and computerScore (scope).
  function playRound(human, computer) {
    if (human === computer) {
      console.log(`Tie! You both chose ${human}.`);
    } else if (
      (human === "rock" && computer === "scissors") ||
      (human === "paper" && computer === "rock") ||
      (human === "scissors" && computer === "paper")
    ) {
      humanScore++;
      console.log(`You win! ${human} beats ${computer}.`);
    } else {
      computerScore++;
      console.log(`You lose! ${computer} beats ${human}.`);
    }
  }

  for (let round = 1; round <= 5; round++) {
    let human = getHumanChoice();
    if (human === null) { console.log("Game cancelled."); return; }
    while (!["rock", "paper", "scissors"].includes(human)) {
      human = getHumanChoice();
      if (human === null) { console.log("Game cancelled."); return; }
    }
    console.log(`Round ${round}:`);
    playRound(human, getComputerChoice());
    console.log(`Score – you ${humanScore} : ${computerScore} computer`);
  }

  if (humanScore > computerScore) console.log("🏆 You won the game!");
  else if (humanScore < computerScore) console.log("💻 The computer won the game.");
  else console.log("🤝 The game is a draw.");
}

document.getElementById("startBtn").addEventListener("click", playGame);
