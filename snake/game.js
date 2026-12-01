const canvas = document.querySelector("#board");
const context = canvas.getContext("2d");
const scoreDisplay = document.querySelector("#score");
const lengthDisplay = document.querySelector("#length");
const livesDisplay = document.querySelector("#lives");
const intervalInput = document.querySelector("#interval");
const intervalValue = document.querySelector("#interval-value");
const itemStatus = document.querySelector("#item-status");
const overlay = document.querySelector("#overlay");
const overlayKicker = overlay.querySelector(".overlay-kicker");
const overlayMessage = overlay.querySelector("p:not(.overlay-kicker)");
const startButton = document.querySelector("#start-button");
const pauseButton = document.querySelector("#pause-button");

const CELL_SIZE = 22;
const GRID_SIZE = canvas.width / CELL_SIZE;
const START_LENGTH = 5;
const START_LIVES = 3;
const STEP_DURATION = 125;
const ITEM_LIFETIME_MULTIPLIER = 2;
const MIN_SPAWN_INTERVAL_RATIO = 0.25;
const ITEM_TYPES = [
    { segments: 1, color: "#65e69b" },
    { segments: 2, color: "#48d9df" },
    { segments: 3, color: "#b69cff" },
    { segments: -1, color: "#ffbd5b" },
    { segments: -2, color: "#ff7b55" },
    { segments: -3, color: "#ff4d73" }
];
const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
};

let snake;
let direction;
let nextDirection;
let items;
let nextItemTypeIndex;
let score;
let lives;
let gameState = "ready";
let tickAccumulator = 0;
let untilNextItem = 0;
let lastFrame = 0;

function intervalMs() {
    return Number(intervalInput.value) * 1000;
}

function spawnIntervalMs() {
    const progression = score / 30;
    return Math.max(intervalMs() * MIN_SPAWN_INTERVAL_RATIO, intervalMs() / (1 + progression));
}

function randomSpawnDelayMs() {
    const center = spawnIntervalMs();
    return center * (0.5 + Math.random());
}

function resetGame() {
    snake = [
        { x: 12, y: 12 },
        { x: 11, y: 12 },
        { x: 10, y: 12 },
        { x: 9, y: 12 },
        { x: 8, y: 12 }
    ];
    direction = DIRECTIONS.right;
    nextDirection = direction;
    items = [];
    nextItemTypeIndex = 0;
    score = 0;
    lives = START_LIVES;
    tickAccumulator = 0;
    untilNextItem = randomSpawnDelayMs();
    updateStats();
    updateItemStatus();
}

function updateStats() {
    scoreDisplay.textContent = String(score);
    lengthDisplay.textContent = String(snake.length);
    livesDisplay.textContent = `${"♥ ".repeat(lives)}${"♡ ".repeat(START_LIVES - lives)}`.trim();
    livesDisplay.setAttribute("aria-label", `${lives} of ${START_LIVES} lives remaining`);
}

function updateItemStatus() {
    const seconds = Math.max(0, Math.ceil(untilNextItem / 1000));
    const nextExpiry = items.length
        ? Math.max(0, Math.ceil(Math.min(...items.map((item) => item.timeLeft)) / 1000))
        : null;
    itemStatus.textContent = items.length
        ? `${items.length} item${items.length === 1 ? "" : "s"} on the board; next expires in ${nextExpiry}s. Next spawn in ${seconds}s.`
        : `Next item in ${seconds}s.`;
}

function showOverlay(kicker, message, buttonText) {
    overlayKicker.textContent = kicker;
    overlayMessage.innerHTML = message;
    startButton.textContent = buttonText;
    overlay.hidden = false;
}

function beginGame() {
    resetGame();
    gameState = "playing";
    overlay.hidden = true;
    pauseButton.disabled = false;
    pauseButton.textContent = "Pause";
}

function pauseGame() {
    if (gameState === "playing") {
        gameState = "paused";
        pauseButton.textContent = "Resume";
        showOverlay("PAUSED", "Take a breather. Your item timer is paused too.", "Resume game");
    } else if (gameState === "paused") {
        gameState = "playing";
        overlay.hidden = true;
        pauseButton.textContent = "Pause";
    }
}

function endGame(message) {
    gameState = "over";
    pauseButton.disabled = true;
    showOverlay("GAME OVER", `${message}<br>Final score: ${score}`, "Play again");
}

function randomEmptyCell() {
    const available = [];
    for (let y = 0; y < GRID_SIZE; y += 1) {
        for (let x = 0; x < GRID_SIZE; x += 1) {
            const occupiedBySnake = snake.some((segment) => segment.x === x && segment.y === y);
            const occupiedByItem = items.some((item) => item.x === x && item.y === y);
            if (!occupiedBySnake && !occupiedByItem) {
                available.push({ x, y });
            }
        }
    }
    return available.length ? available[Math.floor(Math.random() * available.length)] : null;
}

function spawnItem() {
    const position = randomEmptyCell();
    if (!position) {
        if (snake.length === GRID_SIZE * GRID_SIZE) endGame("You filled the board!");
        return;
    }
    const itemType = ITEM_TYPES[nextItemTypeIndex];
    nextItemTypeIndex = (nextItemTypeIndex + 1) % ITEM_TYPES.length;
    items.push({
        ...position,
        ...itemType,
        timeLeft: intervalMs() * ITEM_LIFETIME_MULTIPLIER
    });
}

