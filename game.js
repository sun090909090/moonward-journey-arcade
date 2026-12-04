"use strict";

const art = ArcadeArt;
const effects = ArcadeEffects;
const characters = ArcadeCharacters;
const { W, H, FLOOR, rect, poly, line, oval } = art;
const $ = id => document.getElementById(id);
const game = $("game");
const screen = $("screen");
const ctx = screen.getContext("2d");
ctx.scale(screen.width / W, screen.height / H);
ctx.imageSmoothingEnabled = false;

const chapters = [
  {
    name: "赤砂渡", enemy: "照尘使", health: 115, kind: "oracle", startX: 135, enemyX: 357, spacing: 33,
    story: ["悟空", "望月关的路被封了。那道莲光，想必就是关窍。", "照尘使", "棍能开路。可若走岔了，你可有回头的本事？"]
  },
  {
    name: "回月窟", kind: "trial", startX: 49, enemyX: 434,
    story: ["悟空", "捡齐三枚月印，月门就会打开。高处的那枚得跳起来拿。", "悟空", "从地火上跳过去。真赶不上，便借宝盒退回三秒。"]
  },
  {
    name: "悬灯关", enemy: "赤角将", health: 150, kind: "horn", startX: 104, enemyX: 364, spacing: 42,
    story: ["赤角将", "我守的是一条旧路。想走过去，先问我的铁锤。", "悟空", "路旧不旧，走一遍才知道。"]
  }
];

const moves = {
  quick: {windup: .085, live: .105, recover: .15, range: 49, damage: 9, drive: 8},
  turn: {windup: .13, live: .13, recover: .17, range: 56, damage: 12, drive: 13},
  finish: {windup: .205, live: .13, recover: .21, range: 65, damage: 17, drive: 15},
  long: {windup: .23, live: .21, recover: .33, range: 122, damage: 30},
  lotus: {windup: .79, live: .24, recover: .53, range: 29, damage: 19, ground: true, aimed: true},
  fan: {windup: .61, live: .14, recover: .51, range: 62, damage: 14},
  sweep: {windup: .55, live: .17, recover: .57, range: 73, damage: 17},
  charge: {windup: .50, live: .34, recover: .57, range: 45, speed: 205, damage: 20},
  quake: {windup: .68, live: .22, recover: .54, range: 75, damage: 22, ground: true, aimed: true}
};
const combo = ["quick", "turn", "finish"];
const controls = [
  {id: "left", label: "左移", text: "◀", keys: ["KeyA", "ArrowLeft"]},
  {id: "right", label: "右移", text: "▶", keys: ["KeyD", "ArrowRight"]},
  {id: "jump", label: "跳跃", text: "跳", keys: ["Space", "KeyW", "ArrowUp"]},
  {id: "strike", label: "连击", text: "打", keys: ["KeyJ"]},
  {id: "dodge", label: "闪避", text: "闪", keys: ["KeyK"]},
  {id: "long", label: "长棍", text: "棍", keys: ["KeyL"]},
  {id: "rewind", label: "回溯", text: "溯", keys: ["KeyR"]}
];
const keyMap = new Map(controls.flatMap(c => c.keys.map(key => [key, c.id])));
const held = new Map();
const pressed = new Set();
const touch = $("touch");
const mobile = matchMedia("(pointer: coarse), (max-width: 580px)");
touch.hidden = !mobile.matches;
mobile.addEventListener("change", e => { touch.hidden = !e.matches; });

let backgrounds;
const ui = Object.fromEntries(["hud", "score", "life", "power", "rewind", "stage-number", "stage-name", "enemy",
  "enemy-name", "enemy-life", "enemy-phase", "message", "overlay", "eyebrow", "title", "summary", "start",
  "story", "speaker-picture", "speaker", "line", "next", "status", "pause", "restart", "sound"].map(id => [id, $(id)]));

const STEP = 1 / 60;
const LIMIT = 15;
const sealSites = [{x: 141, height: 26}, {x: 263, height: 70}, {x: 392, height: 49}];
const traps = [[108, 151], [207, 260], [316, 366]];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

