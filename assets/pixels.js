// Pixel art looks for the cells. tissue.js and cell.js work out what is where;
// this file decides the color of each pixel. `size` is one art pixel in CSS px.

export const LOOKS = {
  ascii: { label: "ASCII" },
  // plain: color of an unlabelled cell in the light theme, where solid nuclei are heavy
  sprite: { label: "Sprite", size: 4, plain: "#66767a" }, // shaded 16-bit game sprites
  scope: { label: "Scope", size: 5 }, // raw pixels from a multiplexed microscope
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const pack = ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; // ImageData order
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const INDIGO = rgb("#120c2e"), PLUM = rgb("#1b1038"), LILAC = rgb("#e4dcff"), CREAM = rgb("#fff4d6"), WHITE = rgb("#ffffff");
const NUCLEAR = { light: rgb("#3c4f9f"), dark: rgb("#5b7bff") }; // the DAPI channel

// Shadows lean to violet and highlights to cream, so a ramp shifts in hue as
// well as in lightness.
const ramps = { light: new Map(), dark: new Map() };
function ramp(hex, dark) {
  const known = ramps[dark ? "dark" : "light"];
  let found = known.get(hex);
  if (!found) {
    const c = rgb(hex);
    const tones = dark
      ? { edge: c, shade: mix(c, INDIGO, 0.8), body: mix(c, INDIGO, 0.66), lit: mix(c, INDIGO, 0.46), glint: mix(c, CREAM, 0.65), core: mix(c, INDIGO, 0.12), coreShade: mix(c, INDIGO, 0.36), coreLit: mix(c, CREAM, 0.4) }
      : { edge: mix(c, PLUM, 0.35), shade: mix(c, LILAC, 0.55), body: mix(c, WHITE, 0.74), lit: mix(c, WHITE, 0.89), glint: WHITE, core: c, coreShade: mix(c, PLUM, 0.38), coreLit: mix(c, WHITE, 0.35) };
    found = { rgb: c };
    for (const name in tones) found[name] = pack(tones[name]);
    known.set(hex, found);
  }
  return found;
}

// Each takes one pixel of a cell and returns a color, or 0 for clear.
// u, v: position in cell radii. d: 0 center to 1 wall. n: the same for the nucleus.
const SHADE = {
  sprite(p, dark) {
    const t = ramp(p.color, dark);
    const sun = -(p.u * 0.6 + p.v * 0.8); // lit from the upper left
    if (p.edge) return t.edge;
    if (p.n < 1) {
      if (p.dividing) return p.n > 0.7 ? t.coreShade : t.core;
      if (Math.hypot(p.nu + 0.3, p.nv + 0.35) < 0.3) return t.coreLit;
      return p.n > 0.55 && p.nu * 0.6 + p.nv * 0.8 > 0.3 ? t.coreShade : t.core;
    }
    if (p.satellite) return t.core;
    if (Math.hypot(p.u + 0.46, p.v + 0.56) < 0.1) return t.glint;
    if (p.organelle) return dark ? t.coreShade : t.shade;
    if (Math.hypot(p.u + 0.2, p.v + 0.27) > 0.9) return t.shade; // a crescent away from the light
    return sun > 0.4 && p.d > 0.58 && p.d < 0.84 ? t.lit : t.body;
  },

  scope(p, dark) {
    const t = ramp(p.color, dark);
    if (p.edge && p.featured) return pack(dark ? WHITE : PLUM); // its segmentation outline
    const noise = 0.72 + 0.28 * p.live + 0.25 * (p.grain - 0.5);
    const wall = Math.exp(-(((0.93 - p.d) / 0.13) ** 2));
    let marker = p.called ? 0.2 + 0.85 * wall * (0.65 + 0.35 * Math.sin(p.angle * 3 + p.seed)) : 0.07 + 0.2 * wall;
    let nucleus = p.n < 1.15 ? clamp((1.25 - p.n) * 1.9, 0, 0.9) : 0;
    if (p.satellite) nucleus = 0.9;
    const levels = (v) => Math.round(clamp(v * noise, 0, 1) * 6) / 6; // a shallow bit depth
    marker = levels(marker) * (1 - nucleus * 0.6);
    nucleus = levels(nucleus);
    const ground = dark ? [10, 14, 16] : WHITE;
    return pack(mix(mix(ground, t.rgb, marker), NUCLEAR[dark ? "dark" : "light"], nucleus * 0.85).map(Math.round));
  },
};

export const shadeCell = (look, pixel, dark) => SHADE[look](pixel, dark);

// The footer cell: a part's color under `light` from 0 to 1.
export function shadeSolid(look, part, hex, light, x, y, grain, dark) {
  const t = ramp(hex, dark);
  const inside = part === "cytoplasm";
  if (look === "sprite") {
    if (inside) return grain > 0.93 ? t.lit : t.body;
    const steps = dark
      ? part === "wall" ? [t.shade, t.body, t.lit, t.coreShade, t.edge] : [t.lit, t.coreShade, t.core, t.edge, t.coreLit]
      : part === "wall" ? [t.edge, t.core, t.coreLit, t.body, t.lit] : [t.edge, t.coreShade, t.core, t.core, t.coreLit];
    return steps[Math.min(4, Math.floor(light * 5))];
  }
  const level = Math.round((inside ? 0.14 : 0.2 + 0.8 * (dark ? light : 1 - light * 0.75)) * (0.75 + 0.4 * grain) * 6) / 6;
  return pack(mix(dark ? [10, 14, 16] : WHITE, t.rgb, clamp(level, 0, 1)).map(Math.round));
}

// Flat shapes in the section sketches: a tone of a color, which the scope shows
// as that much signal. "mark" is an annotation over the image, so always crisp.
const SIGNAL = { shade: 0.16, body: 0.24, lit: 0.36, coreShade: 0.58, core: 0.8, coreLit: 1, edge: 0.9, glint: 1 };
export function toneColor(look, hex, tone, dark, grain) {
  const t = ramp(hex, dark);
  if (tone === "mark") return pack(t.rgb);
  if (look === "sprite") return t[tone];
  const level = Math.round(SIGNAL[tone] * (0.74 + 0.36 * grain) * 8) / 8;
  return pack(mix(dark ? [10, 14, 16] : WHITE, t.rgb, clamp(level, 0, 1)).map(Math.round));
}

// A buffer of art pixels, scaled up with hard edges.
export function createSurface() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let image, data;
  return {
    resize(cols, rows) {
      canvas.width = cols; canvas.height = rows;
      image = ctx.createImageData(cols, rows);
      data = new Uint32Array(image.data.buffer);
      return data;
    },
    paint(target, size) {
      ctx.putImageData(image, 0, 0);
      target.imageSmoothingEnabled = false;
      target.drawImage(canvas, 0, 0, canvas.width * size, canvas.height * size);
    },
  };
}