function setDirection(name) {
    const requested = DIRECTIONS[name];
    if (!requested || gameState !== "playing") return;
    if (requested.x === -nextDirection.x && requested.y === -nextDirection.y) return;
    nextDirection = requested;
}

function moveSnake() {
    direction = nextDirection;
    const head = {
        x: snake[0].x + direction.x,
        y: snake[0].y + direction.y
    };
    const eatingItem = items.find((item) => head.x === item.x && head.y === item.y);
    const growing = eatingItem && eatingItem.segments > 0;
    const bodyToCheck = growing ? snake : snake.slice(0, -1);

    if (
        head.x < 0 || head.x >= GRID_SIZE ||
        head.y < 0 || head.y >= GRID_SIZE ||
        bodyToCheck.some((segment) => segment.x === head.x && segment.y === head.y)
    ) {
        endGame("You hit the wall or yourself.");
        return;
    }

    snake.unshift(head);
    if (eatingItem) {
        if (eatingItem.segments > 0) {
            score += eatingItem.segments * 10;
            for (let segment = 1; segment < eatingItem.segments; segment += 1) {
                snake.push({ ...snake[snake.length - 1] });
            }
        } else {
            lives -= 1;
            const segmentsToRemove = Math.abs(eatingItem.segments);
            snake.splice(Math.max(1, snake.length - segmentsToRemove - 1), segmentsToRemove + 1);
            if (lives <= 0) {
                items = items.filter((item) => item !== eatingItem);
                updateStats();
                endGame("Too many hazards got you.");
                return;
            }
        }
        items = items.filter((item) => item !== eatingItem);
        updateStats();
    } else {
        snake.pop();
    }
}

function update(delta) {
    untilNextItem -= delta;
    items = items
        .map((item) => ({ ...item, timeLeft: item.timeLeft - delta }))
        .filter((item) => item.timeLeft > 0);

    if (untilNextItem <= 0) {
        untilNextItem = randomSpawnDelayMs();
        spawnItem();
    }

    tickAccumulator += delta;
    while (tickAccumulator >= STEP_DURATION && gameState === "playing") {
        tickAccumulator -= STEP_DURATION;
        moveSnake();
    }
    updateItemStatus();
}

function drawBoard() {
    context.fillStyle = "#0b1120";
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.strokeStyle = "rgb(117 139 180 / 8%)";
    context.lineWidth = 1;
    for (let line = 0; line <= GRID_SIZE; line += 1) {
        const offset = line * CELL_SIZE + 0.5;
        context.beginPath();
        context.moveTo(offset, 0);
        context.lineTo(offset, canvas.height);
        context.stroke();
        context.beginPath();
        context.moveTo(0, offset);
        context.lineTo(canvas.width, offset);
        context.stroke();
    }

    items.forEach((item) => {
        const centerX = item.x * CELL_SIZE + CELL_SIZE / 2;
        const centerY = item.y * CELL_SIZE + CELL_SIZE / 2;
        context.fillStyle = item.color;
        context.shadowColor = context.fillStyle;
        context.shadowBlur = 14;
        context.beginPath();
        context.arc(centerX, centerY, CELL_SIZE * 0.34, 0, Math.PI * 2);
        context.fill();
        context.shadowBlur = 0;
        context.fillStyle = "#101525";
        context.font = "bold 10px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(item.segments > 0 ? `+${item.segments}` : String(item.segments), centerX, centerY + 1);
    });

    snake.forEach((segment, index) => {
        const inset = index === 0 ? 2 : 3;
        context.fillStyle = index === 0 ? "#c4ffca" : "#58d875";
        context.shadowColor = index === 0 ? "#8dfc9b" : "transparent";
        context.shadowBlur = index === 0 ? 10 : 0;
        context.beginPath();
        context.roundRect(
            segment.x * CELL_SIZE + inset,
            segment.y * CELL_SIZE + inset,
            CELL_SIZE - inset * 2,
            CELL_SIZE - inset * 2,
            5
        );
        context.fill();
    });
    context.shadowBlur = 0;
}

function frame(timestamp) {
    const delta = Math.min(timestamp - lastFrame, 100);
    lastFrame = timestamp;
    if (gameState === "playing") update(delta);
    drawBoard();
    requestAnimationFrame(frame);
}

startButton.addEventListener("click", () => {
    if (gameState === "paused") {
        pauseGame();
    } else {
        beginGame();
    }
});

pauseButton.addEventListener("click", pauseGame);

intervalInput.addEventListener("input", () => {
    intervalValue.textContent = intervalInput.value;
    if (gameState === "playing") {
        untilNextItem = randomSpawnDelayMs();
        items.forEach((item) => {
            item.timeLeft = intervalMs() * ITEM_LIFETIME_MULTIPLIER;
        });
        updateItemStatus();
    }
});

document.addEventListener("keydown", (event) => {
    const keyDirections = {
        ArrowUp: "up",
        w: "up",
        W: "up",
        ArrowDown: "down",
        s: "down",
        S: "down",
        ArrowLeft: "left",
        a: "left",
        A: "left",
        ArrowRight: "right",
        d: "right",
        D: "right"
    };
    const name = keyDirections[event.key];
    if (name) {
        event.preventDefault();
        setDirection(name);
    } else if (event.key === " " && gameState !== "ready" && gameState !== "over") {
        event.preventDefault();
        pauseGame();
    }
});

document.querySelectorAll("[data-direction]").forEach((button) => {
    button.addEventListener("click", () => setDirection(button.dataset.direction));
});

resetGame();
lastFrame = performance.now();
requestAnimationFrame(frame);