let chapter = 0;
let mode = "title";
let pausedMode = "playing";
let score = 0;
let checkpoint = 0;
let player;
let enemy;
let clock;
let power;
let seals;
let particles;
let impact;
let landing;
let history;
let available;
let flash;
let freeze;
let shake;
let notice;
let noticeTime;
let storyLine;
let soundOn = true;
let audio;
let firstFrame = true;

function fighter(x, face, hp) {
  return {
    x, y: 0, vy: 0, face, hp, max: hp, walking: false, attack: null,
    flash: 0, stun: 0, dodge: 0, dodgeDirection: face, cooldown: 0, invincible: 0, wait: .65, turn: 0
  };
}

function level() { return chapters[chapter]; }

function reset() {
  player = fighter(level().startX, 1, 100);
  enemy = fighter(level().enemyX, -1, level().health || 1);
  enemy.y = chapter === 0 ? 14 : 0;
  clock = power = flash = freeze = shake = noticeTime = 0;
  score = checkpoint;
  available = true;
  notice = "";
  seals = [false, false, false];
  history = [];
  particles = [];
  impact = null;
  landing = null;
  clearInputs();
}

function setMode(next) {
  mode = next;
  game.dataset.mode = next;
  clearInputs();
  ui.hud.hidden = mode === "title" || mode === "story";
  ui.story.hidden = mode !== "story";
  ui.overlay.hidden = mode === "playing" || mode === "story";
  ui.pause.disabled = mode !== "playing" && mode !== "paused";
  ui.pause.textContent = mode === "paused" ? "继续" : "暂停";
  ui.restart.disabled = mode === "title";
  if (mode === "playing") {
    game.focus({preventScroll: true});
    return;
  }
  if (mode === "story") {
    storyLine = 0;
    showStory();
    ui.next.focus({preventScroll: true});
    return;
  }
  const copy = {
    title: ["像素街机", "月影西行", "赤砂荒道，一棍开路。", "开始游戏"],
    paused: [level().name, "已暂停", "按 Esc 继续", "继续游戏"],
    cleared: ["过关", level().name, chapter === 0 ? "取得月光宝盒" : "月门已开 · " + score + " 分", "下一关"],
    won: ["通关", "月影西行", "总分 " + score + " · 三关达成", "再玩一次"],
    lost: [level().name, "再试一次", chapter === 1 && clock >= LIMIT ? "月门已合" : "气力耗尽", "重试本关"]
  }[mode];
  [ui.eyebrow.textContent, ui.title.textContent, ui.summary.textContent, ui.start.textContent] = copy;
  ui.status.textContent = copy[1];
  if (mode !== "title") ui.start.focus({preventScroll: true});
}

function enter(index) {
  chapter = index;
  checkpoint = index === 0 ? 0 : score;
  reset();
  setMode("story");
}

function showStory() {
  const name = level().story[storyLine];
  const line = level().story[storyLine + 1];
  ui.speaker.textContent = name;
  ui.line.textContent = line;
  characters.setPortrait(ui["speaker-picture"], name === "悟空" ? "sun" : level().kind);
  ui.next.textContent = storyLine + 2 >= level().story.length ? "开始" : "继续";
  ui.status.textContent = name + "：" + line;
}

function nextLine(skip = false) {
  storyLine += 2;
  if (!skip && storyLine < level().story.length) showStory();
  else {
    setMode("playing");
    if (chapter === 1) say("拾齐月印，冲进月门", 1.8);
  }
}

function retry() {
  reset();
  setMode("playing");
  if (chapter === 1) say("拾齐月印，冲进月门", 1.8);
}

function togglePause() {
  if (mode === "paused") setMode(pausedMode);
  else if (mode === "playing") {
    pausedMode = mode;
    setMode("paused");
  }
}

function clearInputs() {
  held.clear();
  pressed.clear();
  touch.querySelectorAll(".active").forEach(button => button.classList.remove("active"));
}

