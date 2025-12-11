// === Bubble Pop Game (fixed) ===
// Replaces your existing script.js
// Key fixes: requestAnimationFrame typo, pause/resume timing logic, drift expression, init call.

// ===== CONFIG / DOM REFERENCES =====
const LEVELS = {
    easy:   { label: 'Easy',   spawnInterval: 900, minDuration: 5000, maxDuration: 7000, timeLimit: 40 },
    medium: { label: 'Medium', spawnInterval: 650, minDuration: 4200, maxDuration: 5000, timeLimit: 28 },
    hard:   { label: 'Hard',   spawnInterval: 250, minDuration: 3000, maxDuration: 3400, timeLimit: 17 },
};

let gameArea = document.getElementById('game-area');
let startBtn = document.getElementById('start-btn');
let pauseBtn = document.getElementById('pause-btn');
let displayScore = document.getElementById('display-score');
let displayTime = document.getElementById('display-time');
let topScore = document.getElementById('top-score');
let topTime = document.getElementById('top-time');
let activeLevelLabel = document.getElementById('active-level');
let levelButtons = document.querySelectorAll('.level-btn');

let resultOverlay = document.getElementById('result-overlay');
let finalScoreEl = document.getElementById('final-score');
let homeBtn = document.getElementById('home-btn');
let replayBtn = document.getElementById('replay-btn');
let resultMessage = document.getElementById('result-message');

// ===== STATE =====
let selectedLevelKey = 'easy';
let score = 0;
let timeLeft = LEVELS[selectedLevelKey].timeLimit;
let spawnTimer = null;
let countdownInterval = null;
let running = false;
let paused = false;
let spawnTimeoutId = null;
let activeBubbles = new Set();

function rand(min, max) {
    return Math.random() * (max - min) + min;
}
function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
}
let colors = ['#FF5733', '#33FF57', '#3357FF', '#F333FF', '#33FFF5', '#F5FF33'];

// ===== LEVEL SELECTION =====
function setSelectecLevel(Key) { // kept original name to match your other calls
    selectedLevelKey = Key;
    levelButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.level === Key));
    let lvl = LEVELS[Key];
    activeLevelLabel.textContent = `Level: ${lvl.label}`;
    displayTime.textContent = lvl.timeLimit;
    topTime.textContent = lvl.timeLimit + 's';
}
levelButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const key = btn.dataset.level;
        if (running) stopGame();
        setSelectecLevel(key);
    });
});

// ===== START / PAUSE / STOP =====
startBtn.addEventListener('click', () => {
    if (running && !paused) {
        // restart
        stopGame();
        initializeAndStart();
        return;
    }
    if (!running) {
        initializeAndStart();
    } else if (paused) {
        resumeGame();
    }
});
pauseBtn.addEventListener('click', () => {
    if (!running) return;
    if (!paused) pauseGame();
    else resumeGame();
});
homeBtn.addEventListener('click', () => {
    resultOverlay.style.display = 'none';
    stopGame();
    //initializeAndStart();
});
replayBtn && replayBtn.addEventListener('click', () => {
    resultOverlay.style.display = 'none';
    stopGame();
    initializeAndStart();
});

function initializeAndStart() {
    // Reset
    score = 0;
    timeLeft = LEVELS[selectedLevelKey].timeLimit;
    updateScoreUI();
    updateTimeUI();

    topScore.textContent = score;
    topTime.textContent = timeLeft + 's';
    running = true;
    paused = false;
    startBtn.textContent = 'Restart';
    pauseBtn.textContent = 'Pause';

    // Clear leftover bubbles from previous runs
    activeBubbles.forEach(b => b.remove());
    activeBubbles.clear();

    startSpawning();  //creating bubbles
    startCountdown(); //begin the level timer that ticks down every second.
}

