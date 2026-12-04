"use strict";

const ArcadeArt = (() => {
  const W = 480;
  const H = 360;
  const FLOOR = 278;

  function loadImage(src) {
    const image = new Image();
    return new Promise((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("无法载入 " + src));
      image.src = src;
    });
  }

  function fitStage(image) {
    const plate = document.createElement("canvas");
    plate.width = W * 2;
    plate.height = H * 2;
    const g = plate.getContext("2d");
    const zoom = Math.max(plate.width / image.width, plate.height / image.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(image, (plate.width - image.width * zoom) / 2, (plate.height - image.height * zoom) / 2,
      image.width * zoom, image.height * zoom);
    return plate;
  }

  const ready = Promise.all(["red-sand", "moon-grotto", "lantern-pass"].map(name => (
    loadImage("assets/" + name + ".jpg").then(fitStage)
  )));

  function rect(g, x, y, w, h, fill) {
    g.fillStyle = fill;
    g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  function poly(g, fill, ...points) {
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) {
      if (i === 0) g.moveTo(points[i], points[i + 1]);
      else g.lineTo(points[i], points[i + 1]);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  function line(g, x1, y1, x2, y2, color, width = 1) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }

  function oval(g, x, y, rx, ry, color) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    g.fill();
  }

  return {W, H, FLOOR, ready, loadImage, rect, poly, line, oval};
})();
