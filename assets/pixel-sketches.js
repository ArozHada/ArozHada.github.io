// The section sketches as pixel art. Each has the same name, length and story as
// its ASCII version in sketches.js, drawn on a 96 by 72 grid of art pixels.
// Scenes name a color and a tone; pixels.js decides how each look renders them.

import { TYPES, THEMES, hash } from "./tissue.js";
import { LOOKS, drawText, shadeCell, textWidth, toneColor } from "./pixels.js";

export const WIDTH = 96, HEIGHT = 72;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const mixed = (a, b, t) => a + (b - a) * t;

function createPen(data, look, dark, time) {
  const mode = dark ? "dark" : "light";
  const colors = { ink: THEMES[mode].ink, plain: (!dark && LOOKS[look].plain) || THEMES[mode].ink };
  for (const type of TYPES) colors[type.marker] = type[mode];
  colors.accent = colors.PanCK;
  const beat = Math.floor(time * 3);
  const put = (x, y, color, tone = "core") => {
    if (tone === "snow") tone = dark ? "glint" : "shade"; // white would vanish on white
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
    data[y * WIDTH + x] = toneColor(look, colors[color], tone, dark, hash(x, y, beat));
  };
  const pen = {
    put,
    rect(x, y, w, h, color, tone) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, color, tone);
    },
    frame(x, y, w, h, color, tone = "edge") {
      for (let i = 0; i < w; i++) { put(x + i, y, color, tone); put(x + i, y + h - 1, color, tone); }
      for (let j = 1; j < h - 1; j++) { put(x, y + j, color, tone); put(x + w - 1, y + j, color, tone); }
    },
    // A raised block: lit along the top, shaded along the bottom.
    block(x, y, w, h, color) {
      if (w < 1 || h < 1) return;
      pen.rect(x, y, w, h, color, "core");
      pen.rect(x, y, w, 1, color, "coreLit");
      if (h > 2) pen.rect(x, y + h - 1, w, 1, color, "coreShade");
    },
    panel(x, y, w, h, color = "ink") {
      pen.rect(x, y, w, h, color, look === "scope" ? "shade" : dark ? "body" : "lit");
      if (look !== "scope") pen.rect(x + 1, y + h - 2, w - 2, 1, color, "shade");
      pen.frame(x, y, w, h, color);
    },
    // The corners a detector draws around what it found.
    found(x, y, w, h, color = "accent") {
      const arm = Math.max(2, Math.round(Math.min(w, h) / 4));
      for (let k = 0; k < arm; k++) {
        for (const [px, py] of [[k, 0], [0, k], [w - 1 - k, 0], [w - 1, k], [k, h - 1], [0, h - 1 - k], [w - 1 - k, h - 1], [w - 1, h - 1 - k]]) put(x + px, y + py, color, "mark");
      }
    },
    line(x0, y0, x1, y1, color, tone, every = 1) {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let k = 0; k <= steps; k += every) put(mixed(x0, x1, k / steps), mixed(y0, y1, k / steps), color, tone);
    },
    ball(cx, cy, r, color) {
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          const u = (x - cx) / r, v = (y - cy) / r;
          if (Math.hypot(u, v) * r > r - 0.35) continue; // a hair under, or each side grows a stray pixel
          const lit = Math.hypot(u + 0.35, v + 0.4) < 0.34, far = Math.hypot(u + 0.25, v + 0.3) > 0.95;
          put(x, y, color, lit ? "coreLit" : far ? "coreShade" : "core");
        }
      }
    },
    // A cell, shaded exactly as in the hero. called: 0 to 1, how far its label has spread.
    cell(cx, cy, r, { type, called = 0, seed = 1, outlined = false, stretch = 1, plate = 0, shift = [-0.06, -0.06], within, seam = true }) {
      const reach = Math.ceil(r * 1.15 * stretch);
      for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
        for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
          if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT || (within && !within(x))) continue;
          const dx = x - cx, dy = y - cy, angle = Math.atan2(dy, dx);
          const edgeAt = r * (1 + 0.05 * Math.cos(2 * angle + seed) + 0.03 * Math.cos(3 * angle + seed * 2));
          const u = dx / stretch / edgeAt, v = dy / edgeAt, d = Math.hypot(u, v);
          if (d > 1 - 0.3 / r) continue;
          const nu = (u - shift[0]) * (1 + 1.6 * plate) / 0.42, nv = (v - shift[1]) * (1 - 0.3 * plate) / 0.42;
          const grain = hash(x, y, seed), isCalled = called > 0 && d < called * 1.1 + (grain - 0.5) * 0.2 * (1 - called);
          let organelle = false;
          if (r > 8 && !plate) {
            for (let k = 0; k < 3; k++) {
              const a = seed + k * 2.1;
              if (Math.abs(u - Math.cos(a) * 0.68) < 0.12 && Math.abs(v - Math.sin(a) * 0.68) < 0.06) organelle = true;
            }
          }
          data[y * WIDTH + x] = shadeCell(look, {
            x, y, u, v, d, nu, nv, n: Math.hypot(nu, nv), angle, seed, grain, organelle,
            live: hash(x, y, seed + beat), edge: d > 1 - 1.35 / r || (within && seam && (!within(x + 1) || !within(x - 1)) && Math.abs(dx) < r * 1.2),
            called: isCalled, color: isCalled ? colors[type] : colors.plain,
            dividing: plate > 0, satellite: false, featured: outlined,
          }, dark);
        }
      }
    },
    text(x, y, string, color = "ink", centered = false) {
      const left = centered ? Math.round(clamp(x - textWidth(string) / 2, 0, WIDTH - textWidth(string))) : x;
      drawText(data, WIDTH, HEIGHT, string, left, Math.round(y), toneColor(look, colors[color], "mark", dark, 0));
    },
    // Rows of a small picture. Each letter picks a [color, tone]; spaces are clear.
    picture(x, y, rows, key) {
      rows.forEach((row, j) => [...row].forEach((c, i) => { if (key[c]) put(x + i, y + j, ...key[c]); }));
    },
  };
  return pen;
}