function stopGame() {
    running = false;
    paused = false;
    startBtn.textContent = 'Start Game';
    pauseBtn.textContent = 'Pause';
    if (spawnTimer) {
        clearInterval(spawnTimer);
        spawnTimer = null;
    }                                      //Clears global timers
    if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
    }
    if (spawnTimeoutId) {
        clearTimeout(spawnTimeoutId);
        spawnTimeoutId = null;
    }
    // remove all active bubbles
    activeBubbles.forEach(bubble => {
        if (bubble._driftId) clearInterval(bubble._driftId);
        if (bubble._removalTimeout) clearTimeout(bubble._removalTimeout);
        bubble.remove();
    });
    activeBubbles.clear();
    //To stop everything instantly and avoid timers continuing after leaving the game.
    // Also prevents duplicate timers when the game restarts.
}

function pauseGame() {
    if (!running || paused) return;
    paused = true;
    pauseBtn.textContent = 'Resume';

    // freeze each bubble (capture current transform & remaining time)
    activeBubbles.forEach(bubble => freezeBubble(bubble));

    if (spawnTimer) {
        clearInterval(spawnTimer);
        spawnTimer = null;
    }
     //Clears global spawn/timer handles (spawnTimer, countdownInterval, spawnTimeoutId)
    //  to stop new bubbles and the countdown.
    if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
    }
    if (spawnTimeoutId) {
        clearTimeout(spawnTimeoutId);
        spawnTimeoutId = null;
    }
}

function resumeGame() {
    if (!running || !paused) return;
    paused = false;
    pauseBtn.textContent = 'Pause';
    // resume bubbles
    activeBubbles.forEach(bubble => resumeBubble(bubble));
    startSpawning();
    startCountdown();
}

// ===== TIMER / SPAWNING =====
function startCountdown() {
    displayTime.textContent = timeLeft;
    topTime.textContent = timeLeft + 's';
    countdownInterval = setInterval(() => {
        if (!running || paused) return;
        timeLeft--;
        updateTimeUI();
        if (timeLeft <= 0) {
            clearInterval(countdownInterval);
            countdownInterval = null;
            endGame();
        }
    }, 1000);
}

function updateTimeUI() {
    displayTime.textContent = timeLeft;
    topTime.textContent = timeLeft + 's';
}

function startSpawning() {
    //Begin creating bubbles at the frequency
    //  defined by the current level.
    const cfg = LEVELS[selectedLevelKey];
    // spawn repeatedly
    spawnTimer = setInterval(() => {
        if (!running || paused) return;
        spawnBubble(); //create a new bubble.
    }, cfg.spawnInterval);

    // small initial delayed spawn
    spawnTimeoutId = setTimeout(() => {
        if (running && !paused) spawnBubble();
    }, 120);
}

// ===== SPAWN / POP LOGIC =====
function spawnBubble() {
    const cfg = LEVELS[selectedLevelKey];
    const bubble = document.createElement('div');
    bubble.className = 'bubble';

    const size = randInt(30, 80);
    bubble.style.width = size + 'px';
    bubble.style.height = size + 'px';
    const color = colors[randInt(0, colors.length - 1)];
    bubble.style.backgroundColor = color;
    bubble.style.border = '1px solid rgba(255, 255, 255, 0.35)';

    bubble.dataset.color = color;

    // Position inside game area
    const gameRect = gameArea.getBoundingClientRect(); //predefined method
    const padding = 10;
    const minX = padding;
    const maxX = gameRect.width - size - padding;
    const x = rand(minX, Math.max(minX, maxX));
    bubble.style.left = x + 'px';

    // duration for floating upward (depending on level)
    const duration = rand(cfg.minDuration, cfg.maxDuration);
    bubble.style.transition = `transform ${duration}ms linear, opacity 300ms`;

    // points (smaller bubble -> more points maybe)
    const points = Math.max(1, Math.floor((80 - size) / 10) + 1);
    bubble.dataset.points = points;

    // append and track
    gameArea.appendChild(bubble);
    activeBubbles.add(bubble);

    // ensure transform is applied on next frame so transition animates
    requestAnimationFrame(() => {
        // travel upward: negative translateY to move outside top
        const travel = -(gameRect.height + size + 80);
        // set initial transform to 0 if not set (so concatenation is reliable)
        // we will only set translateY here; drift may append translateX
        bubble.style.transform = `translateY(${travel}px)`;
        //move the bubble upward off-screen.
    });

    // schedule removal after animation + small buffer
    const removeTimeout = setTimeout(() => { //(cleanup when it floats off).
        if (activeBubbles.has(bubble)) {
            activeBubbles.delete(bubble);
            // clear drift interval if any
            if (bubble._driftId) {
                clearInterval(bubble._driftId);
            }
            bubble.remove();
        }
    }, duration + 100);          //Removes Bubble When It Reaches Top
    bubble._removalTimeout = removeTimeout;
    bubble._startTime = performance.now(); //This records the exact moment the bubble started moving.
    bubble._duration = duration;
    //used later for pause/resume calculations.

    // click handler
    bubble.addEventListener('click', onBubbleClicked);

    // small horizontal drift
    addTinyDrift(bubble);
}

