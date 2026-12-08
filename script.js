const gameboard = document.getElementById("gameboard");
const homeScreen = document.getElementById("home-screen");
const gameScreen = document.getElementById("game-screen");
const playNowButton = document.getElementById("play-now-button");
const howToPlayButton = document.getElementById("how-to-play-button");
const howToPlay = document.getElementById("how-to-play");
const closeHelpButton = document.getElementById("close-help-button");
const lastLink = document.getElementById("last-link");
const scoreDisplay = document.getElementById("score-display");
const timer = document.getElementById("timer");
const timerBar = document.getElementById("timer-bar");
const timerMessage = document.getElementById("timer-message");

const ROUND_DURATION = 20000;
const ANSWER_REVEAL_DURATION = 1000;
const ROUND_TRANSITION_DURATION = 1200;
const POINTS_PER_CORRECT_ANSWER = 100;
const POINTS_LOST_PER_INTERVAL = 15;
const POINTS_PER_INCORRECT_ANSWER = 5;
const SCORE_INTERVAL = 5000;
const rounds = [
    { answer: "potato", rightWord: "salad" },
    { answer: "dressing", rightWord: "table" },
    { answer: "top", rightWord: "gun" },
    { answer: "dog", rightWord: "bed" },
    { answer: "bugs", rightWord: "bunny" }
];

let currentRound = 0;
let score = 0;
let gameStarted = false;
let gameIsFinishing = false;
let isAdvancing = false;
let roundTimedOut = false;
let timerAnimation;
let hintTimeoutId;
let roundTimeoutId;
let countdownIntervalId;
let roundStartedAt;

playNowButton.addEventListener("click", () => {
    gameStarted = true;
    homeScreen.hidden = true;
    gameScreen.hidden = false;
    timer.hidden = false;
    enableGameControls();
    startRoundTimer();
    gameboard.querySelector('input[name="user-word"]').focus();
});

howToPlayButton.addEventListener("click", () => {
    howToPlay.hidden = false;
    howToPlayButton.setAttribute("aria-expanded", "true");
    closeHelpButton.focus();
});

closeHelpButton.addEventListener("click", () => {
    howToPlay.hidden = true;
    howToPlayButton.setAttribute("aria-expanded", "false");
    howToPlayButton.focus();
});

howToPlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        howToPlay.hidden = true;
        howToPlayButton.setAttribute("aria-expanded", "false");
        howToPlayButton.focus();
    }
});

gameboard.addEventListener("submit", async (event) => {
    if (!event.target.matches(".word-form")) {
        return;
    }

    event.preventDefault();
    if (!gameStarted || gameIsFinishing || isAdvancing) {
        return;
    }

    const wordInput = event.target.elements["user-word"];
    const inputBox = event.target.closest(".input-box");
    const round = rounds[currentRound];

    if (wordInput.value.trim().toLowerCase() !== round.answer) {
        score -= POINTS_PER_INCORRECT_ANSWER;
        updateScoreDisplay();
        inputBox.classList.remove("correct");
        inputBox.classList.add("incorrect");
        return;
    }

    const answerWasTimedOut = roundTimedOut;
    if (!answerWasTimedOut) {
        const elapsedIntervals = Math.floor((performance.now() - roundStartedAt) / SCORE_INTERVAL);
        score += Math.max(0, POINTS_PER_CORRECT_ANSWER - elapsedIntervals * POINTS_LOST_PER_INTERVAL);
        updateScoreDisplay();
    }
    inputBox.classList.remove("incorrect", "timed-out");
    inputBox.classList.add("correct");
    isAdvancing = true;
    if (!answerWasTimedOut) {
        stopRoundTimer();
    }
    timerMessage.hidden = true;
    timerMessage.textContent = "";
    wordInput.disabled = true;

    await new Promise((resolve) => window.setTimeout(resolve, ANSWER_REVEAL_DURATION));

    if (currentRound === rounds.length - 1) {
        if (answerWasTimedOut) {
            score /= 2;
            updateScoreDisplay();
            finishGame("lost");
        } else {
            finishGame("won");
        }
        return;
    }

    currentRound += 1;
    lastLink.hidden = currentRound !== rounds.length - 1;
    advanceRound(rounds[currentRound].rightWord);
    disableGameControls();
    await new Promise((resolve) => window.setTimeout(resolve, ROUND_TRANSITION_DURATION));
    roundTimedOut = false;
    enableGameControls();
    isAdvancing = false;
    startRoundTimer();
});