const INVADER = [
  ["  #     #  ", "   #   #   ", "  #######  ", " ## ### ## ", "###########", "# ####### #", "# #     # #", "   ## ##   "],
  ["  #     #  ", "#  #   #  #", "# ####### #", "### ### ###", "###########", " ######### ", "  #     #  ", " #       # "],
];
const SHIP = ["      *      ", "     ***     ", "     ###     ", " ########### ", "#############", "#############", "ooooooooooooo"];
const BURST = ["  #   #   #", "#   #   #  ", "  #   #   #", "#    #    #", "  #   #  # ", "#   #   #  "];
const PEAKS = ["        ww          ", "       wwww         ", "      wwwwss   w    ", "     mmwwmsss www   ", "    mmmmmssssmwwss  ", "   mmmmmmssssmmmsss ", "  mmmmmmmmssssmmmsss", " mmmmmmmmmmssssmmsss", "mmmmmmmmmmmmssssmsss"];
const CAP = ["       ##       ", "    ########    ", "################", "    ########  o ", "   o  ####  o o ", "   oooooooooo o ", "   oooooooooo oo", "     oooooo     "];
const CASTLE = ["    r         ", "   rrr        ", "  rrrrr  # # #", "  #####  #####", "  ##o##  ##o##", "  #############", "  ####ooo######", "  ####ooo######", "  ####ooo######"];
const TROPHY = ["#######", "#o###o#", " o###o ", "  ###  ", "   #   ", "  ###  "];