//=================
function createColorBurst(bubble) {
    try {
        const particleCount = 50;
        const spread = rand(60, 140);
        const duration = 820;

        // bounding rects (bubble must be in DOM)
        const rect = bubble.getBoundingClientRect(); //This gets the position and size of the bubble on the screen
        const containerRect = gameArea.getBoundingClientRect();//This gets the position and size of the game are
        //console.log('containerRect:', containerRect);
        //console.log('bubble rect:', rect);
        // center in game-area coordinates
        const cx = rect.left - containerRect.left + rect.width/ 2;
        const cy = rect.top - containerRect.top + rect.height/ 2;
        
        
        //const cy = rect.bottom - containerRect.top + rect.height / 2;

        // color detection: prefer dataset.color (set at spawn), then computed style, then red fallback
        let color = (bubble.dataset && bubble.dataset.color) || '';
        if (!color) {
            const cs = window.getComputedStyle(bubble);
            color = cs.backgroundColor || '';
            if ((!color || color === 'rgba(0, 0, 0, 0)' || color === 'transparent') && cs.backgroundImage) {
                const bg = cs.backgroundImage;
                const hexMatch = bg.match(/#([0-9a-f]{3,6})/i);
                if (hexMatch) color = '#' + hexMatch[1];
                else {
                    const rgbMatch = bg.match(/rgba?\([^\)]+\)/i);
                    if (rgbMatch) color = rgbMatch[0];
                }
            }
        }
        if (!color) color = '#ff4f4f'; // final fallback = red

        // create particles
        for (let i = 0; i < particleCount; i++) {
            const p = document.createElement('div');
            p.className = 'burst-particle';
            const s = Math.round(rand(20, 30));
            p.style.width = s + 'px';
            p.style.height = s + 'px';
            

            // position at center (relative to gameArea)
            p.style.left = (cx - s / 2) + 'px';
            
            p.style.top = ((cy - s) /2) + 'px';
            //p.style.top = (cy - s / 2) + 'px';
            //p.style.top = '50%';
            p.style.background = color;
            //p.style.boxShadow = `0 0 12px 4px ${color}`;
            p.style.filter = 'saturate(140%)';
            p.style.opacity = '1';
            gameArea.appendChild(p);

            // random direction & distance (full circle)
            const angle = rand(0, Math.PI * 2);
            const distance = rand(spread * 0.25, spread);
            const tx = Math.cos(angle) * distance;
            const ty = Math.sin(angle) * distance;

            // small stagger
            const delay = Math.round(rand(0, 60));
            setTimeout(() => {
                requestAnimationFrame(() => {
                    p.style.transitionDuration = duration + 'ms';
                    p.style.transform = `translate(${tx}px, ${ty}px) scale(${rand(0.6, 1.15)})`;
                    p.style.opacity = '0';
                });
            }, delay);

            // cleanup
            setTimeout(() => { try { p.remove(); } catch(e) {} }, duration + delay + 60);
        }
    } catch (err) {
        console.error('createColorBurst error', err);
    }
}