function sound(frequency, end, duration, voice = "triangle", volume = .11) {
  if (!soundOn || !audio || audio.state !== "running") return;
  const time = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = voice;
  osc.frequency.setValueAtTime(frequency, time);
  osc.frequency.exponentialRampToValueAtTime(end, time + duration);
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(.001, time + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(time);
  osc.stop(time + duration);
}

function wakeAudio() {
  if (!soundOn) return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (Context && !audio) audio = new Context();
  if (audio?.state === "suspended") void audio.resume().catch(() => {});
}

function primaryAction() {
  if (ui.start.disabled) return;
  wakeAudio();
  if (mode === "title" || mode === "won") enter(0);
  else if (mode === "cleared") enter(chapter + 1);
  else if (mode === "lost") retry();
  else if (mode === "paused") togglePause();
}

ui.sound.addEventListener("click", () => {
  soundOn = !soundOn;
  ui.sound.textContent = soundOn ? "音效开" : "音效关";
  ui.sound.setAttribute("aria-pressed", String(soundOn));
  if (soundOn) wakeAudio();
});
ui.start.addEventListener("click", primaryAction);
ui.next.addEventListener("click", () => nextLine());
ui.pause.addEventListener("click", togglePause);
ui.restart.addEventListener("click", () => {
  if (mode === "cleared" || mode === "won") enter(0);
  else retry();
});

for (const control of controls) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = control.text;
  button.setAttribute("aria-label", control.label);
  touch.append(button);
  button.addEventListener("pointerdown", e => {
    if (mode !== "playing") return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    held.set(e.pointerId, control.id);
    pressed.add(control.id);
    button.classList.add("active");
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(event, e => {
      held.delete(e.pointerId);
      if (![...held.values()].includes(control.id)) button.classList.remove("active");
    });
  }
}

window.addEventListener("keydown", e => {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  const action = keyMap.get(e.code);
  if (mode === "story" && ["KeyJ", "Enter", "Escape"].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat) nextLine(e.code === "Escape");
    return;
  }
  if (e.code === "Escape" && (mode === "playing" || mode === "paused")) {
    e.preventDefault();
    if (!e.repeat) togglePause();
    return;
  }
  if (e.code === "Enter" && mode !== "playing" && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    if (!e.repeat) primaryAction();
    return;
  }
  if (!action || mode !== "playing" || (e.code === "Space" && e.target.tagName === "BUTTON")) return;
  e.preventDefault();
  if (e.repeat) return;
  held.set(e.code, action);
  pressed.add(action);
});
window.addEventListener("keyup", e => held.delete(e.code));
window.addEventListener("blur", () => {
  if (mode === "playing") togglePause();
  else clearInputs();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "playing") togglePause();
});

function say(text, duration = 1.2) {
  notice = text;
  noticeTime = duration;
  ui.status.textContent = text;
}

function emit(x, y, color, count, speed = 115) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * 2 * Math.PI;
    const life = .16 + Math.random() * .28;
    const velocity = 22 + Math.random() * speed;
    particles.push({x, y, color, life, max: life, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity});
  }
}

function remember() {
  if (!available) return;
  const copy = a => ({...a, attack: a.attack && {...a.attack}});
  history.push({at: clock, player: copy(player), enemy: copy(enemy), power, score, seals: [...seals]});
  if (history[0].at < clock - 3) history.shift();
}

function rewind() {
  const past = history[0];
  if (!available || !past || clock - past.at < .95) {
    say(available ? "回溯准备中" : "宝盒已使用");
    return;
  }
  Object.assign(player, past.player, {invincible: .5});
  Object.assign(enemy, past.enemy);
  if (chapter === 1) clock = past.at;
  power = past.power;
  score = past.score;
  seals = past.seals;
  history = [];
  available = false;
  flash = .65;
  freeze = .12;
  particles = [];
  impact = null;
  landing = null;
  emit(player.x, FLOOR - player.y - 25, "#bcffe9", 34, 180);
  sound(980, 104, .4, "sine", .21);
  say("月光回溯");
}

