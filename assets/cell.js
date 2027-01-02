// A 3D cell with a quarter cut away, drawn in characters. Each character is one
// ray marched into a small scene and shaded by a single light. Drag to turn it.

import { LOOKS, createSurface, shadeSolid } from "./pixels.js";

const PARTS = {
  wall: { light: "#2a3b39", dark: "#a9bcb9" },
  cytoplasm: { light: "#2a3b39", dark: "#a9bcb9" },
  nucleus: { light: "#bd0a42", dark: "#ff7d9c" },
  mitochondrion: { light: "#b83a00", dark: "#ff9f66" },
  reticulum: { light: "#006c8c", dark: "#58d0f0" },
};
const FPS = 14, PIXEL_FPS = 8; // pixels need more rays, and suit fewer frames
const PIXEL = 4;
const FONT_SIZE = 12, CHAR_H = 12;
const VIEW = 1.16; // half the width of the scene
const FACING = -Math.PI / 4; // the opening looks at the viewer
const LIGHT = [-0.48, 0.62, 0.62];
// Mitochondria lie on the two cut faces: [center, direction along the face]
const MITOCHONDRIA = [
  [[0.03, 0.5, 0.52], [0, 0.5, -0.86]], [[0.03, -0.42, 0.6], [0, 0.8, 0.6]],
  [[0.62, 0.38, 0.03], [0.6, 0.8, 0]], [[0.5, -0.58, 0.03], [0.95, -0.3, 0]],
];
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function capsule(x, y, z, [c, d]) {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const along = clamp(px * d[0] + py * d[1] + pz * d[2], -0.1, 0.1);
  return Math.hypot(px - d[0] * along, py - d[1] * along, pz - d[2] * along) - 0.075;
}

function distance(x, y, z) {
  const lumpy = 1 + 0.025 * Math.sin(4 * x + 1) * Math.sin(5 * y) * Math.sin(4 * z + 2);
  let d = Math.max(Math.hypot(x, y, z) - lumpy, Math.min(x, z)); // minus the quarter x > 0, z > 0
  d = Math.min(d, Math.hypot(x, y, z) - 0.42);
  for (const m of MITOCHONDRIA) d = Math.min(d, capsule(x, y, z, m));
  return d;
}

// What was hit at a point on the surface: a part, and how it is written.
function describe(x, y, z, light, grain) {
  const r = Math.hypot(x, y, z);
  const level = (ramp) => ramp[clamp(Math.floor(light * ramp.length), 0, ramp.length - 1)];
  if (r < 0.435) return ["nucleus", Math.hypot(x - 0.26, y - 0.14, z - 0.24) < 0.17 ? "@" : level("-=o0O8"), 1];
  if (MITOCHONDRIA.some((m) => capsule(x, y, z, m) < 0.02)) return ["mitochondrion", level("=S%#"), 1];
  const onCut = Math.abs(Math.min(x, z)) < 0.02 && r < 0.985;
  if (!onCut) return ["wall", level(".:-=+*#%"), 0.45 + 0.5 * light];
  if (r > 0.9) return ["wall", "#", 1];
  const fold = (r - 0.49) / 0.075;
  if (fold > 0 && fold < 3 && fold % 1 < 0.5 && Math.sin(Math.atan2(y, x + z) * 3 + Math.floor(fold)) > -0.35) return ["reticulum", "~", 0.9];
  return ["cytoplasm", grain > 0.82 ? ":" : grain > 0.5 ? "." : " ", 0.55];
}