//=================






function onBubbleClicked(e) {
    const bubble = e.currentTarget;
    if (!running || paused) return;
    if (bubble.classList.contains('pop')) return;
    bubble.classList.add('pop');
    bubble.style.pointerEvents = 'none';
    createColorBurst(bubble);
    const points = parseInt(bubble.dataset.points || '1', 10);
    score += points;
    updateScoreUI();
    showPointsPopup(bubble, points);

    // cleanup after pop animation
    setTimeout(() => {
        activeBubbles.delete(bubble);
        if (bubble._removalTimeout) {
            clearTimeout(bubble._removalTimeout);
            bubble._removalTimeout = null;
        }
        if (bubble._driftId) {
            clearInterval(bubble._driftId);
        }
        bubble.remove();
    }, 260);
}

function updateScoreUI() {
    displayScore.textContent = score;
    topScore.textContent = score;
}

// ===== tiny popup =====
function showPointsPopup(bubble, points) {
    const rect = bubble.getBoundingClientRect();
    const containerRect = gameArea.getBoundingClientRect();
    const popup = document.createElement('div');
    popup.textContent = `+${points}`;
    popup.style.position = 'absolute';
    popup.style.left = (rect.left - containerRect.left + rect.width / 2) + 'px';
    popup.style.top = (rect.top  - containerRect.top) + 'px';
    popup.style.transform = 'translate(-50%, -100%)';
    popup.style.fontWeight = 'bold';
    popup.style.color = '#01393b';
    popup.style.backgroundColor = 'rgba(255, 255, 255, 0.9)';
    popup.style.padding = '2px 6px';
    popup.style.borderRadius = '12px';
    popup.style.opacity = '1';
    popup.style.transition = 'transform 800ms ease-out, opacity 800ms ease-out';
    gameArea.appendChild(popup);

    requestAnimationFrame(() => {
        popup.style.transform = 'translate(-50%, -200%)';
        popup.style.opacity = '0';
    }); //next frame so the popup animates up and fades out.

    setTimeout(() => popup.remove(), 1000);
}

// ===== end game =====
function endGame() {
    running = false;
    if (spawnTimer) { clearInterval(spawnTimer); spawnTimer = null; }
    if (countdownInterval) { clearInterval(countdownInterval); countdownInterval = null; }
    if (spawnTimeoutId) { clearTimeout(spawnTimeoutId); spawnTimeoutId = null; }

    // cleanup timers on bubbles
    activeBubbles.forEach(bubble => {
        if (bubble._driftId) clearInterval(bubble._driftId);
        if (bubble._removalTimeout) clearTimeout(bubble._removalTimeout);
    });

    // show results
    finalScoreEl.textContent = score;
    if (score >= 100) resultMessage.textContent = "Awesome! Great job!";
    else if (score >= 10 && score < 100) resultMessage.textContent = "Nice try! Here's your score";
    else resultMessage.textContent = "Keep Practicing! You can do better!";
    resultOverlay.style.display = 'flex';
    startBtn.textContent = 'Start Game';
    pauseBtn.textContent = 'Pause';

    // remove any remaining bubbles with a pop
    activeBubbles.forEach(bubble => {
        bubble.classList.add('pop');
        setTimeout(() => bubble.remove(), 260);
    });
    activeBubbles.clear();
}