function attack(actor, id) {
  actor.attack = {...moves[id], id, time: 0, hit: false, released: false, queued: false,
    target: id === "quake" ? clamp(player.x, actor.x - 127, actor.x + 127) : player.x};
  if (actor === enemy) sound(165, 110, .17, "triangle", .09);
  else if (id === "long") sound(185, 550, .22, "triangle", .115);
}

function releaseStaff(actor, move) {
  const swings = {
    quick: [330, 128, .10],
    turn: [225, 67, .15],
    finish: [155, 42, .18],
    long: [475, 65, .23]
  };
  const [high, low, duration] = swings[move.id];
  sound(high, low, duration, "sawtooth", move.id === "quick" ? .035 : .065);
  if (move.id !== "finish" || actor.y > 11) return;
  const x = clamp(actor.x + actor.face * 47, 8, W - 8);
  landing = {x, face: actor.face, life: .43, duration: .43};
  shake = Math.max(shake, 4.5);
  emit(x, FLOOR - 2, "#f0a069", 21, 123);
  sound(80, 34, .18, "triangle", .18);
}

function move(actor, dx) {
  const old = actor.x;
  actor.x = clamp(actor.x + dx, 26, W - 26);
  actor.walking = Math.abs(old - actor.x) > .01;
}

function tickActor(actor, dt) {
  actor.walking = false;
  for (const timer of ["stun", "flash", "dodge", "cooldown", "invincible"]) {
    actor[timer] = Math.max(0, actor[timer] - dt);
  }
  if (actor.vy > 0 || actor.y > 0) {
    actor.y = Math.max(0, actor.y + actor.vy * dt);
    if (actor.y > 0) actor.vy -= 560 * dt;
    else {
      actor.vy = 0;
      emit(actor.x, FLOOR - 2, "#eda56b", 7, 62);
    }
  }
}

function updatePlayer(dt) {
  const actions = [...held.values()];
  const direction = Number(actions.includes("right")) - Number(actions.includes("left"));
  if (player.dodge > 0) {
    move(player, player.dodgeDirection * 250 * dt);
    return;
  }
  if (player.stun > 0) return;
  if (pressed.has("dodge") && player.cooldown === 0) {
    player.attack = null;
    player.dodge = .24;
    player.cooldown = .60;
    player.invincible = .27;
    player.dodgeDirection = direction || -player.face;
    sound(155, 61, .14, "triangle");
    return;
  }
  if (player.attack) {
    if (pressed.has("strike") && combo.slice(0, 2).includes(player.attack.id)) player.attack.queued = true;
    if (player.y > 0 && direction) move(player, direction * 68 * dt);
    return;
  }
  if (direction) player.face = direction;
  if (pressed.has("jump") && player.y === 0) {
    player.vy = 210;
    sound(160, 302, .1, "triangle", .07);
  }
  if (pressed.has("long")) {
    if (power === 100) {
      if (chapter !== 1) player.face = enemy.x < player.x ? -1 : 1;
      power = 0;
      attack(player, "long");
      say("破月长棍");
      return;
    }
    if (chapter !== 1) say("命中敌人可蓄满棍势", .85);
  }
  if (pressed.has("strike")) {
    if (chapter !== 1) player.face = enemy.x < player.x ? -1 : 1;
    attack(player, "quick");
  } else if (direction) move(player, direction * 124 * dt);
}

function updateEnemy(dt) {
  if (chapter === 0) enemy.y = 15 + Math.sin(clock * 3.8) * 4;
  if (enemy.attack || enemy.stun > 0) return;
  enemy.wait = Math.max(0, enemy.wait - dt);
  const delta = player.x - enemy.x;
  if (delta) enemy.face = Math.sign(delta);
  const gap = Math.abs(delta);
  const fierce = enemy.hp <= enemy.max / 2;
  if (enemy.wait === 0) {
    let id;
    if (chapter === 0 && gap < 206 && (enemy.turn % 3 === 0 || gap > 93)) id = "lotus";
    else if (chapter === 2 && gap < 159 && fierce && enemy.turn % 2 === 0) id = "quake";
    else if (chapter === 2 && gap < 159 && gap > 65) id = "charge";
    else if (gap < 58) id = chapter === 0 ? "fan" : "sweep";
    if (id) {
      enemy.turn++;
      attack(enemy, id);
      return;
    }
  }
  if (gap > 37) move(enemy, enemy.face * (fierce ? 72 : 52) * dt);
}