// A 3 by 5 pixel font with only the letters the site uses. Each digit is a
// row of bits; M and N need extra width.
const GLYPHS = {
  0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 6: [7, 4, 7, 5, 7], 8: [7, 5, 7, 5, 7],
  "+": [0, 2, 7, 2, 0], "-": [0, 0, 7, 0, 0], " ": [0, 0, 0, 0, 0], a: [0, 3, 5, 5, 3], n: [0, 6, 5, 5, 5],
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5],
  I: [7, 2, 2, 2, 7], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [17, 27, 21, 17, 17], N: [9, 13, 11, 9, 9], O: [7, 5, 5, 5, 7],
  P: [6, 5, 6, 4, 4], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2],
};
const glyphWidth = (char) => (char === "M" ? 5 : char === "N" ? 4 : 3);
export const textWidth = (text) => [...text].reduce((sum, char) => sum + glyphWidth(char) + 1, -1);
export const tagWidth = (text) => textWidth(text) + 6;
export const TAG_HEIGHT = 9;

export function drawText(data, cols, rows, text, x, y, color) {
  for (const char of text) {
    const w = glyphWidth(char);
    GLYPHS[char].forEach((bits, row) => {
      for (let k = 0; k < w; k++) {
        const px = x + k, py = y + row;
        if ((bits >> (w - 1 - k)) & 1 && px >= 0 && py >= 0 && px < cols && py < rows) data[py * cols + px] = color;
      }
    });
    x += w + 1;
  }
}

export function drawTag(data, cols, rows, text, x0, y0, background, ink) {
  const back = pack(rgb(background)), width = tagWidth(text);
  for (let y = Math.max(0, y0); y < Math.min(rows, y0 + TAG_HEIGHT); y++) {
    for (let x = Math.max(0, x0); x < Math.min(cols, x0 + width); x++) data[y * cols + x] = back;
  }
  drawText(data, cols, rows, text, x0 + 3, y0 + 2, pack(rgb(ink)));
}