gameboard.addEventListener("input", (event) => {
    if (event.target.matches('input[name="user-word"]')) {
        event.target.closest(".input-box").classList.remove("incorrect", "correct");
    }
});

function advanceRound(nextRightWord) {
    const leftBox = gameboard.querySelector(".left-word");
    const inputBox = gameboard.querySelector(".input-box");
    const rightBox = gameboard.querySelector(".right-word");
    const previousRightPosition = rightBox.getBoundingClientRect();
    const boardRect = gameboard.getBoundingClientRect();

    inputBox.querySelectorAll("input, button").forEach((control) => {
        control.disabled = true;
    });
    slideOffscreen(leftBox, boardRect);
    slideOffscreen(inputBox, boardRect);

    rightBox.classList.remove("right-word");
    rightBox.classList.add("left-word");
    rightBox.setAttribute("aria-label", `Left word: ${rightBox.textContent}`);

    const newInputBox = createInputBox(currentRound + 1);
    const newRightBox = document.createElement("div");
    newRightBox.className = "game-box word-box right-word arriving";
    newRightBox.textContent = nextRightWord;
    newRightBox.setAttribute("aria-label", `Right word: ${nextRightWord}`);

    gameboard.append(newInputBox, newRightBox);
    prepareForArrival(newInputBox, boardRect);
    prepareForArrival(newRightBox, boardRect);

    const currentRightPosition = rightBox.getBoundingClientRect();
    rightBox.style.transition = "none";
    rightBox.style.transform = `translate(${previousRightPosition.left - currentRightPosition.left}px, ${previousRightPosition.top - currentRightPosition.top}px)`;
    rightBox.getBoundingClientRect();
    rightBox.style.transition = "";
    rightBox.style.transform = "";

    requestAnimationFrame(() => {
        newInputBox.classList.remove("arriving");
        newInputBox.style.transform = "";
        newRightBox.classList.remove("arriving");
        newRightBox.style.transform = "";
    });
}