function damage(target, amount, x, kind) {
  if (target.invincible > 0) return;
  const face = Math.sign(target.x - x) || 1;
  const empowered = kind === "long";
  const heavy = empowered || kind === "finish";
  const duration = heavy ? .32 : .21;
  target.hp = Math.max(0, target.hp - amount);
  target.flash = .19;
  if (target === player || target.hp > target.max / 2 || empowered) {
    target.stun = empowered ? .43 : heavy ? .19 : .14;
    target.attack = null;
    move(target, face * (empowered ? 17 : heavy ? 11 : 7));
  }
  const contactHeight = target === player ? 48 : chapter === 2 ? 55 : 36;
  impact = {x: target.x - face * 9, y: FLOOR - target.y - contactHeight, face, heavy, kind, duration, life: duration};
  if (target === player) target.invincible = .27;
  shake = heavy ? 8 : kind === "turn" ? 5 : 3;
  freeze = empowered ? .10 : heavy ? .075 : kind === "turn" ? .051 : .033;
  emit(impact.x, impact.y, target === player ? "#ff866f" : "#ffde80", heavy ? 29 : kind === "turn" ? 16 : 10);
  sound(heavy ? 120 : 105, 37, heavy ? .22 : .105, "square", heavy ? .08 : .06);
  if (kind) sound(kind === "quick" ? 620 : 420, 205, .08, "triangle", .07);
}

function finishLevel() {
  score += player.hp * 10 + 500;
  sound(290, 680, .35, "triangle", .20);
  setMode(chapter === chapters.length - 1 ? "won" : "cleared");
}

function advanceStaff(actor, target, attack, previous) {
  const lead = attack.windup * .27;
  const travelTime = attack.windup - lead + attack.live * .72;
  const curve = time => 1 - (1 - clamp((time - lead) / travelTime, 0, 1)) ** 2;
  const drive = (attack.drive || 0) * (curve(attack.time) - curve(previous));
  const room = target ? Math.max(0, (target.x - actor.x) * actor.face - level().spacing) : drive;
  if (drive > 0) move(actor, Math.min(drive, room) * actor.face);
  if (!attack.released && attack.time >= attack.windup) {
    attack.released = true;
    releaseStaff(actor, attack);
  }
}

function updateAttack(actor, target, dt) {
  const a = actor.attack;
  if (!a) return;
  const previous = a.time;
  a.time += dt;
  if (actor === player) advanceStaff(actor, target, a, previous);
  const live = a.time >= a.windup && a.time < a.windup + a.live;
  if (target && live && a.speed && (!a.hit || Math.abs(target.x - actor.x) > 18)) {
    move(actor, actor.face * a.speed * dt);
  }
  if (target && live && !a.hit && a.time >= a.windup + a.live * .25) {
    const ahead = (target.x - actor.x) * actor.face;
    const inRange = a.aimed ? Math.abs(a.target - target.x) <= a.range : ahead >= -10 && ahead <= a.range;
    const height = a.ground ? target.y < 21 : Math.abs(target.y - actor.y) < 40;
    if (inRange && height) {
      a.hit = true;
      if (target.dodge > 0) {
        emit(target.x, FLOOR - target.y - 23, "#c6f4d8", 12);
        power = Math.min(100, power + 12);
        say("漂亮闪避");
      } else if (!target.invincible) {
        const previous = target.hp;
        damage(target, a.damage, actor.x, actor === player ? a.id : undefined);
        if (actor === player) {
          score += (previous - target.hp) * 10;
          if (a.id !== "long") power = Math.min(100, power + (a.id === "finish" ? 26 : 18));
          if (target.hp === 0) finishLevel();
          else if (previous > target.max / 2 && target.hp <= target.max / 2) say("强敌换招");
        } else if (target.hp === 0) setMode("lost");
      }
    }
  }
  if (a.time >= a.windup + a.live + a.recover) {
    actor.attack = null;
    if (a.queued) {
      if (target && Math.abs(target.x - actor.x) > 20) actor.face = Math.sign(target.x - actor.x);
      attack(actor, combo[combo.indexOf(a.id) + 1]);
    }
    if (actor === enemy) actor.wait = enemy.hp <= enemy.max / 2 ? .28 : .47;
  }
}

