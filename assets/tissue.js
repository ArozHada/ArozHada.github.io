// A small living tissue drawn on a character grid.
// Cells start unlabelled. Once phenotyped, a cell takes its type's color and
// its cytoplasm is written in the name of the marker that identifies it.

import { LOOKS, createSurface, drawTag as drawPixelTag, shadeCell, tagWidth, TAG_HEIGHT } from "./pixels.js";

export const TYPES = [
  // share: how common the type is. light/dark: brightfield/fluorescence color.
  { name: "Tumor cell", tag: "TUMOR CELL", marker: "PanCK", share: 5, light: "#bd0a42", dark: "#ff7d9c" },
  { name: "Cytotoxic T cell", tag: "T CELL", marker: "CD8", share: 3, light: "#006c8c", dark: "#58d0f0" },
  { name: "Helper T cell", tag: "T CELL", marker: "CD4", share: 2, light: "#12702b", dark: "#7be08a" },
  { name: "B cell", tag: "B CELL", marker: "CD20", share: 2, light: "#835300", dark: "#f7c65b" },
  { name: "Macrophage", tag: "MACROPHAGE", marker: "CD68", share: 2, light: "#b83a00", dark: "#ff9f66" },
  { name: "Endothelial cell", tag: "ENDOTHELIAL", marker: "CD31", share: 1, light: "#2b3fb0", dark: "#9db8ff" },
];
const DECK = TYPES.flatMap((type) => Array(type.share).fill(type));

// strength: opacity of each part, [wall, called wall, nucleus, marker text, dots].
// Dark text on white needs more of it than light text on black.
export const THEMES = {
  light: { paper: "#ffffff", ink: "#2a3b39", weight: 600, strength: [0.9, 1, 1, 0.78, 0.8] },
  dark: { paper: "#0a0e10", ink: "#8fa5a2", weight: 500, strength: [0.6, 0.95, 0.85, 0.55, 0.55] },
};

const FPS = 14;
const FONT_SIZE = 12;
const CHAR_H = 12;
const CALL_SECONDS = 0.7; // time for a label to spread through a cell
const SWAP_SECONDS = 0.6; // one look dissolves into the next
const DIVIDE_SECONDS = 5;
const DEATH_SECONDS = 2.5;
const AUTO_CALL_EVERY = 1.6;
const AUTO_DIVIDE_EVERY = 9;
const TAU = Math.PI * 2;

const random = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const smooth = (t) => t * t * (3 - 2 * t);