// ===== pause/resume helpers =====
function freezeBubble(bubble) {
    try {
        const style = window.getComputedStyle(bubble);
        const transform = style.transform;
        let translateX = 0, translateY = 0;
        if (transform && transform !== 'none') {
            // matrix(a, b, c, d, tx, ty) OR matrix3d(..., tx, ty)
            const values = transform.match(/matrix.*\((.+)\)/)[1].split(',').map(v => parseFloat(v));
            // 2D matrix: tx is values[4], ty is values[5]
            if (values.length >= 6) {
                translateX = values[4] || 0;
                translateY = values[5] || 0;
            }
        }
        // store frozen values
        bubble._frozenTransform = { translateX, translateY };

        // remove transition so visual position locks
        bubble.style.transition = 'none';
        bubble.style.transform = `translate(${translateX}px, ${translateY}px)`;

        // clear removal timer and compute remaining time
        if (bubble._removalTimeout) {
            clearTimeout(bubble._removalTimeout);
            bubble._removalTimeout = null;
        }
        if (!bubble._startTime || !bubble._duration) {
            // nothing to compute
            bubble._remaining = 0;
            return;
        }
        const elapsed = performance.now() - bubble._startTime;
        bubble._remaining = Math.max(0, bubble._duration - elapsed);
    } catch (err) {
        console.error('Error freezing bubble:', err);
    }
}

function resumeBubble(bubble) {
    try {
        // if no remaining time -> remove
        if (!bubble._remaining || bubble._remaining <= 0) {
            activeBubbles.delete(bubble);
            if (bubble._driftId) clearInterval(bubble._driftId);
            bubble.remove();
            return;
        }

        // restore transition with remaining duration
        bubble.style.transition = `transform ${bubble._remaining}ms linear, opacity 300ms`;

        // compute the final travel distance (same as spawnBubble)
        const gameRect = gameArea.getBoundingClientRect();
        const size = parseFloat(bubble.style.width) || 40;
        const travel = -(gameRect.height + size + 80);

        // if there was a frozen translateX, preserve it
        const tx = bubble._frozenTransform ? bubble._frozenTransform.translateX : 0;
        bubble.style.transform = `translate(${tx}px, ${travel}px)`; // animate to full travelY

        // re-schedule removal
        const removeTimeout = setTimeout(() => {
            if (activeBubbles.has(bubble)) {
                activeBubbles.delete(bubble);
                if (bubble._driftId) clearInterval(bubble._driftId);
                bubble.remove();
            }
        }, bubble._remaining + 100);

        bubble._removalTimeout = removeTimeout;
        bubble._startTime = performance.now();
        bubble._duration = bubble._remaining;
    } catch (err) {
        console.error('Error resuming bubble:', err);
    }
}

// ===== drift (horizontal wiggle) =====
function addTinyDrift(bubble) {
    // small drift magnitude and interval
    const driftAmount = rand(6, 16); // px
    const baseInterval = rand(900, 2000);

    // use an interval that nudges translateX back and forth
    let direction = Math.random() < 0.5 ? -1 : 1;
    const id = setInterval(() => {
        if (!running || paused) return;
        // try to append a small translateX while preserving existing translateY;
        // reading computed transform is costly; simpler: toggle small translateX offsets relative to current
        // Append another translateX won't break because CSS will combine them visually.
        bubble.style.transform = (bubble.style.transform || '') + ` translateX(${direction * driftAmount}px)`;
        direction *= -1;
    }, baseInterval);

    bubble._driftId = id;
}

// ===== keyboard shortcuts =====
window.addEventListener('keydown', (event) => {
    if (event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        if (running) {
            if (paused) resumeGame();
            else pauseGame();
        } else {
            initializeAndStart();
        }
    } else if (event.key.toLowerCase() === 'r') {
        stopGame();
        initializeAndStart();
    }else if (event.key.toLowerCase() === 's') {
        resultOverlay.style.display = '';
        stopGame();
        //initializeAndStart();
    }else if (event.key.toLowerCase() === 'p') {
        if (paused) {
        resumeGame();
    } else {
        pauseGame();
    }
    }
    

});

// ===== initialize default level UI =====
setSelectecLevel('easy'); 