function trapProgress(index) { return (clock + 1.25 + index * .69) % 2.8; }

function updateTrial() {
  for (const [index, [left, right]] of traps.entries()) {
    const progress = trapProgress(index);
    if (progress > 2.25 && player.x > left && player.x < right && player.y < 20) {
      damage(player, 18, (left + right) / 2);
    }
  }
  for (const [index, {x, height}] of sealSites.entries()) {
    if (seals[index] || Math.abs(player.x - x) > 13 || Math.abs(player.y + 27 - height) > 17) continue;
    seals[index] = true;
    score += 250;
    emit(x, FLOOR - height, "#fff3a8", 18, 145);
    sound(440, 840, .16, "triangle", .16);
    say(seals.every(Boolean) ? "月门已开" : "取得月印");
  }
  if (player.hp === 0 || clock >= LIMIT) setMode("lost");
  else if (player.x > 423 && seals.every(Boolean)) finishLevel();
}

function step(dt) {
  if (mode !== "playing") return;
  noticeTime = Math.max(0, noticeTime - dt);
  flash = Math.max(0, flash - dt);
  if (impact) impact.life = Math.max(0, impact.life - dt);
  if (landing) landing.life = Math.max(0, landing.life - dt);
  shake = Math.max(0, shake - dt * 25);
  if (pressed.delete("rewind")) rewind();
  if (freeze > 0) {
    freeze -= dt;
    return;
  }
  clock += dt;
  remember();
  tickActor(player, dt);
  updatePlayer(dt);
  if (chapter === 1) {
    updateAttack(player, null, dt);
    updateTrial();
  } else {
    tickActor(enemy, dt);
    updateEnemy(dt);
    const spacing = level().spacing;
    if (Math.abs(player.x - enemy.x) < spacing && player.y < 24 && player.dodge === 0) {
      const direction = Math.sign(player.x - enemy.x) || -enemy.face;
      const half = spacing / 2;
      const mid = clamp((player.x + enemy.x) / 2, 26 + half, W - 26 - half);
      player.x = mid + direction * half;
      enemy.x = mid - direction * half;
    }
    updateAttack(player, enemy, dt);
    if (mode === "playing") updateAttack(enemy, player, dt);
  }
  for (const dot of particles) {
    dot.x += dot.vx * dt;
    dot.y += dot.vy * dt;
    dot.vy += 190 * dt;
    dot.life -= dt;
  }
  particles = particles.filter(dot => dot.life > 0);
  pressed.clear();
}

function drawStar(x, y, size, color) {
  poly(ctx, color, x - size, y, x - size / 4, y - size / 4, x, y - size, x + size / 4, y - size / 4,
    x + size, y, x + size / 4, y + size / 4, x, y + size, x - size / 4, y + size / 4);
}

