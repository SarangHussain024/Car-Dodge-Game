/* ================================================
   MIDNIGHT RUSH — Car Dodge Game (Optimized v2)
   Fixed bugs, smooth difficulty, proper restarts
   ================================================ */

const CANVAS_W = 400;
const CANVAS_H = 700;
const LANE_COUNT = 4;
const ROAD_LEFT = 20;
const ROAD_RIGHT = 380;
const ROAD_WIDTH = ROAD_RIGHT - ROAD_LEFT;
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;
const LANE_CENTERS = [65, 155, 245, 335];
const CAR_W = 52;
const CAR_H = 96;
const HITBOX_SHRINK = 0.15;
const PLAYER_Y = CANVAS_H - CAR_H - 50;

const BASE_SCROLL_SPEED = 200;
const BASE_ENEMY_SPEED = 250;
const BASE_SPAWN_INTERVAL = 1.5;
const COIN_SPAWN_MIN = 4;
const COIN_SPAWN_MAX = 7;
const FUEL_DRAIN_BASE = 2.5;
const COIN_FUEL_RESTORE = 25;
const COIN_BONUS_POINTS = 100;

const DASH_LEN = 30;
const DASH_GAP = 20;
const DASH_PATTERN = DASH_LEN + DASH_GAP;

const LANE_LERP = 12;
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ENEMY_COLORS = [
  ['#e63946', '#a52834'], ['#457b9d', '#2d5a73'], ['#f4a261', '#c77d3f'],
  ['#8ecae6', '#6ba3bf'], ['#d4d4d4', '#999999'], ['#2a9d8f', '#1e7a6f']
];

const ENEMY_TYPES = [
  [1.0, 1.0, 1.0],
  [1.15, 1.3, 0.75],
  [0.9, 0.85, 1.3]
];

const PLAYER_BODY = '#ff6b35';
const PLAYER_DARK = '#cc5529';

const COMBO_MILESTONE = 5;
const COMBO_BONUS = 50;
const ENGINE_BASE_GAIN = 0.12;

// ==================== GAME STATE ====================
let gameState = 'start';
let canvas, ctx;

let score = 0;
let highScore = parseInt(localStorage.getItem('midnightRushHS')) || 0;
let fuel = 100;
let difficulty = 1;
let roadOffset = 0;

let spawnTimer = 0;
let coinTimer = 0;
let coinSpawnInterval = 5;
let scoreFrac = 0;

let screenShake = 0;
let flashAlpha = 0;
let lastTime = 0;

let enemies = [];
let coins = [];
let particles = [];
let speedLines = [];

let combo = 0;
let comboBest = 0;
let distance = 0;
let liveHighScoreAnnounced = false;

const player = {
  lane: 1,
  x: LANE_CENTERS[1] - CAR_W / 2,
  y: PLAYER_Y,
  targetX: LANE_CENTERS[1] - CAR_W / 2,
  width: CAR_W,
  height: CAR_H
};

// ==================== AUDIO ====================
let audioCtx = null;
let masterGain = null;
let engineOsc = null, engineGain = null, engineFilter = null;
let isMuted = localStorage.getItem('midnightRushMuted') === 'true';

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = isMuted ? 0 : 1;
  masterGain.connect(audioCtx.destination);
}

function setMuted(muted) {
  isMuted = muted;
  localStorage.setItem('midnightRushMuted', muted);
  if (masterGain) masterGain.gain.setTargetAtTime(muted ? 0 : 1, audioCtx.currentTime, 0.05);
  updateMuteButton();
}

function updateMuteButton() {
  const btn = document.getElementById('mute-btn');
  if (btn) {
    btn.textContent = isMuted ? '🔇' : '🔊';
    btn.classList.toggle('muted', isMuted);
  }
}