// Cheap repeatable noise in 0..1 for a grid position.
export function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createTissue({ canvas, keepClear, dark, look = "ascii", paused }) {
  const ctx = canvas.getContext("2d");
  let theme = dark ? THEMES.dark : THEMES.light;
  let isDark = dark;
  let width = 0, height = 0, charW = 7;
  let cols = 0, rows = 0, stepX = 7, stepY = CHAR_H; // the grid: characters, or art pixels
  const surface = createSurface();
  let pixels = null;
  let old = null, swap = 1; // the look being dissolved, and how far along that is
  let clear = { right: 0, top: 0, bottom: 0 }; // area the headline occupies
  let baseRadius = 60;
  let capacity = 0;
  let cells = [];
  let time = 0;
  let sinceCall = 0, sinceDivide = 0;
  let pointer = null;
  let hovered = null;
  let featured = null; // the cell whose name tag is showing
  let arriving = !paused; // on load, the cells grow in from the headline outward
  let onScreen = true;
  let timer = 0;
  let owner, nearest, second, secondOwner;

  function makeCell(x, y, type = DECK[Math.floor(Math.random() * DECK.length)]) {
    return {
      x, y, vx: 0, vy: 0, type,
      size: type.name === "Tumor cell" ? random(1.05, 1.3) : random(0.78, 1.05),
      a2: random(0.03, 0.1), a3: random(0.02, 0.06),
      p2: random(0, TAU), p3: random(0, TAU), turn: random(-0.25, 0.25),
      nx: random(-0.14, 0.14), ny: random(-0.14, 0.14),
      micronucleus: type.name === "Tumor cell" && Math.random() < 0.35 ? random(0, TAU) : null,
      seed: Math.floor(random(0, 1e6)),
      called: 0, calledUntil: 0,
      sibling: null, split: 1, axis: 0, // split runs 0..1 while dividing
      dying: 0,
      r: 0,
    };
  }

  const colorOf = (type) => (isDark ? type.dark : type.light);
  const setFont = () => { ctx.font = `${theme.weight} ${FONT_SIZE}px "Atkinson Mono", ui-monospace, monospace`; };

  function radiusOf(cell) {
    let r = baseRadius * cell.size;
    // Daughters start at the parent's size, then are smaller, then grow back.
    if (cell.split < 1) r *= 1 - 0.24 * Math.sin(Math.PI * clamp(cell.split * 1.1, 0, 1));
    if (cell.dying) r *= 1 - smooth(cell.dying);
    if (cell.arrives !== undefined) r *= smooth(clamp((time - cell.arrives) / 0.45, 0, 1));
    return r;
  }

  const inHeadline = (x, y, pad) =>
    x < clear.right + pad && y > clear.top - pad && y < clear.bottom + pad;

  function randomSpot(pad) {
    for (let i = 0; i < 60; i++) {
      const x = random(0, width), y = random(0, height);
      if (!inHeadline(x, y, pad)) return [x, y];
    }
    return [width, height];
  }

  function seed() {
    baseRadius = width < 800 ? 46 : clamp(width / 23, 50, 68);
    let free = 0;
    const samples = 2000;
    for (let i = 0; i < samples; i++) {
      if (!inHeadline(random(0, width), random(0, height), 24)) free++;
    }
    const area = (free / samples) * width * height;
    capacity = clamp(Math.round((area * 0.86) / (Math.PI * baseRadius ** 2)), 3, 80);
    cells = Array.from({ length: capacity }, () => makeCell(...randomSpot(baseRadius)));
    hovered = featured = null;
    for (let i = 0; i < 260; i++) move(1 / FPS, 0);
    if (arriving) {
      arriving = false;
      for (const c of cells) c.arrives = time + (Math.hypot(c.x - clear.right, c.y - clear.bottom) / width) * 0.5;
    }
    // Begin with part of the field already phenotyped.
    for (const cell of cells) {
      if (Math.random() < 0.4) {
        cell.called = 1;
        cell.calledUntil = time + random(5, 22);
      }
    }
  }

  function move(dt, wander = 1) {
    for (const cell of cells) cell.r = radiusOf(cell);
    for (let i = 0; i < cells.length; i++) {
      const a = cells[i];
      for (let j = i + 1; j < cells.length; j++) {
        const b = cells[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (a.sibling === b && a.split < 1) {
          // The spindle: pull the daughters apart along the division axis.
          const goal = (a.r + b.r) * smooth(clamp((a.split - 0.25) / 0.65, 0, 1));
          const ux = Math.cos(a.axis), uy = Math.sin(a.axis);
          const fx = (ux * goal - dx) * 0.25, fy = (uy * goal - dy) * 0.25;
          a.x -= fx; a.y -= fy; b.x += fx; b.y += fy;
          continue;
        }
        const overlap = (a.r + b.r) * 0.97 - dist;
        if (overlap > 0) {
          const push = (overlap / dist) * 0.9;
          a.vx -= dx * push; a.vy -= dy * push;
          b.vx += dx * push; b.vy += dy * push;
        }
      }
    }
    for (const c of cells) {
      const heading = Math.sin(time * 0.13 + c.seed) * TAU;
      c.vx += Math.cos(heading) * 2.2 * wander;
      c.vy += Math.sin(heading) * 2.2 * wander;

      // Keep clear of the headline by the shorter way out, right or down.
      const pad = c.r + 32;
      if (inHeadline(c.x, c.y, pad)) {
        const right = clear.right + pad - c.x;
        const down = clear.bottom + pad - c.y;
        if (right < down && clear.right + pad < width) c.vx += right * 1.2;
        else c.vy += down * 1.2;
      }
      // Cells may hang over the edge of the field, as they do under a scope.
      const hang = c.r * 0.35;
      if (c.x < hang) c.vx += hang - c.x;
      if (c.x > width - hang) c.vx -= c.x - width + hang;
      if (c.y < hang) c.vy += hang - c.y;
      if (c.y > height - hang) c.vy -= c.y - height + hang;

      c.x += clamp(c.vx, -90, 90) * dt;
      c.y += clamp(c.vy, -90, 90) * dt;
      c.vx *= 0.8; c.vy *= 0.8;
    }
  }

  function call(cell, seconds = random(12, 20)) {
    cell.calledUntil = Math.max(cell.calledUntil, time + seconds);
    featured = cell;
  }

  function divide(cell) {
    if (cell.split < 1 || cell.dying) return;
    const twin = makeCell(cell.x, cell.y, cell.type);
    Object.assign(twin, { size: cell.size, called: cell.called, calledUntil: cell.calledUntil });
    cell.micronucleus = null;
    cell.sibling = twin; twin.sibling = cell;
    cell.split = twin.split = 0;
    cell.axis = random(0, TAU); twin.axis = cell.axis + Math.PI;
    cells.push(twin);
    // Keep the population steady: an undisturbed cell makes room.
    const living = cells.filter((c) => !c.dying);
    if (living.length > capacity) {
      const idle = living.filter((c) => c.split >= 1 && c !== hovered && c !== featured);
      if (idle.length) idle[Math.floor(Math.random() * idle.length)].dying = 0.001;
    }
  }

  function step(dt) {
    time += dt;
    for (const c of cells) {
      c.p2 += c.turn * dt; c.p3 -= c.turn * 0.7 * dt;
      if (c.split < 1) {
        c.split = Math.min(1, c.split + dt / DIVIDE_SECONDS);
        if (c.split === 1) c.sibling = null;
      }
      if (c.dying) c.dying += dt / DEATH_SECONDS;
      const target = time < c.calledUntil ? 1 : 0;
      c.called = clamp(c.called + Math.sign(target - c.called) * dt / CALL_SECONDS, 0, 1);
    }
    cells = cells.filter((c) => c.dying < 1);
    if (featured && (featured.dying || time > featured.calledUntil)) featured = null;

    sinceCall += dt; sinceDivide += dt;
    if (sinceCall > AUTO_CALL_EVERY && !hovered) {
      sinceCall = 0;
      const open = cells.filter((c) => !c.called && !c.dying && visible(c));
      if (open.length) call(open[Math.floor(Math.random() * open.length)], random(10, 18));
    }
    if (sinceDivide > AUTO_DIVIDE_EVERY) {
      sinceDivide = 0;
      const ready = cells.filter((c) => c.split >= 1 && !c.dying && c !== hovered && visible(c));
      if (ready.length) divide(ready[Math.floor(Math.random() * ready.length)]);
    }
    move(dt);
    findHovered();
  }

  const visible = (c) => c.x > 0 && c.y > 0 && c.x < width && c.y < height;

  function findHovered() {
    hovered = null;
    if (!pointer) return;
    let best = 1;
    for (const c of cells) {
      if (c.dying) continue;
      const d = Math.hypot(pointer.x - c.x, pointer.y - c.y) / (c.r || 1);
      if (d < best) { best = d; hovered = c; }
    }
    if (hovered) call(hovered);
  }

  // ---- drawing ----

  // For every character, find the closest cell and the runner-up. Distance is
  // measured in cell radii, so below 1 means inside.
  function rasterize() {
    const snap = look === "ascii" ? 0 : stepX; // sprites move by whole pixels
    owner.fill(-1); secondOwner.fill(-1);
    nearest.fill(9); second.fill(9);
    cells.forEach((c, index) => {
      const cx = snap ? Math.round(c.x / snap) * snap : c.x, cy = snap ? Math.round(c.y / snap) * snap : c.y;
      const reach = c.r * 1.2;
      const x0 = Math.max(0, Math.floor((cx - reach) / stepX));
      const x1 = Math.min(cols - 1, Math.ceil((cx + reach) / stepX));
      const y0 = Math.max(0, Math.floor((cy - reach) / stepY));
      const y1 = Math.min(rows - 1, Math.ceil((cy + reach) / stepY));
      const wobble = c.split < 1 ? smooth(Math.abs(c.split * 2 - 1)) : 1; // round up to divide
      // The wobble is worked out with angle sums: this runs for every pixel, and
      // trigonometry there would be most of the work.
      const a2c = wobble * c.a2 * Math.cos(c.p2), a2s = wobble * c.a2 * Math.sin(c.p2);
      const a3c = wobble * c.a3 * Math.cos(c.p3), a3s = wobble * c.a3 * Math.sin(c.p3);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = (x + 0.5) * stepX - cx, dy = (y + 0.5) * stepY - cy;
          const far = Math.sqrt(dx * dx + dy * dy);
          if (far > reach) continue;
          const u = dx / (far || 1), v = dy / (far || 1); // cosine and sine of the angle
          const edge = c.r * (1 + (u * u - v * v) * a2c - 2 * u * v * a2s + (4 * u * u - 3) * u * a3c - (3 - 4 * v * v) * v * a3s);
          const d = far / (edge || 1);
          const i = y * cols + x;
          if (d < nearest[i]) {
            second[i] = nearest[i]; secondOwner[i] = owner[i];
            nearest[i] = d; owner[i] = index;
          } else if (d < second[i]) {
            second[i] = d; secondOwner[i] = index;
          }
        }
      }
    });
  }

  function membraneChar(dx, dy) {
    // The wall runs at a right angle to the direction from the center.
    const a = ((Math.atan2(dy, dx) + TAU) % Math.PI) / Math.PI;
    if (a < 0.14 || a > 0.86) return "|";
    if (a < 0.38) return "/";
    if (a > 0.62) return "\\";
    return dy < 0 ? "-" : "_";
  }

  // Position relative to the nucleus, in cell radii.
  function inNucleus(c, u, v) {
    if (c.split >= 1) return [u - c.nx, v - c.ny];
    const along = Math.cos(c.axis) * u + Math.sin(c.axis) * v;
    const across = -Math.sin(c.axis) * u + Math.cos(c.axis) * v;
    const condensed = clamp(Math.min(c.split * 8, (1 - c.split) * 4), 0, 1);
    return [
      along * (1 + 1.4 * condensed) - c.nx * (1 - condensed),
      across * (1 - 0.25 * condensed) - c.ny * (1 - condensed),
    ];
  }

  function draw() {
    rasterize();
    ctx.clearRect(0, 0, width, height);
    if (look === "ascii") drawCharacters();
    else drawPixels();
    if (swap < 1) {
      // Blocks of the old look give way in a scattered order.
      const block = 20;
      ctx.save();
      ctx.beginPath();
      for (let y = 0; y * block < height; y++) {
        for (let x = 0; x * block < width; x++) if (hash(x, y, 7) > swap) ctx.rect(x * block, y * block, block, block);
      }
      ctx.clip();
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(old, 0, 0, width, height);
      ctx.restore();
    }
  }

  function drawPixels() {
    pixels.fill(0);
    const flicker = Math.floor(time * 3);
    const p = {};
    const organelles = cells.map((c) => [0, 1, 2, 3].map((k) => {
      const a = c.seed + k * 1.7;
      return { x: Math.cos(a) * 0.68, y: Math.sin(a) * 0.68, c: Math.cos(a * 2.3), s: Math.sin(a * 2.3) };
    }));
    const at = (x, y) => {
      const i = y * cols + x;
      return x < 0 || y < 0 || x >= cols || y >= rows ? -2 : nearest[i] < 1 ? owner[i] : -1;
    };
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (nearest[i] >= 1) continue;
        const me = owner[i], c = cells[me], r = c.r || 1;
        const dx = (x + 0.5) * stepX - Math.round(c.x / stepX) * stepX, dy = (y + 0.5) * stepY - Math.round(c.y / stepY) * stepY;
        const grain = hash(x, y, c.seed);
        const live = hash(x, y, c.seed + Math.floor(flicker * (0.3 + grain) + grain * 9));
        if (c.dying && grain < c.dying * 1.1) continue; // it comes apart pixel by pixel
        // One pixel of outline: against the ground, and once between neighbors.
        const differs = (k) => k !== -2 && k !== me && !(k >= 0 && cells[k] === c.sibling && c.split < 0.62);
        const right = at(x + 1, y), below = at(x, y + 1);
        p.edge = differs(right) || differs(below) || at(x - 1, y) === -1 || at(x, y - 1) === -1;
        p.x = x; p.y = y; p.u = dx / r; p.v = dy / r; p.d = nearest[i];
        p.grain = grain; p.live = live; p.seed = c.seed;
        p.angle = Math.atan2(dy, dx);
        p.called = c.called > 0 && p.d < c.called * 1.1 + (grain - 0.5) * 0.25 * (1 - c.called);
        p.color = p.called ? colorOf(c.type) : (!isDark && LOOKS[look].plain) || theme.ink;
        p.dividing = c.split < 1;
        p.featured = c === featured;
        const [nu, nv] = inNucleus(c, p.u, p.v);
        p.nu = nu / 0.42; p.nv = nv / 0.42; p.n = Math.hypot(p.nu, p.nv);
        p.satellite = c.micronucleus !== null &&
          Math.hypot(p.u - Math.cos(c.micronucleus) * 0.62 - c.nx, p.v - Math.sin(c.micronucleus) * 0.62 - c.ny) < 0.12;
        p.organelle = false;
        if (!p.dividing && p.d > 0.45) {
          for (const o of organelles[me]) {
            const ox = p.u - o.x, oy = p.v - o.y;
            if (Math.abs(ox * o.c + oy * o.s) < 0.13 && Math.abs(oy * o.c - ox * o.s) < 0.055) { p.organelle = true; break; }
          }
        }
        pixels[i] = shadeCell(look, p, isDark);
      }
    }
    if (featured && featured.called > 0.5 && visible(featured)) {
      const text = `${featured.type.marker}+ ${featured.type.tag}`;
      const [x, y] = tagSpot(featured, tagWidth(text) * stepX, TAG_HEIGHT * stepY);
      drawPixelTag(pixels, cols, rows, text, Math.round(x / stepX), Math.round(y / stepY), colorOf(featured.type), theme.paper);
    }
    surface.paint(ctx, stepX);
  }

  function drawCharacters() {
    const groups = new Map(); // one fillStyle and alpha per group
    const put = (char, x, y, color, alpha) => {
      const key = color + alpha;
      let group = groups.get(key);
      if (!group) groups.set(key, (group = { color, alpha, items: [] }));
      group.items.push(char, x, y);
    };
    const [wall, calledWall, nucleusInk, label, dots] = theme.strength;
    const flicker = Math.floor(time * 3);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const d = nearest[i];
        if (d >= 1) continue;
        const c = cells[owner[i]];
        const dx = (x + 0.5) * charW - c.x, dy = (y + 0.5) * CHAR_H - c.y;
        const r = c.r || 1;
        const grain = hash(x, y, c.seed);
        // Each character changes on its own beat, so the field shimmers.
        const live = hash(x, y, c.seed + Math.floor(flicker * (0.3 + grain) + grain * 9));
        // Labels spread outward from the nucleus.
        const isCalled = c.called > 0 && d < c.called * 1.1 + (grain - 0.5) * 0.25 * (1 - c.called);
        const color = isCalled ? colorOf(c.type) : theme.ink;

        if (c.dying) {
          if (live > c.dying * 0.8 + 0.1) put(live > 0.6 ? "*" : ".", x, y, color, 0.6);
          continue;
        }

        const dividing = c.split < 1;
        const other = secondOwner[i] >= 0 ? cells[secondOwner[i]] : null;
        const touching = other && second[i] - d < 9 / r &&
          !(dividing && other === c.sibling && c.split < 0.62);
        if (d > 1 - (Math.abs(dy) > Math.abs(dx) ? CHAR_H : charW) / r || touching) {
          put(membraneChar(dx, dy), x, y, color, isCalled ? calledWall : wall);
          continue;
        }

        // Nucleus, condensed into a plate across the axis during division.
        const nucleus = 0.4;
        const n = Math.hypot(...inNucleus(c, dx / r, dy / r));
        if (n < nucleus) {
          const dense = dividing ? "#%@" : n > nucleus - 0.1 ? "o0c" : "08@O%";
          put(dense[Math.floor(live * dense.length)], x, y, color, isCalled ? 1 : nucleusInk);
          continue;
        }
        if (c.micronucleus !== null) {
          const mx = dx / r - Math.cos(c.micronucleus) * 0.62 - c.nx;
          const my = dy / r - Math.sin(c.micronucleus) * 0.62 - c.ny;
          if (Math.hypot(mx, my) < 0.11) { put("@", x, y, color, 1); continue; }
        }

        if (isCalled) {
          const word = c.type.marker + " ";
          // Count from the cell's own center so the text travels with it.
          const col = x - Math.round(c.x / charW) + (y - Math.round(c.y / CHAR_H)) * 2 + 600;
          const char = word[col % word.length];
          if (char !== " ") put(char, x, y, color, live > 0.93 ? 1 : label);
        } else if (live > 0.55) {
          put(live > 0.9 ? ":" : live > 0.82 ? "," : ".", x, y, color, dots);
        }
      }
    }

    for (const { color, alpha, items } of groups.values()) {
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      for (let k = 0; k < items.length; k += 3) {
        ctx.fillText(items[k], items[k + 1] * charW, items[k + 2] * CHAR_H + CHAR_H / 2);
      }
    }
    ctx.globalAlpha = 1;
    if (featured && featured.called > 0.5 && visible(featured)) drawTag(featured);
  }

  function drawTag(c) {
    const text = ` ${c.type.marker}+ ${c.type.name.replace(/^[A-Z](?=[a-z])/, (l) => l.toLowerCase())}${c.micronucleus !== null ? ", micronucleus" : ""} `;
    const w = text.length * charW;
    const [x, y] = tagSpot(c, w, 20);
    ctx.fillStyle = colorOf(c.type);
    ctx.fillRect(x, y, w, 20);
    ctx.fillStyle = theme.paper;
    ctx.fillText(text, x, y + 10.5);
  }

  function tagSpot(c, w, h) {
    const x = clamp(c.x - w / 2, 4, width - w - 4);
    // Above the cell, or below it when that would leave the field or hit the headline.
    let y = Math.min(c.y, c.sibling ? c.sibling.y : c.y) - c.r - h;
    if (y < 4 || (x < clear.right + 8 && y < clear.bottom + 8 && y + h > clear.top)) y = c.y + c.r + 2;
    return [x, clamp(y, 4, height - h - 4)];
  }

  // ---- lifecycle ----

  function layout() {
    const { size } = LOOKS[look];
    stepX = size ?? charW; stepY = size ?? CHAR_H;
    cols = Math.ceil(width / stepX);
    rows = Math.ceil(height / stepY);
    owner = new Int16Array(cols * rows);
    secondOwner = new Int16Array(cols * rows);
    nearest = new Float32Array(cols * rows);
    second = new Float32Array(cols * rows);
    if (size) pixels = surface.resize(cols, rows);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const changed = Math.abs(box.width - width) > 1 || Math.abs(box.height - height) > 1;
    if (!changed) return;
    width = box.width; height = box.height;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    setFont();
    ctx.textBaseline = "middle";
    charW = ctx.measureText("0").width;
    layout();
    const t = keepClear.getBoundingClientRect();
    // Nothing above the headline either: only a stray cell or two would fit.
    clear = { right: t.right - box.left, top: -height, bottom: t.bottom - box.top };
    seed();
    draw();
  }

  function tick() {
    step(1 / FPS);
    if (swap < 1) swap = Math.min(1, swap + 1 / FPS / SWAP_SECONDS);
    draw();
  }

  function schedule() {
    clearInterval(timer);
    timer = 0;
    if (!paused && onScreen && !document.hidden) timer = setInterval(tick, 1000 / FPS);
  }

  function track(event) {
    const box = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
    const before = hovered;
    findHovered();
    if (paused && hovered && hovered !== before) {
      hovered.called = 1; // no animation: show the result at once
      draw();
    }
  }
  canvas.addEventListener("pointermove", track);
  canvas.addEventListener("pointerleave", () => { pointer = hovered = null; });
  canvas.addEventListener("click", (event) => {
    track(event);
    if (hovered && !paused) divide(hovered);
    if (event.pointerType === "touch") pointer = hovered = null;
  });
  document.addEventListener("visibilitychange", schedule);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; schedule(); }).observe(canvas);
  new ResizeObserver(resize).observe(canvas);

  resize();
  schedule();

  return {
    get paused() { return paused; },
    setPaused(value) { paused = value; schedule(); },
    setLook(value) {
      if (value === look) return;
      if (width && timer) {
        old = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
        old.getContext("2d").drawImage(canvas, 0, 0);
        swap = 0;
      } else swap = 1;
      look = value;
      if (!width) return;
      layout();
      draw();
    },
    setDark(value) {
      isDark = value;
      theme = value ? THEMES.dark : THEMES.light;
      setFont();
      if (width) draw();
    },
  };
}