function drawPortal(age, open) {
  const x = 435, y = FLOOR - 32;
  effects.light(ctx, x, y, 41, open ? "#a1efd7a1" : "#58a5b580", .78);
  oval(ctx, x, FLOOR + 2, 26, 5, "#0e1d2899");
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, 20, 33, 0, 0, Math.PI * 2);
  ctx.clip();
  const shade = ctx.createLinearGradient(x, y - 30, x, y + 31);
  shade.addColorStop(0, open ? "#499484" : "#111c30");
  shade.addColorStop(.52, open ? "#cff2cb" : "#233d4c");
  shade.addColorStop(1, open ? "#446e73" : "#101825");
  rect(ctx, x - 21, y - 33, 42, 66, shade);
  for (let i = 0; i < 11; i++) {
    const t = (i * 6 + (open ? age * 37 : age * 9)) % 68;
    line(ctx, x - 20, y - 35 + t, x + 20, y - 29 + t, open ? "#edffdc7a" : "#68afa732");
  }
  ctx.restore();
  ctx.strokeStyle = open ? "#deefc4" : "#83a4a4";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(x, y, 20, 33, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 13; i++) {
    const angle = -Math.PI * (i / 12);
    const dx = Math.cos(angle) * 23;
    const dy = Math.sin(angle) * 36;
    const xx = x + dx;
    const yy = y + dy;
    poly(ctx, i % 2 ? "#334c54" : "#40535b", xx - 4, yy - 3, xx + 4, yy - 4,
      xx + 5, yy + 2, xx - 4, yy + 4);
    line(ctx, xx - 3, yy - 2, xx + 3, yy - 3, open ? "#c9e7bd" : "#738888");
  }
  for (const side of [-1, 1]) {
    const column = x + side * 23;
    poly(ctx, "#354754", column - 4, y, column + 4, y, column + 4, FLOOR - 3, column - 6, FLOOR - 1);
    line(ctx, column + 3, y + 4, column + 3, FLOOR - 4, "#80949a");
  }
  if (open) {
    effects.sprite(ctx, "moon", x, FLOOR, 64 + Math.sin(age * 4) * 8, 25, .9);
  }
}

function drawTrial(age) {
  drawPortal(age, seals.every(Boolean));
  for (const [index, {x, height}] of sealSites.entries()) {
    if (seals[index]) continue;
    const y = FLOOR - height + Math.sin(age * 5 - index) * 4;
    effects.light(ctx, x, y, 14, "#ffdf7c9e");
    poly(ctx, "#ba8554", x, y - 8, x + 6, y - 4, x + 6, y + 4, x, y + 8, x - 6, y + 4, x - 6, y - 4);
    poly(ctx, "#f7d889", x, y - 6, x + 4, y - 3, x + 4, y + 3, x, y + 6, x - 4, y + 3, x - 4, y - 3);
    drawStar(x, y, 4.2, "#fff5cd");
  }
  for (const [index, [left, right]] of traps.entries()) {
    const progress = trapProgress(index);
    const x = (left + right) / 2;
    oval(ctx, x, FLOOR + 3, (right - left) / 2, 3, "#0b1829a8");
    if (progress < 1.7 || mode === "story") continue;
    const width = right - left;
    line(ctx, left, FLOOR + 3, right, FLOOR + 3, "#aa5740", 1);
    if (progress < 2.25) {
      const phase = (progress - 1.7) / .55;
      line(ctx, left, FLOOR + 3, left + width * phase, FLOOR + 3, "#ffc084", 1);
      effects.light(ctx, x, FLOOR, 15, "#fdbb6f83", phase);
    } else {
      const sway = 1.6 * Math.sin(age * 37 + index);
      const fade = clamp((2.8 - progress) * 8, 0, 1);
      effects.sprite(ctx, "quake", x + sway, FLOOR - 12, width * 1.27, 34, fade, index % 2 ? -1 : 1);
    }
  }
}

function drawChest(open) {
  const x = 52, y = 295;
  oval(ctx, x + 3, y + 1, 20, 4, "#2d131a99");
  poly(ctx, "#422530", x - 17, y - 12, x + 15, y - 12, x + 16, y - 1, x - 15, y + 2);
  poly(ctx, "#694038", x - 15, y - 12, x + 13, y - 12, x + 14, y - 2, x - 14, y);
  for (let i = 0; i < 3; i++) line(ctx, x - 12, y - 10 + i * 3, x + 12, y - 11 + i * 3, "#452938");
  line(ctx, x - 15, y - 2, x + 14, y - 4, "#92634c");
  const bevel = open ? 7 : 0;
  poly(ctx, "#703e33", x - 17, y - 12, x - 12, y - 18 - bevel, x + 12, y - 19 - bevel, x + 16, y - 13);
  line(ctx, x - 12, y - 17 - bevel, x + 12, y - 18 - bevel, "#cb9565");
  for (const side of [-1, 1]) {
    rect(ctx, x + side * 10 - 1, y - 11, 2, 10, "#9d7853");
    rect(ctx, x + side * 10, y - 10, 1, 1, "#f0bc75");
  }
  rect(ctx, x - 2, y - 13, 5, 5, "#cf9b59");
  rect(ctx, x, y - 11, 1, 2, "#503032");
  if (open) {
    effects.light(ctx, x, y - 14, 30, "#ffc979a7");
    drawStar(x, y - 24, 8 + Math.sin(performance.now() / 125) * 2, "#ffeb9d");
  }
}