function playTone(freq, duration, type = 'sine', peakGain = 0.3, opts = {}) {
  if (!audioCtx || isMuted) return;
  const t0 = audioCtx.currentTime + (opts.delay || 0);
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t0 + duration);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peakGain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g).connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playClick() { playTone(740, 0.06, 'square', 0.22); }
function playCoin() {
  playTone(880, 0.09, 'triangle', 0.28);
  playTone(1320, 0.12, 'triangle', 0.22, { delay: 0.05 });
}
function playCrash() {
  if (!audioCtx || isMuted) return;
  const t0 = audioCtx.currentTime;
  const bufferSize = audioCtx.sampleRate * 0.3;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  const noiseGain = audioCtx.createGain();
  noiseGain.gain.setValueAtTime(0.4, t0);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
  noise.connect(noiseGain).connect(masterGain);
  noise.start(t0);
  playTone(160, 0.35, 'sawtooth', 0.3, { glideTo: 40 });
}
function playComboBonus() {
  playTone(660, 0.08, 'triangle', 0.22);
  playTone(990, 0.10, 'triangle', 0.20, { delay: 0.07 });
  playTone(1320, 0.14, 'triangle', 0.18, { delay: 0.14 });
}
function playHighScoreFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => playTone(f, 0.18, 'triangle', 0.26, { delay: i * 0.09 }));
}

function startEngine() {
  if (!audioCtx) return;
  stopEngine();
  engineOsc = audioCtx.createOscillator();
  engineGain = audioCtx.createGain();
  engineFilter = audioCtx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  engineGain.gain.value = 0.0001;
  engineOsc.connect(engineFilter).connect(engineGain).connect(masterGain);
  engineOsc.start();
  engineGain.gain.linearRampToValueAtTime(ENGINE_BASE_GAIN, audioCtx.currentTime + 0.4);
}

function updateEngineSound(speedRatio) {
  if (!engineOsc) return;
  const freq = 50 + speedRatio * 70;
  engineOsc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.15);
  engineFilter.frequency.setTargetAtTime(350 + speedRatio * 500, audioCtx.currentTime, 0.2);
}

function setEngineVolume(v) {
  if (engineGain) engineGain.gain.setTargetAtTime(v, audioCtx.currentTime, 0.08);
}

function stopEngine() {
  if (engineOsc) {
    engineGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.1);
    engineOsc.stop(audioCtx.currentTime + 0.3);
  }
  engineOsc = engineGain = engineFilter = null;
}

// ==================== DOM ====================
let hudEl, scoreEl, highScoreEl, fuelBarEl, distanceEl, comboEl;
let startScreen, pauseScreen, gameoverScreen;
let startBtn, restartBtn, muteBtn;
let finalScoreEl, finalHighScoreEl, newBestEl, startHighScoreEl;
let finalDistanceEl, finalComboEl, liveBestToast;

