"use strict";

const ArcadeCharacters = (() => {
  const main = new Image();
  const movement = new Image();
  const combat = new Image();

  function load(image, url) {
    return new Promise((resolve, reject) => {
      image.addEventListener("load", resolve, {once: true});
      image.addEventListener("error", () => reject(new Error("无法载入 " + url)), {once: true});
      image.src = url;
    });
  }

  const ready = Promise.all([
    load(main, "assets/characters.png"),
    load(movement, "assets/wukong-movement.png").catch(() => null),
    load(combat, "assets/wukong-combo.png")
  ]);

  function frame(image, left, top, right, bottom, anchorX, anchorY, scale) {
    return {image, left, top, width: right - left, height: bottom - top,
      originX: anchorX - left, originY: anchorY - top, scale};
  }

  // Anchors follow the body's center and ground line, independent of capes and weapons.
  const poses = {
    sun: {
      scale: .284,
      idle: frame(main, 17, 16, 383, 356, 202, 350),
      ready: frame(main, 426, 59, 779, 355, 573, 350),
      strike: frame(main, 793, 74, 1254, 353, 955, 345)
    },
    oracle: {
      scale: .235,
      idle: frame(main, 13, 364, 310, 801, 209, 795),
      ready: frame(main, 407, 365, 729, 802, 611, 795),
      strike: frame(main, 775, 367, 1212, 794, 1023, 787)
    },
    horn: {
      scale: .286,
      idle: frame(main, 1, 813, 369, 1234, 200, 1223),
      ready: frame(main, 378, 790, 729, 1234, 580, 1223),
      strike: frame(main, 748, 853, 1254, 1234, 977, 1223)
    }
  };

  const gait = [
    frame(movement, 57, 70, 584, 589, 309, 574, .178),
    frame(movement, 679, 70, 1211, 591, 934, 578, .178)
  ];
  const jump = frame(movement, 58, 635, 575, 1153, 317, 1140, .178);
  const dash = frame(movement, 570, 745, 1215, 1190, 932, 1178, .172);
  const chain = {
    quick: [
      frame(combat, 9, 105, 407, 424, 155, 412, .265),
      frame(combat, 411, 0, 850, 422, 616, 412, .265),
      frame(combat, 851, 0, 1200, 423, 1044, 412, .265)
    ],
    turn: [
      frame(combat, 0, 439, 382, 811, 228, 800, .265),
      frame(combat, 432, 452, 858, 812, 624, 802, .265),
      frame(combat, 868, 449, 1235, 813, 1072, 802, .265)
    ],
    finish: [
      frame(combat, 0, 823, 393, 1201, 218, 1186, .265),
      frame(combat, 419, 861, 787, 1249, 581, 1235, .265),
      frame(combat, 840, 913, 1230, 1249, 1003, 1235, .265)
    ]
  };

  const faceCrops = {
    sun: {x: 147, y: 25, size: 118},
    oracle: {x: 156, y: 382, size: 110},
    horn: {x: 137, y: 820, size: 128}
  };

  function setPortrait(node, role) {
    const {x, y, size} = faceCrops[role];
    node.style.backgroundImage = 'url("assets/characters.png")';
    node.style.backgroundSize = (main.naturalWidth / size * 100) + "%";
    node.style.backgroundPosition = (100 * x / (main.naturalWidth - size)) + "% "
      + (100 * y / (main.naturalHeight - size)) + "%";
  }

  function heroPose(actor, age) {
    const {idle, ready, strike} = poses.sun;
    const a = actor.attack;
    if (a) {
      const sequence = chain[a.id];
      if (!sequence) return a.time < a.windup ? ready : a.time < a.windup + a.live + .045 ? strike : ready;
      if (a.time < a.windup) return sequence[0];
      if (a.time < a.windup + a.live * .82) return sequence[1];
      if (a.time < a.windup + a.live + a.recover - .035) return sequence[2];
      return idle;
    }
    const hasMovement = movement.naturalWidth > 0;
    if (actor.dodge > 0) return hasMovement ? dash : ready;
    if (actor.y > 2) return hasMovement ? jump : ready;
    if (actor.walking) return hasMovement ? gait[Math.floor(age * 12) % gait.length] : ready;
    return idle;
  }

  function lift(actor) {
    const a = actor.attack;
    if (a?.id !== "finish" || a.time >= a.windup) return 0;
    return Math.sin(Math.PI * a.time / a.windup) * (actor.y > 6 ? 8 : 19);
  }

  function longTip(actor) {
    const waiting = actor.attack.time < actor.attack.windup;
    return {x: actor.x + actor.face * (waiting ? 54 : 81), y: ArcadeArt.FLOOR - actor.y - (waiting ? 43 : 51)};
  }

  function draw(g, role, actor, age) {
    const {idle, ready, strike, scale: baseScale} = poses[role];
    const a = actor.attack;
    const resting = !a && actor.y <= 2 && !actor.walking && actor.dodge === 0;
    const stepping = actor.walking && !a && role !== "oracle";
    const pose = role === "sun" ? heroPose(actor, age)
      : a && a.time < a.windup ? ready
      : a && a.time < a.windup + a.live + .12 ? strike : idle;
    const scale = pose.scale ?? baseScale;
    const bob = stepping ? Math.abs(Math.sin(age * 24)) * 2 : 0;
    const elevation = role === "oracle" ? 4 : role === "sun" ? lift(actor) : 0;
    const breathe = resting ? 1 + Math.sin(age * 4.5) * .012 : 1;
    const recoil = actor.stun > 0 ? -Math.min(3, actor.stun * 16) : 0;
    g.save();
    g.translate(Math.round(actor.x + actor.face * recoil), Math.round(ArcadeArt.FLOOR - actor.y - elevation - bob));
    g.scale(actor.dodge > 0 ? actor.dodgeDirection : actor.face, breathe);
    if (actor.flash > 0 && Math.floor(age * 45) % 2) g.globalAlpha *= .67;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(pose.image, pose.left, pose.top, pose.width, pose.height,
      -pose.originX * scale, -pose.originY * scale, pose.width * scale, pose.height * scale);
    g.restore();
  }

  return {ready, draw, setPortrait, lift, longTip};
})();