function draw(age) {
  const offset = mode === "playing" ? Math.round(Math.sin(age * 147) * Math.min(5, shake)) : 0;
  const motion = mode === "playing" || mode === "paused" ? clock : age;
  const plate = backgrounds[chapter];
  ctx.drawImage(plate, 0, 0, W, H);
  ctx.save();
  if (offset) {
    ctx.translate(offset, -Math.abs(offset) * .4);
    ctx.drawImage(plate, 0, 0, W, H);
  }
  effects.atmosphere(ctx, chapter, motion);
  effects.shadow(ctx, {...player, y: player.y + characters.lift(player)}, chapter, 27);
  if (chapter === 1) drawTrial(motion);
  else {
    if (enemy.hp > 0) {
      effects.shadow(ctx, enemy, chapter, 30);
      effects.telegraph(ctx, enemy);
    }
    if (chapter === 0) drawChest(mode === "cleared");
    if (enemy.hp > 0) characters.draw(ctx, level().kind, enemy, motion);
    effects.enemyBurst(ctx, enemy);
  }
  if (player.dodge > 0) {
    effects.trails(ctx, player);
    ctx.globalAlpha = .20;
    characters.draw(ctx, "sun", {...player, x: player.x - player.dodgeDirection * 14}, motion);
    ctx.globalAlpha = 1;
  }
  effects.staffLanding(ctx, landing);
  characters.draw(ctx, "sun", player, motion);
  effects.playerAttack(ctx, player, characters.longTip);
  effects.hit(ctx, impact);
  effects.sparks(ctx, particles);
  effects.rewind(ctx, player, flash);
  ctx.restore();
}

function updateHud() {
  ui.score.textContent = String(score).padStart(6, "0");
  ui.life.style.width = player.hp + "%";
  ui.power.style.width = power + "%";
  ui.rewind.textContent = !available ? "回溯已用" : power === 100 ? "长棍就绪" : clock < 1 ? "回溯准备" : "回溯就绪";
  ui["stage-number"].textContent = "STAGE 0" + (chapter + 1);
  ui["stage-name"].textContent = level().name;
  ui["enemy-name"].textContent = chapter === 1 ? "月印 " + seals.filter(Boolean).length + " / 3" : level().enemy;
  ui["enemy-phase"].textContent = chapter === 1 ? Math.max(0, LIMIT - clock).toFixed(1) + " 秒"
    : enemy.hp <= enemy.max / 2 ? "绝招" : "";
  ui["enemy-life"].style.width = (chapter === 1 ? Math.max(0, 1 - clock / LIMIT) : enemy.hp / enemy.max) * 100 + "%";
  ui.message.hidden = !noticeTime || mode !== "playing";
  ui.message.textContent = notice;
}

reset();
setMode("title");
let previous = 0;
let accumulator = 0;

function frame(ms) {
  if (firstFrame) {
    firstFrame = false;
    previous = ms;
  }
  accumulator += Math.min(.06, (ms - previous) / 1000);
  previous = ms;
  while (accumulator >= STEP) {
    step(STEP);
    accumulator -= STEP;
  }
  draw(ms / 1000);
  updateHud();
  requestAnimationFrame(frame);
}

Promise.all([art.ready, effects.ready, characters.ready]).then(([plates]) => {
  backgrounds = plates;
  characters.setPortrait(document.querySelector(".hero-face"), "sun");
  draw(0);
  ui.start.disabled = false;
  requestAnimationFrame(frame);
}).catch(() => {
  ui.summary.textContent = "画面素材载入失败，请刷新页面重试。";
  ui.status.textContent = ui.summary.textContent;
});