function init() {
  canvas = document.getElementById('gameCanvas');
  ctx = canvas.getContext('2d', { alpha: true });
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  hudEl = document.getElementById('hud');
  scoreEl = document.getElementById('score-display');
  highScoreEl = document.getElementById('high-score-display');
  fuelBarEl = document.getElementById('fuel-bar');
  distanceEl = document.getElementById('distance-display');
  comboEl = document.getElementById('combo-display');
  startScreen = document.getElementById('start-screen');
  pauseScreen = document.getElementById('pause-screen');
  gameoverScreen = document.getElementById('gameover-screen');
  startBtn = document.getElementById('start-btn');
  restartBtn = document.getElementById('restart-btn');
  muteBtn = document.getElementById('mute-btn');
  finalScoreEl = document.getElementById('final-score');
  finalHighScoreEl = document.getElementById('final-high-score');
  finalDistanceEl = document.getElementById('final-distance');
  finalComboEl = document.getElementById('final-combo');
  newBestEl = document.getElementById('new-best');
  startHighScoreEl = document.getElementById('start-high-score');
  liveBestToast = document.getElementById('live-best-toast');

  highScoreEl.textContent = highScore;
  startHighScoreEl.textContent = highScore;
  updateMuteButton();

  startBtn.addEventListener('click', () => { initAudio(); playClick(); startGame(); });
  restartBtn.addEventListener('click', () => { playClick(); restartGame(); });
  muteBtn.addEventListener('click', () => { initAudio(); setMuted(!isMuted); if (!isMuted) playClick(); });

  document.addEventListener('keydown', handleKeyDown);
  canvas.addEventListener('touchstart', handleTouch, { passive: false });
  window.addEventListener('resize', handleResize);

  handleResize();
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function handleResize() {
  const wrapper = document.getElementById('game-wrapper');
  const scale = Math.min(window.innerWidth * 0.96 / CANVAS_W, window.innerHeight * 0.96 / CANVAS_H, 1.2);
  wrapper.style.transform = `scale(${scale})`;
}

// ==================== INPUT ====================
function handleKeyDown(e) {
  if (gameState === 'playing') {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') moveLeft();
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') moveRight();
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { playClick(); pauseGame(); }
  } else if (gameState === 'paused') {
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { playClick(); resumeGame(); }
  } else if (gameState === 'start' && (e.key === 'Enter' || e.key === ' ')) {
    initAudio(); playClick(); startGame();
  } else if (gameState === 'gameover' && (e.key === 'Enter' || e.key === ' ')) {
    playClick(); restartGame();
  }
}

function handleTouch(e) {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const x = e.touches[0].clientX - rect.left;
  const third = rect.width / 3;

  if (gameState === 'playing') {
    if (x < third) moveLeft();
    else if (x > third * 2) moveRight();
  } else if (gameState === 'paused') {
    playClick(); resumeGame();
  }
}

function moveLeft() {
  if (player.lane > 0) {
    player.lane--;
    player.targetX = LANE_CENTERS[player.lane] - CAR_W / 2;
  }
}

function moveRight() {
  if (player.lane < LANE_COUNT - 1) {
    player.lane++;
    player.targetX = LANE_CENTERS[player.lane] - CAR_W / 2;
  }
}

// ==================== GAME FLOW ====================
function startGame() {
  resetState();
  gameState = 'playing';
  startScreen.classList.add('hidden');
  gameoverScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  hudEl.classList.remove('hidden');
  startEngine();
}

function pauseGame() {
  gameState = 'paused';
  pauseScreen.classList.remove('hidden');
  setEngineVolume(0.02);
}

function resumeGame() {
  gameState = 'playing';
  pauseScreen.classList.add('hidden');
  lastTime = performance.now();
  setEngineVolume(ENGINE_BASE_GAIN);
}

function triggerGameOver() {
  gameState = 'gameover';
  screenShake = REDUCED_MOTION ? 0 : 16;
  flashAlpha = REDUCED_MOTION ? 0 : 0.7;
  stopEngine();
  playCrash();
  spawnExplosion(player.x + player.width / 2, player.y + player.height / 2);

  const isNewBest = score > highScore;
  if (isNewBest) {
    highScore = score;
    localStorage.setItem('midnightRushHS', highScore);
  }

  setTimeout(() => {
    hudEl.classList.add('hidden');
    gameoverScreen.classList.remove('hidden');
    finalScoreEl.textContent = score;
    finalDistanceEl.textContent = Math.floor(distance) + ' m';
    finalComboEl.textContent = 'x' + comboBest;
    finalHighScoreEl.textContent = 'BEST: ' + highScore;
    highScoreEl.textContent = 'BEST: ' + highScore;
    startHighScoreEl.textContent = 'BEST: ' + highScore;

    if (isNewBest) {
      newBestEl.classList.remove('hidden');
      spawnConfetti(CANVAS_W / 2, CANVAS_H * 0.32);
      playHighScoreFanfare();
    } else newBestEl.classList.add('hidden');
  }, 900);
}

function restartGame() {
  startGame();
}

function resetState() {
  score = 0; fuel = 100; difficulty = 1; roadOffset = 0;
  spawnTimer = 0; coinTimer = 0; coinSpawnInterval = COIN_SPAWN_MIN + Math.random() * (COIN_SPAWN_MAX - COIN_SPAWN_MIN);
  scoreFrac = 0; screenShake = 0; flashAlpha = 0;
  combo = 0; comboBest = 0; distance = 0;
  liveHighScoreAnnounced = false;

  player.lane = 1;
  player.x = player.targetX = LANE_CENTERS[1] - CAR_W / 2;

  enemies = [];
  coins = [];
  particles = [];
  speedLines = [];
  updateHUD();
}

// ==================== MAIN LOOP ====================
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  if (gameState === 'playing') update(dt);
  else if (gameState === 'gameover') {
    updateParticles(dt);
    updateScreenEffects(dt);
  }

  draw(dt);
  requestAnimationFrame(gameLoop);
}

function update(dt) {
  updatePlayer(dt);
  updateDifficulty();
  updateSpawning(dt);
  updateEnemies(dt);
  updateCoins(dt);
  updateParticles(dt);
  if (!REDUCED_MOTION) updateSpeedLines(dt);
  updateScore(dt);
  updateFuel(dt);
  updateScreenEffects(dt);
  checkCollisions();
  updateHUD();
  updateEngineSound(Math.min(1, (difficulty - 1) / 3));
}