function startRoundTimer() {
    stopRoundTimer();
    roundStartedAt = performance.now();
    timerMessage.hidden = true;
    timerMessage.textContent = "";
    timer.setAttribute("aria-valuenow", "20");

    timerAnimation = timerBar.animate(
        [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
        { duration: ROUND_DURATION, easing: "linear", fill: "forwards" }
    );

    let secondsRemaining = ROUND_DURATION / 1000;
    countdownIntervalId = window.setInterval(() => {
        secondsRemaining -= 1;
        timer.setAttribute("aria-valuenow", String(secondsRemaining));
        if (secondsRemaining <= 0) {
            window.clearInterval(countdownIntervalId);
            countdownIntervalId = undefined;
        }
    }, 1000);

    hintTimeoutId = window.setTimeout(() => {
        if (!gameIsFinishing) {
            timerMessage.textContent = "HINT:";
            timerMessage.hidden = false;
        }
    }, ROUND_DURATION / 2);
    roundTimeoutId = window.setTimeout(handleRoundTimeout, ROUND_DURATION);
}

function stopRoundTimer() {
    window.clearTimeout(hintTimeoutId);
    window.clearTimeout(roundTimeoutId);
    window.clearInterval(countdownIntervalId);
    hintTimeoutId = undefined;
    roundTimeoutId = undefined;
    countdownIntervalId = undefined;

    if (timerAnimation) {
        timerAnimation.cancel();
        timerAnimation = undefined;
    }

    timer.setAttribute("aria-valuenow", "20");
}

function handleRoundTimeout() {
    roundTimeoutId = undefined;
    window.clearTimeout(hintTimeoutId);
    hintTimeoutId = undefined;
    window.clearInterval(countdownIntervalId);
    countdownIntervalId = undefined;
    timer.setAttribute("aria-valuenow", "0");
    timerMessage.textContent = "Time's up! Enter the revealed word to continue.";
    timerMessage.hidden = false;
    roundTimedOut = true;
    const inputBox = gameboard.querySelector(".input-box");
    const wordInput = inputBox.querySelector('input[name="user-word"]');
    const answerReveal = inputBox.querySelector(".answer-reveal");
    answerReveal.textContent = rounds[currentRound].answer;
    answerReveal.hidden = false;
    inputBox.classList.remove("incorrect", "correct");
    inputBox.classList.add("answer-revealed", "timed-out");
    wordInput.disabled = false;
    wordInput.focus();
}

function finishGame(outcome) {
    gameIsFinishing = true;
    lastLink.hidden = true;
    timer.hidden = true;
    timerMessage.hidden = true;
    scoreDisplay.hidden = true;
    gameboard.setAttribute("aria-hidden", "true");
    disableGameControls();
    const message = outcome === "won" ? "You win!" : "Game Over";
    dissolveGameboard(() => showGameEnd(message, outcome));
}

function dissolveGameboard(onFinish) {
    const dissolve = gameboard.animate(
        [
            { opacity: 1, filter: "blur(0px)", transform: "scale(1)" },
            { opacity: 0, filter: "blur(12px)", transform: "scale(0.96)" }
        ],
        { duration: 700, easing: "ease", fill: "forwards" }
    );
    dissolve.onfinish = () => {
        dissolve.cancel();
        onFinish();
    };
}

function disableGameControls() {
    gameboard.querySelectorAll("input, button").forEach((control) => {
        control.disabled = true;
    });
}

function enableGameControls() {
    gameboard.querySelectorAll("input, button").forEach((control) => {
        control.disabled = false;
    });
}

function showGameEnd(message, outcome) {
    const endMessage = document.createElement("div");
    endMessage.className = "game-complete";
    endMessage.setAttribute("role", "status");
    const result = document.createElement("span");
    result.textContent = message;
    const finalScore = document.createElement("span");
    finalScore.className = "final-score";
    finalScore.textContent = `Final score: ${score}`;
    endMessage.append(result, finalScore);
    gameboard.replaceChildren(endMessage);
    gameboard.classList.add("game-over", outcome);
    gameboard.removeAttribute("aria-hidden");
}

function updateScoreDisplay() {
    scoreDisplay.textContent = `Score: ${score}`;
}

function slideOffscreen(box, boardRect) {
    const boxRect = box.getBoundingClientRect();
    const boardBottom = boardRect.top + gameboard.clientTop + gameboard.clientHeight;
    const downwardOffset = boardBottom - boxRect.top + boxRect.height;

    box.style.position = "absolute";
    box.style.gridRow = "auto";
    box.style.gridColumn = "auto";
    box.style.left = `${boxRect.left - boardRect.left - gameboard.clientLeft}px`;
    box.style.top = `${boxRect.top - boardRect.top - gameboard.clientTop}px`;
    box.style.width = `${boxRect.width}px`;
    box.style.height = `${boxRect.height}px`;
    box.style.boxSizing = "border-box";
    box.animate(
        [
            { transform: "translateY(0)", opacity: 1 },
            { transform: `translateY(${downwardOffset}px)`, opacity: 0 }
        ],
        { duration: ROUND_TRANSITION_DURATION, easing: "ease-in-out", fill: "forwards" }
    ).onfinish = () => box.remove();
}

function prepareForArrival(box, boardRect) {
    box.style.transition = "none";
    box.style.transform = "none";
    const boxRect = box.getBoundingClientRect();
    const boardTop = boardRect.top + gameboard.clientTop;
    box.style.transform = `translateY(${boardTop - boxRect.bottom}px)`;
    box.getBoundingClientRect();
    box.style.transition = "";
}

function createInputBox(roundNumber) {
    const box = document.createElement("div");
    box.className = "game-box input-box arriving";

    const form = document.createElement("form");
    form.className = "word-form";

    const input = document.createElement("input");
    input.id = `user-word-round-${roundNumber}`;
    input.name = "user-word";
    input.type = "text";
    input.setAttribute("aria-label", "Make the link");

    form.append(input);
    box.append(form);
    const answerReveal = document.createElement("span");
    answerReveal.className = "answer-reveal";
    answerReveal.setAttribute("aria-live", "polite");
    answerReveal.hidden = true;
    box.append(answerReveal);
    return box;
}