export function createCell({ canvas, dark, look = "ascii", paused }) {
  const ctx = canvas.getContext("2d");
  let size = 0, charW = 7, cols = 0, rows = 0, stepX = 7, stepY = CHAR_H;
  const surface = createSurface();
  let pixels = null;
  let time = 0, yaw = 0, pitch = 0.42, spinSpeed = 0;
  let held = null; // the last pointer position while dragging
  let onScreen = false, timer = 0;

  function draw() {
    if (!size) return;
    const turn = FACING + yaw + Math.sin(time * 0.4) * 0.5;
    const cy = Math.cos(turn), sy = Math.sin(turn), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Rotate from the viewer's space into the cell's own.
    const into = (x, y, z) => {
      const y1 = y * cp + z * sp, z1 = -y * sp + z * cp;
      return [x * cy - z1 * sy, y1, x * sy + z1 * cy];
    };
    const ray = into(0, 0, -1), sun = into(...LIGHT);
    ctx.clearRect(0, 0, size, size);
    if (look !== "ascii") pixels.fill(0);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const u = (((col + 0.5) * stepX) / size * 2 - 1) * VIEW;
        const v = (1 - ((row + 0.5) * stepY) / size * 2) * VIEW;
        if (u * u + v * v > 1.08) continue;
        let [x, y, z] = into(u, v, 1.2);
        let travelled = 0, hit = false;
        for (let step = 0; step < 48 && travelled < 2.5; step++) {
          const d = distance(x, y, z);
          if (d < 0.008) { hit = true; break; }
          x += ray[0] * d * 0.9; y += ray[1] * d * 0.9; z += ray[2] * d * 0.9;
          travelled += d * 0.9;
        }
        if (!hit) continue;
        const e = 0.01, here = distance(x, y, z);
        const nx = distance(x + e, y, z) - here, ny = distance(x, y + e, z) - here, nz = distance(x, y, z + e) - here;
        const facing = (nx * sun[0] + ny * sun[1] + nz * sun[2]) / (Math.hypot(nx, ny, nz) || 1);
        const grain = Math.abs(Math.sin(col * 12.9898 + row * 78.233 + Math.floor(time + col * 0.37) * 3.1) * 43758.5453) % 1;
        const light = clamp(0.12 + 0.88 * facing, 0, 0.999);
        const [part, char, alpha] = describe(x, y, z, light, grain);
        if (look !== "ascii") {
          pixels[row * cols + col] = shadeSolid(look, part, PARTS[part][dark ? "dark" : "light"], light, col, row, grain, dark);
          continue;
        }
        if (char === " ") continue;
        ctx.globalAlpha = dark ? alpha : Math.max(alpha, 0.765);
        ctx.fillStyle = PARTS[part][dark ? "dark" : "light"];
        ctx.fillText(char, col * charW, (row + 0.5) * CHAR_H);
      }
    }
    if (look !== "ascii") surface.paint(ctx, PIXEL);
  }

  const fps = () => (look === "ascii" ? FPS : PIXEL_FPS);

  function layout() {
    const pixel = LOOKS[look].size && PIXEL;
    stepX = pixel ?? charW; stepY = pixel ?? CHAR_H;
    cols = Math.ceil(size / stepX);
    rows = Math.ceil(size / stepY);
    if (pixel) pixels = surface.resize(cols, rows);
  }

  function tick() {
    time += 1 / fps();
    if (!held) { yaw += spinSpeed; spinSpeed *= 0.9; }
    draw();
  }

  function schedule() {
    clearInterval(timer);
    timer = 0;
    if (!paused && onScreen && !document.hidden) timer = setInterval(tick, 1000 / fps());
  }

  function resize() {
    const width = canvas.getBoundingClientRect().width;
    if (!width || Math.abs(width - size) < 1) return;
    size = width;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `500 ${FONT_SIZE}px "Atkinson Mono", ui-monospace, monospace`;
    ctx.textBaseline = "middle";
    charW = ctx.measureText("0").width;
    layout();
    draw();
  }

  canvas.addEventListener("pointerdown", (event) => {
    held = { x: event.clientX, y: event.clientY };
    spinSpeed = 0;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!held) return;
    spinSpeed = -(event.clientX - held.x) * 0.008;
    yaw += spinSpeed;
    pitch = clamp(pitch + (event.clientY - held.y) * 0.006, -0.9, 1.1);
    held = { x: event.clientX, y: event.clientY };
    if (paused) draw();
  });
  const release = () => { held = null; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  document.addEventListener("visibilitychange", schedule);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; schedule(); }).observe(canvas);
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    setPaused(value) { paused = value; schedule(); },
    setDark(value) { dark = value; draw(); },
    setLook(value) { look = value; if (size) layout(); draw(); schedule(); },
  };
}