// ==================== UPDATE HELPERS ====================
function updatePlayer(dt) {
  player.x += (player.targetX - player.x) * LANE_LERP * dt;
  if (Math.abs(player.x - player.targetX) < 0.5) player.x = player.targetX;
}

function updateDifficulty() {
  difficulty = 1 + score / 1200;
}

function scrollSpeed() { return BASE_SCROLL_SPEED * (0.5 + difficulty * 0.5); }
function enemySpeed() { return BASE_ENEMY_SPEED * (0.5 + difficulty * 0.5); }
function spawnInterval() { return Math.max(0.45, BASE_SPAWN_INTERVAL / difficulty); }

function updateSpawning(dt) {
  spawnTimer += dt;
  if (spawnTimer >= spawnInterval()) {
    spawnObstacle();
    spawnTimer = 0;
    if (difficulty >= 2.2 && Math.random() < 0.28) spawnObstacle();
  }

  coinTimer += dt;
  if (coinTimer >= coinSpawnInterval) {
    spawnCoin();
    coinTimer = 0;
    coinSpawnInterval = COIN_SPAWN_MIN + Math.random() * (COIN_SPAWN_MAX - COIN_SPAWN_MIN);
  }
}

function spawnObstacle() {
  const blocked = new Set();
  for (let e of enemies) if (e.y < 180) blocked.add(e.lane);
  if (blocked.size >= LANE_COUNT) return;

  let freeLanes = [];
  for (let i = 0; i < LANE_COUNT; i++) if (!blocked.has(i)) freeLanes.push(i);

  let lane = freeLanes.length > 0 && Math.random() < 0.8 
    ? freeLanes[Math.floor(Math.random() * freeLanes.length)] 
    : Math.floor(Math.random() * LANE_COUNT);

  const type = ENEMY_TYPES[Math.floor(Math.random() * ENEMY_TYPES.length)];
  const color = ENEMY_COLORS[Math.floor(Math.random() * ENEMY_COLORS.length)];
  const w = CAR_W * type[0];
  const h = CAR_H * type[1];
  const spd = enemySpeed() * type[2] * (0.85 + Math.random() * 0.3);

  enemies.push({ lane, x: LANE_CENTERS[lane] - w/2, y: -h-10, width: w, height: h, speed: spd, body: color[0], dark: color[1], passed: false });
}

function spawnCoin() {
  const lane = Math.floor(Math.random() * LANE_COUNT);
  coins.push({ lane, x: LANE_CENTERS[lane], y: -20, radius: 14, speed: scrollSpeed() * 0.65, angle: 0 });
}

function updateEnemies(dt) {
  const spd = scrollSpeed();
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.y += (e.speed + spd) * dt;
    if (!e.passed && e.y > player.y + player.height) {
      e.passed = true;
      onCarDodged();
    }
    if (e.y > CANVAS_H + 60) enemies.splice(i, 1);
  }
}

function updateCoins(dt) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.y += c.speed * dt;
    c.angle += 5 * dt;
    if (c.y > CANVAS_H + 30) coins.splice(i, 1);
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (p.gravity) p.vy += p.gravity * dt;
    if (p.rotSpeed) p.rot += p.rotSpeed * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function updateSpeedLines(dt) {
  const spd = scrollSpeed();
  if (Math.random() < spd / 400 * dt * 60) {
    const side = Math.random() < 0.5;
    speedLines.push({
      x: side ? (4 + Math.random() * 10) : (CANVAS_W - 14 + Math.random() * 10),
      y: -20,
      len: 20 + Math.random() * 50,
      speed: spd * (0.7 + Math.random() * 0.6),
      alpha: 0.25 + Math.random() * 0.35
    });
  }
  for (let i = speedLines.length - 1; i >= 0; i--) {
    speedLines[i].y += speedLines[i].speed * dt;
    if (speedLines[i].y > CANVAS_H + 60) speedLines.splice(i, 1);
  }
}