export const SCENES = {
  research(pen, t) {
    const scan = (t / 4) * WIDTH;
    const cells = [[17, 17, 14, "CD8", 1], [46, 46, 16, "PanCK", 4], [78, 21, 13, "CD20", 2]];
    for (const [x, y, r, type, seed] of cells) {
      const passed = ((scan - x) / WIDTH) * 4;
      const called = t > 8.4 ? 1 - (t - 8.4) * 2 : clamp(passed / 0.5);
      pen.cell(x, y, r, { type, seed, called, outlined: called === 1 && scan - x < 30 });
      if (called > 0.9) pen.text(x, y + r + 3, type, type, true);
    }
    if (scan < WIDTH) {
      for (let y = 0; y < HEIGHT; y++) {
        pen.put(scan, y, "accent", "mark");
        if (y % 2) pen.put(scan - 1, y, "accent", "core");
        if (y % 4 === 1) pen.put(scan - 3, y, "accent", "coreShade");
      }
    }
  },

  papers(pen, t) {
    pen.panel(14, 0, 68, 72);
    let left = t * 46;
    const write = (x, y, w, h, color, tone) => {
      const n = Math.floor(clamp(left, 0, w));
      pen.rect(x, y, n, h, color, tone);
      if (n > 0 && n < w) pen.rect(x + n, y - 1, 1, h + 2, "accent", "mark");
      left -= w;
    };
    write(20, 7, 46, 3, "accent", "core");
    write(20, 12, 30, 3, "accent", "core");
    for (const [y, w] of [[20, 54], [24, 50], [28, 54], [32, 36]]) write(20, y, w, 1, "ink", "core");
    const figure = ease((t - 5.6) / 0.8), grow = ease((t - 6.2) / 1.4);
    if (figure > 0) {
      pen.cell(32, 53, 11 * figure, { type: "CD8", called: grow, seed: 3 });
      pen.line(50, 42, 50, 65, "ink", "core");
      pen.line(50, 65, 76, 65, "ink", "core");
      [["CD20", 8], ["CD4", 13], ["accent", 20]].forEach(([color, tall], k) => {
        const h = Math.round(tall * grow);
        pen.block(53 + k * 8, 65 - h, 6, h, color);
      });
    }
  },

  projects(pen, t) {
    const layers = [[7, [14, 36, 58]], [48, [6, 21, 36, 51, 66]], [88, [24, 48]]];
    const pulse = (t % 2) / 2, round = Math.floor(t / 2);
    const head = pulse * 2; // which gap between layers the signal is crossing
    for (let k = 0; k < 2; k++) {
      const [x0, from] = layers[k], [x1, to] = layers[k + 1];
      from.forEach((a, i) => to.forEach((b, j) => {
        if (Math.abs(a - b) > 31) return;
        pen.line(x0, a, x1, b, "ink", "body");
        const along = head - k;
        if ((i + j + round) % 3 || along < 0 || along > 1) return;
        for (let n = 0; n < 4; n++) {
          const s = along - n * 0.04;
          if (s > 0) pen.rect(mixed(x0, x1, s) - 1, mixed(a, b, s) - 1, n ? 1 : 3, n ? 1 : 3, "accent", n ? "core" : "coreLit");
        }
      }));
    }
    layers.forEach(([x, rows], k) => rows.forEach((y, i) => {
      const on = Math.abs(head - k) < 0.22 && (i + round + k) % 2 === 0;
      pen.ball(x, y, on ? 6 : 5, on ? "accent" : ["CD8", "plain", "CD20"][k]);
    }));
  },

  benchmark(pen, t) {
    const scores = [44, 64, 28, 74, 52], ranks = [3, 1, 4, 0, 2], colors = ["CD8", "CD4", "CD31", "accent", "CD20"];
    const sort = ease((t - 2.8) / 1.2);
    pen.line(7, 0, 7, 71, "ink", "core");
    scores.forEach((score, k) => {
      const y = Math.round(mixed(k, ranks[k], sort) * 15) + 1, best = ranks[k] === 0;
      pen.text(1, y + 3, "ABCDE"[k], best && t > 4 ? "accent" : "ink");
      const w = Math.round(score * ease((t - k * 0.2) / 1.6));
      pen.block(9, y, w, 11, colors[k]);
      if (best && t > 4) pen.picture(9 + w + 3, y + 2 - (Math.floor(t * 3) % 4 === 0 ? 1 : 0), TROPHY, { "#": ["CD20", "core"], o: ["CD20", "coreShade"] });
    });
  },

  expert(pen, t) {
    const [type, markers, answer] = [
      ["CD8", ["CD3+", "CD8+", "CD20-"], "CYTOTOXIC T CELL"], ["CD20", ["CD3-", "CD20+", "CD68-"], "B CELL"], ["CD68", ["CD3-", "CD68+", "PanCK-"], "MACROPHAGE"],
    ][Math.floor(t / 3.5) % 3];
    const now = t % 3.5;
    pen.cell(23, 24, 20, { type, seed: 2 + Math.floor(t / 3.5), called: clamp((now - 1.9) / 0.5) });
    markers.forEach((marker, k) => {
      if (now < 0.2 + k * 0.3) return;
      const y = 8 + k * 13, positive = marker.endsWith("+");
      if (positive) pen.block(54, y, 7, 7, marker === "CD3+" ? "CD4" : type);
      else pen.frame(54, y, 7, 7, "ink", "core");
      pen.text(65, y + 1, marker);
    });
    pen.panel(0, 54, 96, 17, now > 1.8 ? type : "ink");
    if (now > 1.2 && now < 1.8) for (let k = 0; k < 3; k++) pen.rect(7 + k * 6, 61 - (Math.floor(now * 8) % 3 === k ? 2 : 0), 3, 3, "ink", "core");
    if (now >= 1.8) pen.text(7, 60, answer.slice(0, Math.floor((now - 1.8) * 22)), type);
  },

  micronuclei(pen, t) {
    for (const [x, y, r] of [[18, 18, 14], [66, 15, 13], [46, 45, 16]]) pen.ball(x, y, r, "CD31");
    const found = [[37, 12, 3], [88, 23, 3], [22, 47, 3], [70, 52, 4]].filter(([x, y, r], k) => {
      pen.ball(x, y, r, "CD31");
      const age = t - 1 - k * 0.9, hit = age > 0 && t < 7.6;
      const grow = Math.round(4 * (1 - ease(age / 0.25))); // the box closes in on it
      if (hit) pen.found(x - r - 3 - grow, y - r - 3 - grow, 2 * (r + 3 + grow) + 1, 2 * (r + 3 + grow) + 1);
      return hit;
    });
    if (found.length) pen.text(0, 66, `${found.length} MICRONUCLE${found.length > 1 ? "I" : "US"}`, "accent");
  },

  events(pen, t) {
    // Division
    const x = 23, y = 28, plate = ease((t - 1.2) / 0.5) * (1 - ease((t - 5) / 0.8));
    const apart = ease((t - 3) / 2.2), r = 16 - 6 * apart;
    if (apart === 0) pen.cell(x, y, r, { type: "accent", called: 1, seed: 5, plate });
    else {
      const gap = apart * 11;
      for (const side of [-1, 1]) {
        pen.cell(x + side * gap, y, r, {
          type: "accent", called: 1, seed: 5, plate, shift: [0, 0],
          within: (px) => (side < 0 ? px < x : px >= x), seam: apart > 0.6,
        });
      }
    }
    if (t > 1.6 && t < 8.4) { pen.found(0, 8, 47, 41); pen.text(23, 54, "MITOSIS", "accent", true); }

    // Apoptosis: it shrinks, then falls apart
    const age = t - 3.4, ax = 73;
    if (age < 2.2) {
      const shrink = ease(age / 1.8);
      pen.cell(ax, y, 15 - 6 * shrink, { type: "CD68", called: 1, seed: 2 });
    } else {
      const spread = ease((age - 2.2) / 1.6);
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4, far = (3 + (k % 3) * 3) * (1 + spread), size = [3.4, 2.5, 1.9][k % 3] * (1 - spread * 0.35);
        pen.ball(ax + Math.cos(a) * far, y + Math.sin(a) * far, size, "CD68");
      }
    }
    if (age > 0.6 && t < 8.4) { pen.found(51, 8, 45, 41, "CD68"); pen.text(ax, 54, "APOPTOSIS", "CD68", true); }
  },

  documents(pen, t) {
    const look = (t - 1.2) * 5;
    pen.panel(0, 0, 96, 11);
    const query = [[5, 9], [17, 15], [35, 10], [48, 17]];
    query.forEach(([x, w], k) => pen.rect(x, 5, Math.floor(clamp(t * 50 - x, 0, w)), 2, "ink", "core"));
    for (let p = 0; p < 3; p++) {
      const x = 2 + p * 33;
      pen.panel(x, 16, 26, 34);
      for (let k = 0; k < 3; k++) {
        const line = p * 3 + k, hit = (line === 2 || line === 4) && look > line + 0.5;
        pen.rect(x + 4, 22 + k * 9, 18, hit ? 4 : 2, hit ? "accent" : "ink", "core");
        if (!hit) pen.rect(x + 4, 25 + k * 9, [14, 10, 16][(line * 2) % 3], 1, "ink", "core");
      }
    }
    if (look > 0 && look < 9) {
      const p = Math.floor(look / 3), cx = 2 + p * 33 + 17, cy = 23 + (look % 3) * 9; // a magnifying glass reads each page
      for (let a = 0; a < 40; a++) pen.put(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, "CD8", "mark");
      for (let k = 0; k < 6; k++) pen.rect(cx + 5 + k, cy + 5 + k, 2, 2, "CD8", "core");
    }
    if (t > 3.4) {
      pen.panel(0, 56, 96, 15, "accent");
      let left = (t - 3.4) * 50;
      for (const [x, y, w] of [[5, 60, 56], [5, 65, 78]]) { pen.rect(x, y, Math.floor(clamp(left, 0, w)), 2, "accent", "core"); left -= w; }
    }
  },

  retina(pen, t) {
    const cx = 47, cy = 35.5, r = 35;
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1) pen.put(x, y, "CD68", d > 0.97 ? "edge" : d > 0.84 ? "shade" : Math.hypot(x - 66, y - 34) < 14 ? "lit" : "body");
      }
    }
    // Vessels arch over and under the macula, each with a branch.
    const vessel = (points, tone) => {
      const [a, b, c] = points;
      for (let s = 0; s <= 1; s += 0.012) {
        const q = (i) => (1 - s) ** 2 * a[i] + 2 * s * (1 - s) * b[i] + s * s * c[i];
        pen.put(q(0), q(1), "accent", tone);
        if (s < 0.45) pen.put(q(0), q(1) + 1, "accent", tone);
      }
    };
    vessel([[68, 34], [54, 4], [22, 17]], "core");
    vessel([[68, 38], [54, 68], [22, 55]], "core");
    vessel([[56, 17], [44, 20], [32, 27]], "coreShade");
    vessel([[56, 55], [44, 52], [30, 45]], "coreShade");
    vessel([[69, 33], [72, 18], [64, 8]], "coreShade");
    vessel([[69, 39], [72, 54], [64, 64]], "coreShade");
    pen.ball(68, 36, 6, "CD20");
    const lesions = [[25, 34, 5, 3.5], [47, 26, 4, 3], [40, 44, 5, 3], [56, 45, 3, 2.5]];
    lesions.forEach(([lx, ly, w, h], k) => {
      const done = t > 7.5 ? 0 : clamp((t - 1 - k * 1.1) / 0.8);
      for (let y = -Math.ceil(h * 1.6); y <= h * 1.6; y++) {
        for (let x = -Math.ceil(w * 1.6); x <= w * 1.6; x++) {
          const a = Math.atan2(y, x), d = Math.hypot(x / w, y / h) * (1 + 0.12 * Math.sin(3 * a + k * 2));
          const turn = (a + Math.PI) / (2 * Math.PI); // the outline is traced around it
          if (d < 1) pen.put(lx + x, ly + y, done === 1 ? "CD8" : "CD20", done === 1 ? "core" : "coreLit");
          else if (d < 1.36 && turn < done) pen.put(lx + x, ly + y, "CD8", "mark");
        }
      }
    });
  },

  invaders(pen, t) {
    const shot = Math.floor(t / 1.5), within = (t / 1.5) % 1;
    const march = (at) => [0, 1, 2, 3, 2, 1][Math.floor(at * 1.4) % 6] * 7;
    const spot = (k, at) => [march(at) + (k % 3) * 26 + 2, k < 3 ? 18 : 3];
    for (let k = 0; k < 6; k++) {
      const [x, y] = spot(k, t), color = k < 3 ? "CD8" : "CD4";
      if (k > shot || (k === shot && within < 0.8)) pen.picture(x, y, INVADER[Math.floor(t * 2) % 2], { "#": [color, "core"] });
      else if (k === shot) pen.picture(x, y + 1, BURST, { "#": ["CD20", "coreLit"] });
    }
    const aim = (k) => (k < 6 ? spot(k, (k + 0.8) * 1.5)[0] - 1 : 40);
    const ship = Math.round(mixed(aim(Math.max(0, shot - 1)), aim(shot), ease(within / 0.35)));
    pen.picture(ship, 62, SHIP, { "#": ["accent", "core"], "*": ["accent", "coreLit"], o: ["accent", "coreShade"] });
    if (shot < 6 && within > 0.4 && within < 0.8) {
      const top = spot(shot, t)[1] + 8;
      pen.rect(aim(shot) + 6, Math.round(mixed(58, top, (within - 0.4) / 0.4)), 1, 4, "CD20", "mark");
    }
    pen.line(0, 71, 95, 71, "ink", "core", 2);
  },

  background(pen, t) {
    const grey = { w: ["plain", "snow"], m: ["plain", "core"], s: ["plain", "coreShade"] };
    const along = ease((t - 0.8) / 2.6) + ease((t - 4.2) / 2); // 0 Kathmandu, 1 MAIA, 2 Heidelberg
    const at = (s) => (s < 1
      ? [(1 - s) ** 2 * 76 + 2 * s * (1 - s) * 52 + s * s * 28, (1 - s) ** 2 * 44 + 2 * s * (1 - s) * 22 + s * s * 50]
      : [28 - 2 * Math.sin((s - 1) * Math.PI) * 8 + (s - 1) * 2, mixed(50, 19, s - 1)]);
    for (let s = 0; s <= 2; s += s < 1 ? 0.06 : 0.11) pen.put(...at(s), s <= along ? "accent" : "ink", s <= along ? "core" : "body");
    pen.picture(68, 46, PEAKS, grey);
    pen.text(96, 58, "KATHMANDU", "accent", true);
    const maia = along >= 0.98, home = along >= 1.98;
    pen.picture(20, 53, CAP, { "#": [maia ? "CD4" : "plain", "core"], o: [maia ? "CD4" : "plain", "coreShade"] });
    pen.text(28, 64, "MAIA", maia ? "CD4" : "ink", true);
    pen.picture(22, 2, CASTLE, { "#": [home ? "CD8" : "plain", "core"], o: [home ? "CD8" : "plain", "coreShade"], r: [home ? "accent" : "plain", "core"] });
    pen.text(42, 5, "HEIDELBERG", home ? "CD8" : "ink");
    const [x, y] = at(along);
    pen.ball(x, y - 1, 2.5, "accent");
  },
};

export function paintScene(name, t, look, dark) {
  const data = new Uint32Array(WIDTH * HEIGHT);
  SCENES[name](createPen(data, look, dark, t), t);
  return data;
}
