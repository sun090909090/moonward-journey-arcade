"use strict";

const ArcadeEffects = (() => {
  const {W, H, FLOOR, loadImage, rect, poly, line, oval} = ArcadeArt;
  const TAU = 2 * Math.PI;
  const clamp = (num, min, max) => Math.max(min, Math.min(max, num));
  const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
  let atlas;
  let staffAtlas;
  const ready = Promise.all([
    loadImage("assets/combat-effects.png").then(image => { atlas = image; }),
    loadImage("assets/wukong-effects.png").then(image => { staffAtlas = image; })
  ]);
  const tiles = {
    slash: [82, 40, 490, 358],
    thrust: [636, 124, 580, 191],
    impact: [118, 454, 414, 324],
    lotus: [685, 430, 467, 377],
    quake: [55, 827, 527, 387],
    moon: [622, 910, 607, 222]
  };
  const staffTiles = {
    lift: [46, 14, 490, 375],
    sweep: [590, 111, 664, 210],
    descent: [82, 432, 421, 382],
    dust: [565, 562, 680, 182],
    contact: [65, 859, 449, 358],
    coils: [522, 953, 732, 169]
  };

  function sprite(g, kind, x, y, width, height, alpha, face = 1, angle = 0) {
    if (alpha <= 0) return;
    const staffTile = staffTiles[kind];
    const [sx, sy, sw, sh] = staffTile || tiles[kind];
    g.save();
    g.globalAlpha *= alpha;
    g.translate(Math.round(x), Math.round(y));
    g.scale(face, 1);
    if (angle) g.rotate(angle);
    g.imageSmoothingEnabled = true;
    g.drawImage(staffTile ? staffAtlas : atlas, sx, sy, sw, sh,
      -width / 2, -height / 2, width, height);
    g.restore();
  }

  function light(g, x, y, radius, color, alpha = 1) {
    const shade = g.createRadialGradient(x, y, 0, x, y, radius);
    shade.addColorStop(0, color);
    shade.addColorStop(1, "transparent");
    g.save();
    g.globalAlpha *= alpha;
    rect(g, x - radius, y - radius, radius * 2, radius * 2, shade);
    g.restore();
  }

  function shadow(g, actor, chapter, size) {
    const dim = .46 / (1 + actor.y * .02);
    const radius = size + actor.y * .11;
    const x = actor.x, y = FLOOR + 2;
    g.save();
    g.translate(x, y);
    g.scale(1, .21);
    light(g, 0, 0, radius, chapter === 0 ? "#461512" : "#09121d", dim);
    light(g, 0, -2, radius * .64, "#120e17", dim * .70);
    g.restore();
  }

  function extendStaff(g, actor, tip, t) {
    const face = actor.face;
    const length = 41 * Math.min(ease(t * 5.5), ease((1 - t) * 3));
    const end = tip.x + face * length;
    const y = tip.y;
    if (length > 1) {
      line(g, tip.x - face * 7, y, end, y, "#571e22", 5.2);
      line(g, tip.x - face * 7, y - .6, end, y - .6, "#b3452a", 2.7);
      line(g, tip.x - face * 7, y - 1.2, end + face * 1.5, y - 1.2, "#ffb060");
      line(g, end - face * 8, y, end + face, y, "#a96736", 6.2);
      line(g, end - face * 7, y - .7, end, y - .7, "#ffda83", 3.1);
      line(g, end - face * 1.5, y - 2, end - face * 1.5, y + 3, "#fff1b8", 1.5);
    }
    const fade = (1 - t) ** .91;
    light(g, end, y, 23 + 11 * fade, "#ffbf608e", fade);
    sprite(g, "coils", actor.x + face * (59 + length * .37), y + 1, 100 + length, 28 + t * 8, fade, -face);
    sprite(g, "contact", end, y, 19 + length * .34, 17 + length * .29, fade * .65, face);
  }

  function playerAttack(g, actor, longTip) {
    const a = actor.attack;
    if (!a) return;
    const x = actor.x;
    const foot = FLOOR - actor.y;
    const aim = actor.face;
    if (a.time < a.windup) {
      if (a.id === "long") {
        const charge = a.time / a.windup;
        const {x: tipX, y} = longTip(actor);
        light(g, tipX, y, 12 + charge * 20, "#ffc563b0", charge * .85);
        sprite(g, "contact", tipX, y, 15 + charge * 14, 17 + charge * 14, charge * .87, aim, -.23);
      }
      return;
    }
    const t = (a.time - a.windup) / (a.live + (a.id === "long" ? .13 : .10));
    if (t >= 1) return;
    const alpha = Math.min(1, (1 - t) * 1.45);
    if (a.id === "quick") {
      sprite(g, "lift", x + aim * (26 + 9 * ease(t)), foot - 66 - t * 14,
        73 + 12 * t, 86 + t * 8, alpha * (1 - .19 * t), aim);
    } else if (a.id === "turn") {
      sprite(g, "sweep", x + aim * (8 + 22 * ease(t)), foot - 43 + t * 4,
        108 + 15 * t, 26 + 8 * t, alpha, -aim, .055 * (.5 - t));
    } else if (a.id === "finish") {
      const fall = ease(t * 1.5);
      sprite(g, "descent", x + aim * (19 + 9 * fall), foot - 49 + fall * 10,
        62 + 7 * fall, 98 - 24 * fall, alpha, aim);
    } else if (a.id === "long" && a.time < a.windup + a.live + .045) {
      extendStaff(g, actor, longTip(actor), t);
    }
  }

  function staffLanding(g, event) {
    if (!event || event.life <= 0) return;
    const t = 1 - event.life / event.duration;
    const spread = ease(t * 1.35);
    const y = FLOOR - 7 - spread * 3;
    sprite(g, "dust", event.x, y, 66 + spread * 78, 26 + spread * 8, (1 - t) ** 1.02, event.face);
    light(g, event.x, FLOOR, 15 + spread * 16, "#ffc1608a", (1 - t) ** 2);
  }

  function telegraph(g, enemy) {
    const a = enemy.attack;
    if (!a || a.time >= a.windup) return;
    const width = a.aimed ? a.range * 2 : a.range + (a.speed || 0) * a.live;
    const start = a.aimed ? a.target - width / 2 : enemy.face < 0 ? enemy.x - width : enemy.x;
    const progress = clamp(a.time / a.windup, 0, 1);
    const x = start + width * .5, y = FLOOR + 2;
    const green = a.id === "lotus";
    const low = green ? "#448969" : "#a03530";
    const bright = green ? "#ccedb7" : "#ffd3a1";

    g.save();
    g.globalAlpha = .52 + progress * .32;
    oval(g, x, y, width * .5, a.aimed ? 8 : 5, low + "66");
    g.strokeStyle = low;
    g.lineWidth = 1.2;
    g.beginPath();
    g.ellipse(x, y, width * .5, a.aimed ? 8 : 5, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = bright;
    g.beginPath();
    g.ellipse(x, y, width * .5 - 1, a.aimed ? 7 : 4, 0, Math.PI, Math.PI + TAU * progress);
    g.stroke();
    for (const edge of [start, start + width]) {
      poly(g, bright, edge, y - 3, edge + 2.7, y, edge, y + 3, edge - 2.7, y);
    }
    if (a.aimed) {
      sprite(g, "moon", x, y, width * (.55 + .44 * progress), 21, .58 + .25 * progress);
      light(g, x, y, 17, green ? "#89f29d80" : "#ff997580", progress * .67);
    }
    g.restore();
  }

  function enemyBurst(g, enemy) {
    const a = enemy.attack;
    if (!a || a.time < a.windup) return;
    const t = (a.time - a.windup) / (a.live + .16);
    if (t >= 1) return;
    const fade = Math.min(1, 4 * (1 - t));
    if (a.aimed) {
      const size = a.range * (1.25 + .78 * ease(t));
      const green = a.id === "lotus";
      const height = (green ? 50 : 53) * (.62 + .38 * ease(2.2 * t));
      light(g, a.target, FLOOR - height * .29, size * .64, green ? "#8fe6b878" : "#ff823889", fade);
      sprite(g, green ? "lotus" : "quake", a.target, FLOOR - height * .46, size * 1.08, height, fade);
    } else {
      const y = FLOOR - enemy.y - (a.id === "fan" ? 44 : 49);
      const reach = a.range * (.77 + .33 * ease(t));
      const kind = a.id === "charge" ? "thrust" : "slash";
      sprite(g, kind, enemy.x + enemy.face * reach * .38, y, reach * 1.45, kind === "slash" ? 82 : 39,
        fade * .85, enemy.face, -.2 + .45 * t);
    }
  }

  function hit(g, event) {
    if (!event || event.life <= 0) return;
    const t = 1 - event.life / event.duration;
    const growth = ease(t * 2);
    const size = (event.heavy ? 78 : 53) * (.62 + .38 * growth);
    const alpha = Math.min(1, (1 - t) * 2.5);
    light(g, event.x, event.y, size * .48, "#ffd38ab0", alpha * .77);
    sprite(g, event.kind ? "contact" : "impact", event.x, event.y, size, size * .84, alpha, event.face, .16 + t * .25);
  }

  function trails(g, actor) {
    if (actor.dodge <= 0) return;
    const face = actor.dodgeDirection;
    const x = actor.x - face * 26;
    const y = FLOOR - actor.y - 28;
    const intensity = Math.sin(actor.dodge / .24 * Math.PI);
    g.save();
    g.globalAlpha *= Math.max(.18, intensity * .59);
    for (let i = 0; i < 7; i++) {
      const sy = y + (i - 3) * 5.1;
      const sx = x - face * (i % 3 * 5 + Math.abs(i - 3) * 1.8);
      poly(g, i % 2 ? "#ffe0ab" : "#98747b", sx, sy, sx - face * (12 + i % 3 * 8), sy + 2,
        sx - face * (34 + i % 2 * 16), sy + 3, sx - face * 10, sy + 1);
    }
    g.restore();
  }

  function sparks(g, particles) {
    g.save();
    for (const p of particles) {
      const age = p.life / p.max;
      const length = p.max > .31 ? .045 : .028;
      g.globalAlpha = age ** 1.1;
      line(g, p.x, p.y, p.x - p.vx * length, p.y - p.vy * length, p.color, .65 + age * 1.1);
      if (age > .55) rect(g, p.x, p.y, 1, 1, "#fff0ce");
    }
    g.restore();
  }

  function rewind(g, actor, remaining) {
    if (remaining <= 0) return;
    const progress = 1 - remaining / .65;
    const x = actor.x, y = FLOOR - actor.y * .35;
    light(g, x, y - 27, 72, "#a3f6db80", remaining);
    for (let i = 0; i < 2; i++) {
      const t = progress - i * .2;
      if (t < 0) continue;
      const spread = 32 + 204 * ease(t);
      sprite(g, "moon", x, y - i * 22, spread, 11 + spread * .21, (1 - t) ** 1.3);
    }
  }

  function atmosphere(g, chapter, time) {
    const colors = ["#f5b883", "#b4e4d1", "#f6b174"];
    g.save();
    for (let i = 0; i < 26; i++) {
      const x = (i * 77.39 + time * (4 + i % 5 * 1.4)) % W;
      const y = 102 + (i * 35.19 - time * (2 + i % 3) % 174 + 174) % 174;
      const pulse = .15 + (Math.sin(i + time * 2.1) + 1) * .17;
      g.globalAlpha = pulse;
      rect(g, x, y, i % 7 ? 1 : 2, 1, colors[chapter]);
    }
    g.restore();
  }

  return {ready, shadow, playerAttack, staffLanding, telegraph, enemyBurst, hit, trails, sparks, rewind, atmosphere, light, sprite};
})();