function updateScore(dt) {
  const spd = scrollSpeed();
  scoreFrac += spd * dt * 0.1;
  const pts = Math.floor(scoreFrac);
  if (pts > 0) {
    score += pts;
    scoreFrac -= pts;
  }
  distance += spd * dt * 0.05;

  if (!liveHighScoreAnnounced && highScore > 0 && score > highScore) {
    liveHighScoreAnnounced = true;
    showLiveHighScoreToast();
    playHighScoreFanfare();
  }
}

function onCarDodged() {
  combo++;
  if (combo > comboBest) comboBest = combo;
  if (combo % COMBO_MILESTONE === 0) {
    const bonus = COMBO_BONUS * (combo / COMBO_MILESTONE);
    score += bonus;
    playComboBonus();
    spawnFloatingText(player.x + player.width / 2, player.y - 16, `COMBO x${combo} +${bonus}`, '#00ffe0');
    pulseComboDisplay();
  }
}

function updateFuel(dt) {
  const rate = FUEL_DRAIN_BASE * (0.8 + difficulty * 0.3);
  fuel -= rate * dt;
  if (fuel <= 0) {
    fuel = 0;
    triggerGameOver();
  }
}

function updateScreenEffects(dt) {
  if (screenShake > 0) screenShake *= 0.88;
  if (flashAlpha > 0) flashAlpha -= dt * 2.5;
  if (screenShake < 0.4) screenShake = 0;
  if (flashAlpha < 0) flashAlpha = 0;
}

// ==================== COLLISIONS ====================
function checkCollisions() {
  const s = HITBOX_SHRINK;
  const px = player.x + player.width * s;
  const py = player.y + player.height * s;
  const pw = player.width * (1 - 2 * s);
  const ph = player.height * (1 - 2 * s);

  for (let e of enemies) {
    const ex = e.x + e.width * s;
    const ey = e.y + e.height * s;
    const ew = e.width * (1 - 2 * s);
    const eh = e.height * (1 - 2 * s);
    if (px < ex + ew && px + pw > ex && py < ey + eh && py + ph > ey) {
      triggerGameOver();
      return;
    }
  }

  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    const closestX = Math.max(player.x, Math.min(c.x, player.x + player.width));
    const closestY = Math.max(player.y, Math.min(c.y, player.y + player.height));
    const dx = c.x - closestX;
    const dy = c.y - closestY;
    if (dx * dx + dy * dy < c.radius * c.radius) {
      score += COIN_BONUS_POINTS;
      fuel = Math.min(100, fuel + COIN_FUEL_RESTORE);
      spawnCoinBurst(c.x, c.y);
      spawnFloatingText(c.x, c.y - 10, '+' + COIN_BONUS_POINTS, '#ffd700');
      playCoin();
      coins.splice(i, 1);
    }
  }
}

// ==================== PARTICLES ====================
function spawnExplosion(x, y) {
  if (REDUCED_MOTION) return;
  const colors = ['#ff6b35', '#ff3333', '#ffaa00', '#ffdd00', '#ffffff'];
  for (let i = 0; i < 45; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 320;
    particles.push({ x, y, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp, color: colors[Math.floor(Math.random()*colors.length)], life: 0.4 + Math.random()*0.9, maxLife: 1.3, size: 2 + Math.random()*5 });
  }
}

function spawnCoinBurst(x, y) {
  if (REDUCED_MOTION) return;
  const colors = ['#ffd700', '#ffee88', '#ffaa00', '#ffffff'];
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 160;
    particles.push({ x, y, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp, color: colors[Math.floor(Math.random()*colors.length)], life: 0.25 + Math.random()*0.5, maxLife: 0.75, size: 2 + Math.random()*3 });
  }
}

function spawnConfetti(x, y) {
  if (REDUCED_MOTION) return;
  const colors = ['#ffd700', '#00ffe0', '#ff2bd6', '#ffffff', '#a855f7'];
  for (let i = 0; i < 44; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 220;
    particles.push({ x, y, vx: Math.cos(a)*sp*0.6, vy: Math.sin(a)*sp*0.6 - 90, gravity: 240, color: colors[Math.floor(Math.random()*colors.length)], life: 1.1 + Math.random()*0.9, maxLife: 2.0, size: 3 + Math.random()*4, isConfetti: true, rot: Math.random()*Math.PI*2, rotSpeed: (Math.random()-0.5)*10 });
  }
}

