(() => {
  "use strict";
  const CAPACITY = 4;
  const PALETTE = ["#ff7b91","#ffb45f","#f5d56a","#69c9a5","#63b9e8","#8d83ed","#d18bdc","#e58c70","#7c9bdc"];
  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  let level = 1, tubes = [], initialBoard = [], selected = null, history = [], moves = 0;
  let seconds = 0, timerId = null, started = false, won = false, soundOn = false, audioContext = null;

  const clone = (value) => value.map(tube => [...tube]);
  const formatTime = (value) => String(Math.floor(value / 60)).padStart(2,"0") + ":" + String(value % 60).padStart(2,"0");
  const storage = {
    get(key, fallback) { try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
  };

  function startTimer() {
    if (timerId || won) return;
    timerId = setInterval(() => { seconds++; $("timer").textContent = formatTime(seconds); }, 1000);
  }
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
  function beep(frequency = 520) {
    if (!soundOn) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = "sine"; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.045, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + .11);
      oscillator.connect(gain); gain.connect(audioContext.destination);
      oscillator.start(); oscillator.stop(audioContext.currentTime + .12);
    } catch {}
  }

  function makePuzzle() {
    const colourCount = Math.min(3 + Math.floor((level - 1) / 2), 9);
    const pool = [];
    for (let colour = 0; colour < colourCount; colour++) for (let n = 0; n < CAPACITY; n++) pool.push(colour);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const result = [];
    for (let i = 0; i < colourCount; i++) result.push(pool.slice(i * CAPACITY, (i + 1) * CAPACITY));
    result.push([], []);
    // Avoid an already-solved opening layout.
    if (result.slice(0, colourCount).every(tube => tube.every(colour => colour === tube[0]))) return makePuzzle();
    return result;
  }

  function newGame(nextLevel = false) {
    if (nextLevel) level++;
    stopTimer(); seconds = 0; moves = 0; started = false; won = false;
    tubes = makePuzzle(); initialBoard = clone(tubes); selected = null; history = [];
    $("levelNumber").textContent = level;
    $("timer").textContent = "00:00"; $("moveCount").textContent = "0";
    $("gameMessage").textContent = "Choose a tube, then choose where its top colour should go.";
    $("progressFill").style.width = "0%";
    $("winModal").hidden = true;
    $("undoButton").disabled = true;
    render();
  }

  function isSolved() {
    return tubes.every(tube => tube.length === 0 || (tube.length === CAPACITY && tube.every(colour => colour === tube[0])));
  }

  function render() {
    boardEl.innerHTML = "";
    tubes.forEach((tube, index) => {
      const wrap = document.createElement("div"); wrap.className = "tube-wrap";
      const button = document.createElement("button");
      button.type = "button"; button.className = "tube" + (selected === index ? " selected" : "");
      button.setAttribute("aria-label", "Tube " + (index + 1) + ", " + tube.length + " of 4 balls" + (selected === index ? ", selected" : ""));
      button.addEventListener("click", () => tapTube(index));
      tube.forEach((colour, ballIndex) => {
        const ball = document.createElement("span"); ball.className = "ball";
        ball.style.setProperty("--ball", PALETTE[colour]);
        ball.style.animationDelay = (ballIndex * 18) + "ms";
        button.appendChild(ball);
      });
      const number = document.createElement("span"); number.className = "tube-index"; number.textContent = String(index + 1).padStart(2,"0");
      wrap.append(button, number); boardEl.appendChild(wrap);
    });
    $("undoButton").disabled = history.length === 0 || won;
    $("moveCount").textContent = moves;
    const completed = tubes.filter(tube => tube.length === CAPACITY && tube.every(colour => colour === tube[0])).length;
    const total = tubes.length - 2;
    $("progressFill").style.width = Math.min(100, completed / total * 100) + "%";
  }

  function tapTube(index) {
    if (won) return;
    const target = tubes[index];
    if (selected === null) {
      if (!target.length) { $("gameMessage").textContent = "Choose a tube that has a ball first."; return; }
      selected = index; startTimer(); $("gameMessage").textContent = "Now choose an empty tube or one with the same top colour."; beep(480); render(); return;
    }
    if (selected === index) { selected = null; $("gameMessage").textContent = "Selection cleared. Choose a tube."; render(); return; }
    const source = tubes[selected];
    if (!source.length) { selected = null; render(); return; }
    const colour = source[source.length - 1];
    if (target.length >= CAPACITY || (target.length && target[target.length - 1] !== colour)) {
      if (target.length) { selected = index; $("gameMessage").textContent = "That tube has a different colour on top. Try another."; }
      else { $("gameMessage").textContent = "That tube is full. Try another."; }
      render(); return;
    }
    history.push({board:clone(tubes), moves});
    let amount = 0;
    while (source.length && source[source.length - 1] === colour && target.length < CAPACITY) {
      target.push(source.pop()); amount++;
    }
    moves++; selected = null; started = true; $("gameMessage").textContent = amount > 1 ? "Nice move — " + amount + " matching balls moved together." : "Good move. Keep sorting!";
    beep(620); render();
    if (isSolved()) finish();
  }

  function finish() {
    won = true; stopTimer(); $("gameMessage").textContent = "All colours sorted. Lovely work!";
    $("finalMoves").textContent = moves; $("finalTime").textContent = formatTime(seconds);
    const bestKey = "colour-sort-best-" + level;
    const previous = storage.get(bestKey, null);
    if (!previous || seconds < previous.seconds || (seconds === previous.seconds && moves < previous.moves)) storage.set(bestKey, {seconds, moves});
    const best = storage.get(bestKey, null);
    $("bestScore").textContent = best ? "Best: " + formatTime(best.seconds) : "Best: —";
    $("winModal").hidden = false; $("undoButton").disabled = true; beep(760);
  }

  function undo() {
    if (!history.length || won) return;
    const previous = history.pop(); tubes = clone(previous.board); moves = previous.moves; selected = null;
    $("gameMessage").textContent = "Last move undone."; render(); beep(390);
  }

  $("undoButton").addEventListener("click", undo);
  $("restartButton").addEventListener("click", () => {
    stopTimer(); tubes = clone(initialBoard); selected = null; history = []; moves = 0; seconds = 0; started = false; won = false;
    $("timer").textContent = "00:00"; $("gameMessage").textContent = "Fresh start. Take your time."; $("winModal").hidden = true; render();
  });
  $("newGameButton").addEventListener("click", () => newGame(false));
  $("nextLevelButton").addEventListener("click", () => newGame(true));
  $("soundToggle").addEventListener("click", () => {
    soundOn = !soundOn; $("soundToggle").textContent = soundOn ? "♫" : "♪";
    $("soundToggle").setAttribute("aria-label", soundOn ? "Turn sound off" : "Turn sound on");
    $("hintText").textContent = soundOn ? "Sound is on. Tap the note to turn it off." : "Tip: you can only pour onto an empty tube or the same colour.";
    beep(600);
  });

  const savedBest = storage.get("colour-sort-best-1", null);
  $("bestScore").textContent = savedBest ? "Best: " + formatTime(savedBest.seconds) : "Best: —";
  newGame(false);
})();