function spawnFloatingText(x, y, text, color) {
  particles.push({ x, y, vx: 0, vy: -90, color, life: 0.9, maxLife: 0.9, isText: true, text });
}

// ==================== HUD ====================
function updateHUD() {
  scoreEl.textContent = score;
  highScoreEl.textContent = highScore;
  distanceEl.textContent = Math.floor(distance) + ' m';
  comboEl.textContent = 'COMBO x' + combo;

  const pct = Math.max(0, Math.min(100, fuel));
  fuelBarEl.style.width = pct + '%';

  if (pct > 50) {
    fuelBarEl.style.background = '#00ff88';
    fuelBarEl.style.boxShadow = '0 0 6px #00ff88';
    fuelBarEl.classList.remove('low');
  } else if (pct > 25) {
    fuelBarEl.style.background = '#ffaa00';
    fuelBarEl.style.boxShadow = '0 0 6px #ffaa00';
    fuelBarEl.classList.remove('low');
  } else {
    fuelBarEl.style.background = '#ff3344';
    fuelBarEl.style.boxShadow = '0 0 8px #ff3344';
    fuelBarEl.classList.add('low');
  }
}

function pulseComboDisplay() {
  if (!comboEl) return;
  comboEl.classList.remove('pulse');
  void comboEl.offsetWidth;
  comboEl.classList.add('pulse');
}

function showLiveHighScoreToast() {
  if (!liveBestToast) return;
  liveBestToast.classList.remove('show');
  void liveBestToast.offsetWidth;
  liveBestToast.classList.add('show');
}

// ==================== DRAWING ====================
function draw(dt) {
  ctx.save();
  if (screenShake > 0) {
    ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
  }

  drawRoad(dt);
  if (!REDUCED_MOTION) drawSpeedLines();
  drawEnemyHeadlights();
  drawCoins();
  drawEnemies();
  if (gameState !== 'start') drawPlayerCar();
  drawParticles();
  drawVignette();

  if (flashAlpha > 0) {
    ctx.fillStyle = `rgba(255,40,40,${flashAlpha})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
  ctx.restore();
}

function drawRoad(dt) {
  ctx.fillStyle = '#0a0a0f';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.fillStyle = '#0d150d';
  ctx.fillRect(0, 0, ROAD_LEFT, CANVAS_H);
  ctx.fillRect(ROAD_RIGHT, 0, CANVAS_W - ROAD_RIGHT, CANVAS_H);

  ctx.fillStyle = '#1c1c24';
  ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, CANVAS_H);

  const spd = (gameState === 'playing') ? scrollSpeed() : 80;
  roadOffset = (roadOffset + spd * (dt || 0.016)) % DASH_PATTERN;

  ctx.strokeStyle = '#ddaa00';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(ROAD_LEFT, 0); ctx.lineTo(ROAD_LEFT, CANVAS_H); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ROAD_RIGHT, 0); ctx.lineTo(ROAD_RIGHT, CANVAS_H); ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([DASH_LEN, DASH_GAP]);
  ctx.lineDashOffset = roadOffset;
  for (let i = 1; i < LANE_COUNT; i++) {
    const lx = ROAD_LEFT + i * LANE_WIDTH;
    ctx.beginPath();
    ctx.moveTo(lx, -DASH_PATTERN);
    ctx.lineTo(lx, CANVAS_H + DASH_PATTERN);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.fillStyle = '#ddaa00';
  const mSpacing = 80;
  const mOff = roadOffset % mSpacing;
  for (let y = -mSpacing + mOff; y < CANVAS_H + mSpacing; y += mSpacing) {
    ctx.fillRect(ROAD_LEFT - 4, y, 4, 12);
    ctx.fillRect(ROAD_RIGHT, y, 4, 12);
  }

  const tg = ctx.createLinearGradient(0, 0, 0, 90);
  tg.addColorStop(0, '#0a0a0f');
  tg.addColorStop(1, 'rgba(10,10,15,0)');
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, CANVAS_W, 90);
}

function drawSpeedLines() {
  for (let l of speedLines) {
    ctx.strokeStyle = `rgba(255,255,255,${l.alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x, l.y + l.len);
    ctx.stroke();
  }
}

function drawEnemyHeadlights() {
  for (let e of enemies) {
    if (e.y + e.height < 0 || e.y > CANVAS_H) continue;
    const cx = e.x + e.width / 2;
    const by = e.y + e.height;
    const beamLen = 120;
    const g = ctx.createLinearGradient(cx, by, cx, by + beamLen);
    g.addColorStop(0, 'rgba(255,255,200,0.12)');
    g.addColorStop(1, 'rgba(255,255,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(e.x + 4, by);
    ctx.lineTo(e.x + e.width - 4, by);
    ctx.lineTo(e.x + e.width + 15, by + beamLen);
    ctx.lineTo(e.x - 15, by + beamLen);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPlayerCar() {
  ctx.save();
  const tilt = (player.targetX - player.x) * 0.0015;
  ctx.translate(player.x + player.width / 2, player.y + player.height / 2);
  ctx.rotate(tilt);
  ctx.translate(-(player.x + player.width / 2), -(player.y + player.height / 2));

  const pulse = 0.5 + 0.3 * Math.sin(performance.now() * 0.004);
  ctx.shadowColor = '#ff6b35';
  ctx.shadowBlur = 12 * pulse;

  drawCarShape(player.x, player.y, player.width, player.height, PLAYER_BODY, PLAYER_DARK, true);
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawEnemies() {
  for (let e of enemies) drawCarShape(e.x, e.y, e.width, e.height, e.body, e.dark, false);
}

function drawCarShape(x, y, w, h, bodyCol, darkCol, isPlayer) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  fillRR(x + 3, y + 4, w, h, 9);

  ctx.fillStyle = '#111111';
  const ww = 6, wh = 15;
  fillRR(x - 3, y + 12, ww, wh, 2);
  fillRR(x + w - 3, y + 12, ww, wh, 2);
  fillRR(x - 3, y + h - 27, ww, wh, 2);
  fillRR(x + w - 3, y + h - 27, ww, wh, 2);

  ctx.fillStyle = bodyCol;
  fillRR(x, y, w, h, 9);

  ctx.fillStyle = darkCol;
  fillRR(x + 6, y + h * 0.3, w - 12, h * 0.4, 5);

  ctx.fillStyle = 'rgba(70,170,210,0.45)';
  if (isPlayer) {
    fillRR(x + 9, y + h * 0.22, w - 18, h * 0.12, 3);
    fillRR(x + 9, y + h * 0.66, w - 18, h * 0.1, 3);
  } else {
    fillRR(x + 9, y + h * 0.66, w - 18, h * 0.12, 3);
    fillRR(x + 9, y + h * 0.22, w - 18, h * 0.1, 3);
  }

  if (isPlayer) {
    ctx.save();
    ctx.shadowColor = '#ff0000';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff2222';
    fillRR(x + 4, y + h - 8, 9, 4, 2);
    fillRR(x + w - 13, y + h - 8, 9, 4, 2);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,200,0.25)';
    fillRR(x + 4, y + 2, 8, 3, 1);
    fillRR(x + w - 12, y + 2, 8, 3, 1);
  } else {
    ctx.save();
    ctx.shadowColor = '#ffffaa';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffcc';
    fillRR(x + 4, y + h - 7, 9, 4, 2);
    fillRR(x + w - 13, y + h - 7, 9, 4, 2);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,0,0,0.35)';
    fillRR(x + 4, y + 2, 8, 3, 1);
    fillRR(x + w - 12, y + 2, 8, 3, 1);
  }
}

function drawCoins() {
  for (let c of coins) {
    const wobble = Math.sin(c.angle) * 0.35 + 0.65;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(wobble, 1);
    ctx.shadowColor = '#ffd700';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cc9900';
    ctx.beginPath();
    ctx.arc(0, 0, c.radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 13px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 1);
    ctx.restore();
  }
}

function drawParticles() {
  for (let p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    if (p.isText) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.font = 'bold 15px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    } else if (p.isConfetti) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else {
      const r = Math.max(0.5, p.size * alpha);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawVignette() {
  const g = ctx.createRadialGradient(CANVAS_W/2, CANVAS_H/2, CANVAS_H*0.28, CANVAS_W/2, CANVAS_H/2, CANVAS_H*0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function fillRR(x, y, w, h, r) {
  r = Math.min(r, w/2, h/2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
  ctx.fill();
}

// ==================== START ====================
window.addEventListener('DOMContentLoaded', init);