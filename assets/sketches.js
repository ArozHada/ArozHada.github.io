// Small ASCII animations beside the section headings. Each section has a resting
// sketch (data-sketch on the <pre>). Pointing at an entry with data-on-hover
// swaps in that entry's own sketch until the pointer leaves. Touch screens have
// no pointer, so there the entry being read, mid-screen, is the active one.
// A sketch is a function of time that writes on a 24 by 9 character grid. In the
// pixel looks, the scene of the same name in pixel-sketches.js is shown instead.

import { HEIGHT, WIDTH, paintScene } from "./pixel-sketches.js";

const COLS = 24, ROWS = 9, FPS = 12;
const SWAP_SECONDS = 0.45; // one sketch dissolves into the next
const LEAVE_MS = 250; // so crossing the gap between entries does not flicker
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

const typed = (text, t, perSecond = 16) => text.slice(0, Math.max(0, Math.floor(t * perSecond)));

// Draw a cell wall, leaving the inside to the caller.
function ring(put, cx, cy, rx, ry, accent) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const u = (x - cx) / (rx + 0.3), v = (y - cy) / (ry + 0.3), d = Math.hypot(u, v);
      if (d > 1 || Math.hypot(Math.abs(u) + 1 / rx, v) <= 1 && Math.hypot(u, Math.abs(v) + 1 / ry) <= 1) continue;
      const flat = Math.abs(v) > 0.75, side = Math.abs(v) < 0.3;
      put(x, y, flat ? "-" : side ? "|" : u * v > 0 ? "/" : "\\", accent);
    }
  }
}

function box(put, x, y, w, h) {
  const edge = "+" + "-".repeat(w - 2) + "+";
  put(x, y, edge, true);
  put(x, y + h - 1, edge, true);
  for (let k = 1; k < h - 1; k++) { put(x, y + k, "|", true); put(x + w - 1, y + k, "|", true); }
}

const CELLS = {
  resting: ["  .---.  ", " /     \\ ", "|  @@@  |", " \\     / ", "  '---'  "],
  metaphase: ["  .---.  ", " /  #  \\ ", "|   #   |", " \\  #  / ", "  '---'  "],
  anaphase: [" .--v--. ", "/ #   # \\", "| #   # |", "\\ #   # /", " '--^--' "],
  daughters: ["", ".--. .--.", "|@ | | @|", "'--' '--'"],
  shrunken: ["", "  .---.  ", " ( %@% ) ", "  '---'  "],
};
const stamp = (put, x, y, lines) => lines.forEach((line, k) => put(x, y + k, line));

const SKETCHES = {
  // A scan passes over three cells and phenotypes each one.
  research: {
    seconds: 9, still: 6,
    draw(put, t) {
      const scan = Math.floor((t / 4) * COLS);
      for (const [x, y, marker] of [[0, 0, "CD8"], [8, 4, "PanCK"], [17, 1, "CD20"]]) {
        const known = scan > x + 7 && t < 8.4;
        put(x, y, " .---. ", known);
        put(x, y + 1, "/  @  \\", known);
        put(x, y + 2, "\\     /", known);
        put(x, y + 3, " '---' ", known);
        if (known) put(x + Math.floor((7 - marker.length) / 2), y + 4, marker, true);
      }
      if (scan < COLS) for (let y = 0; y < ROWS; y++) put(scan, y, ":", true);
    },
  },

  // A page writes itself, then its figure grows.
  papers: {
    seconds: 11, still: 9,
    draw(put, t) {
      put(0, 0, "." + "-".repeat(20) + ".");
      for (let y = 1; y < 8; y++) { put(0, y, "|"); put(21, y, "|"); }
      put(0, 8, "'" + "-".repeat(20) + "'");
      const lines = [[1, "=== ====== ===", true], [3, "--- ----- -- ----"], [4, "----- --"], [5, "-- -----"], [6, "---- ---"]];
      let left = Math.floor(t * 11);
      for (const [y, text, title] of lines) {
        if (left <= 0) break;
        put(2, y, text.slice(0, left), title);
        if (left < text.length) put(2 + left, y, "_", true);
        left -= text.length;
      }
      const grow = ease((t - 5.4) / 1.6);
      [1, 2, 3].forEach((tall, k) => {
        for (let n = 0; n < Math.round(tall * grow); n++) put(12 + k * 3, 6 - n, "##", k === 2);
      });
    },
  },

  // Signals run through a small neural network.
  projects: {
    seconds: 6, still: 1,
    draw(put, t) {
      const layers = [[1, [1, 4, 7]], [11, [0, 2, 4, 6, 8]], [21, [2, 6]]];
      const pulse = (t % 2) / 2 * 20 + 1, round = Math.floor(t / 2);
      for (let k = 0; k < 2; k++) {
        const [x0, from] = layers[k], [x1, to] = layers[k + 1];
        from.forEach((a, i) => to.forEach((b, j) => {
          if (Math.abs(a - b) > 3) return;
          const strong = (i + j + round) % 3 === 0;
          for (let x = x0 + 2; x < x1 - 1; x += 2) {
            const near = strong && Math.abs(x - pulse) < 2;
            put(x, Math.round(a + (b - a) * (x - x0) / (x1 - x0)), near ? "*" : ".", near);
          }
        }));
      }
      layers.forEach(([x, rows], k) => rows.forEach((y, i) => {
        put(x, y, "O", Math.abs(x - pulse) < 2 && (i + round + k) % 2 === 0);
      }));
    },
  },

  // spCellEval: methods are scored, then ranked.
  benchmark: {
    seconds: 8, still: 6,
    draw(put, t) {
      const scores = [11, 16, 7, 18, 13], ranks = [3, 1, 4, 0, 2];
      const sort = ease((t - 2.8) / 1.2);
      scores.forEach((score, k) => {
        const y = Math.round(k * 2 + (ranks[k] * 2 - k * 2) * sort);
        const best = ranks[k] === 0 && t > 4;
        put(0, y, "ABCDE"[k], best);
        put(2, y, "|");
        put(3, y, "=".repeat(Math.round(score * ease((t - k * 0.2) / 1.6))), best);
      });
    },
  },

  // A language model is shown markers and names the cell.
  expert: {
    seconds: 10.5, still: 3,
    draw(put, t) {
      const [markers, answer] = [["CD3+ CD8+ CD20-", "cytotoxic T cell"], ["CD3- CD20+ CD68-", "B cell"], ["CD3- CD68+ PanCK-", "macrophage"]][Math.floor(t / 3.5) % 3];
      const now = t % 3.5;
      put(0, 0, " .---.");
      put(0, 1, "/  @  \\", now > 2);
      put(0, 2, "\\     /", now > 2);
      put(0, 3, " '---'");
      if (now > 2) { put(0, 0, " .---.", true); put(0, 3, " '---'", true); }
      put(0, 5, "? " + typed(markers, now));
      if (now > 1.2 && now < 1.8) put(0, 7, "> " + ".".repeat(1 + Math.floor(now * 6) % 3));
      if (now >= 1.8) put(0, 7, "> " + typed(answer, now - 1.8, 22), true);
    },
  },

  // micronuclAI: nuclei, and the small micronuclei beside them get boxed.
  micronuclei: {
    seconds: 8, still: 6,
    draw(put, t) {
      const shimmer = (x, y) => "@@0@8@"[(x * 7 + y * 5 + Math.floor(t * 2 + x * 0.37)) % 6];
      for (const [x, y] of [[1, 1], [13, 0], [7, 5]]) {
        [[1, 4], [0, 6], [1, 4]].forEach(([skip, n], row) => {
          for (let k = 0; k < n; k++) put(x + skip + k, y + row, shimmer(x + skip + k, y + row));
        });
      }
      const found = [[9, 2], [21, 1], [4, 6], [16, 6]].filter(([x, y], k) => {
        const hit = t > 1 + k * 0.9 && t < 7.6;
        put(x, y, "o", hit);
        if (hit) box(put, x - 1, y - 1, 3, 3);
        return hit;
      });
      if (found.length) put(0, 8, `${found.length} micronucle${found.length > 1 ? "i" : "us"}`, true);
    },
  },

  // Live-cell video: one cell divides, another dies, and both are detected.
  events: {
    seconds: 9, still: 4.6,
    draw(put, t) {
      // Division
      const splitting = t > 1.4;
      stamp(put, 1, 1, CELLS[t < 1.4 ? "resting" : t < 3.2 ? "metaphase" : t < 4.8 ? "anaphase" : "daughters"]);
      if (splitting && t < 8.4) { box(put, 0, 0, 11, 7); put(2, 7, "mitosis", true); }

      // Apoptosis: the cell shrinks, then falls into fragments
      const age = t - 3.4;
      if (age < 2) stamp(put, 14, 1, CELLS[age < 1 ? "resting" : "shrunken"]);
      else {
        const spread = Math.min(2, Math.floor((age - 2) * 1.5));
        for (const [dx, dy, c] of [[0, 0, "%"], [-1, 0, "*"], [1, 0, "o"], [-1, -1, "."], [1, 1, "*"], [2, -1, "o"], [-2, 1, "."]]) {
          put(18 + dx + Math.sign(dx) * spread, 3 + dy, c);
        }
      }
      if (age > 0.6 && t < 8.4) { box(put, 13, 0, 11, 7); put(14, 7, "apoptosis", true); }
    },
  },

  // A question is matched against pages, and the matching lines answer it.
  documents: {
    seconds: 8, still: 6,
    draw(put, t) {
      const look = Math.floor((t - 1.2) * 5);
      for (let p = 0; p < 3; p++) {
        const x = p * 8;
        put(x, 2, ".-----.");
        for (let k = 0; k < 3; k++) {
          const line = p * 3 + k, hit = line === 2 || line === 4;
          const seen = look > line;
          put(x, 3 + k, "|"); put(x + 6, 3 + k, "|");
          put(x + 1, 3 + k, hit && seen ? "=====" : ["---- ", "--- -", "-----"][(line * 2) % 3], (hit && seen) || look === line);
        }
        put(x, 6, "'-----'");
      }
      put(0, 0, "? " + typed("-- ---- --- ---", t, 14));
      if (t > 3.4) put(0, 8, "> " + typed("===== =====", t - 3.4, 9), true);
    },
  },

  // A fundus image: vessels leave the optic disc, then lesions are segmented.
  retina: {
    seconds: 8, still: 6,
    draw(put, t) {
      ring(put, 11.5, 4, 11, 4);
      const vessels = [[17, 3, "_"], [16, 2, "."], [14, 2, "-"], [12, 1, "."], [10, 1, "-"], [8, 2, "."], [6, 2, "-"],
        [17, 5, "-"], [16, 6, "'"], [14, 6, "-"], [12, 7, "'"], [10, 7, "-"], [8, 6, "'"], [6, 6, "-"], [14, 4, "-"], [12, 4, "-"]];
      for (const [x, y, c] of vessels) put(x, y, c);
      put(18, 4, "(O)");
      const lesions = [[[5, 3], [6, 3], [5, 4], [6, 4], [7, 4]], [[11, 2], [12, 2], [13, 3], [12, 3], [11, 3]], [[9, 5], [10, 5], [11, 5], [10, 6]], [[15, 5], [14, 5]]];
      lesions.forEach((lesion, k) => {
        const progress = (t - 1 - k * 1.1) * 7;
        lesion.forEach(([x, y], n) => {
          const on = progress > n && t < 7.5;
          put(x, y, on ? "#" : ":", on);
        });
      });
    },
  },

  // The Space Invaders agent clears the board.
  invaders: {
    seconds: 11, still: 2.1,
    draw(put, t) {
      const shot = Math.floor(t / 1.5), within = (t / 1.5) % 1;
      const march = (at) => [0, 1, 2, 3, 2, 1][Math.floor(at * 1.4) % 6];
      const spot = (k, at) => [march(at) + (k % 3) * 7, k < 3 ? 3 : 0];
      for (let k = 0; k < 6; k++) {
        const [x, y] = spot(k, t);
        if (k > shot || (k === shot && within < 0.8)) {
          put(x, y, Math.floor(t * 2) % 2 ? "/o_o\\" : "\\o_o/");
          put(x, y + 1, Math.floor(t * 2) % 2 ? " \" \" " : "  \"  ");
        } else if (k === shot) put(x, y, " *.* ", true);
      }
      const aim = (k) => (k < 6 ? spot(k, (k + 0.8) * 1.5)[0] : 9);
      const ship = Math.round(aim(Math.max(0, shot - 1)) + (aim(shot) - aim(Math.max(0, shot - 1))) * ease(within / 0.35));
      put(ship, 8, "_/^\\_", true);
      if (shot < 6 && within > 0.4 && within < 0.8) {
        const top = spot(shot, t)[1] + 1;
        put(aim(shot) + 2, Math.round(7 - ((within - 0.4) / 0.4) * (7 - top)), "|", true);
      }
    },
  },

  // From Kathmandu to the MAIA master's to Heidelberg.
  background: {
    seconds: 10, still: 8,
    draw(put, t) {
      const path = [[20, 6], [18, 5], [16, 4], [14, 4], [12, 4], [10, 4], [8, 5], [6, 6], [4, 6], [3, 5], [2, 4], [2, 3], [2, 2], [3, 1]];
      const stops = { 0: [14, 7, "Kathmandu"], 8: [3, 7, "MAIA"], 13: [5, 1, "Heidelberg"] };
      const at = Math.round(ease((t - 0.8) / 2.6) * 8 + ease((t - 4.2) / 2) * 5);
      path.forEach(([x, y], k) => put(x, y, k in stops ? "o" : ".", k <= at));
      for (const [k, [x, y, name]] of Object.entries(stops)) put(x, y, name, at >= k);
      put(...path[at], "@", true);
    },
  },
};

const escape = (c) => (c === "<" ? "&lt;" : c === "&" ? "&amp;" : c);

// One frame: a list of [character, is accented].
function paint(name, t) {
  const grid = Array.from({ length: COLS * ROWS }, () => [" ", false]);
  SKETCHES[name].draw((x, y, text, accent = false) => {
    [...text].forEach((char, k) => {
      if (char === " " || x + k < 0 || x + k >= COLS || y < 0 || y >= ROWS) return;
      grid[y * COLS + x + k] = [char, accent];
    });
  }, t);
  return grid;
}

function show(element, grid) {
  let html = "", open = false;
  grid.forEach(([char, accent], i) => {
    if (accent !== open) { html += open ? "</b>" : "<b>"; open = accent; }
    html += escape(char);
    if (i % COLS === COLS - 1) html += "\n";
  });
  element.innerHTML = html + (open ? "</b>" : "");
}

export function createSketches(elements, { paused, dark, look = "ascii" }) {
  let timer = 0;

  const list = [...elements].map((element) => {
    const entries = [...element.closest("section").querySelectorAll("[data-on-hover]")];
    const canvas = Object.assign(document.createElement("canvas"), { className: "scene", width: WIDTH, height: HEIGHT });
    canvas.setAttribute("aria-hidden", "true");
    element.after(canvas);
    const item = {
      element, canvas, showing: new Set(), ctx: canvas.getContext("2d"), entries, base: element.dataset.sketch, name: element.dataset.sketch,
      caption: element.parentElement.querySelector(".caption"), invitation: "",
      time: 0, seen: false, leaving: 0, grid: null,
      old: null, swap: 1, // the frame being dissolved, and how far along that is
    };
    if (entries.length && matchMedia("(hover: none)").matches) {
      item.caption.textContent = "Scroll to see each one at work";
      readAlong(item);
    }
    item.invitation = item.caption?.textContent;
    for (const entry of entries) {
      const enter = () => { clearTimeout(item.leaving); change(item, entry.dataset.onHover, entry); };
      const leave = () => {
        clearTimeout(item.leaving);
        item.leaving = setTimeout(() => change(item, item.base), LEAVE_MS);
      };
      entry.addEventListener("pointerenter", (event) => { if (event.pointerType !== "touch") enter(); });
      entry.addEventListener("pointerleave", (event) => { if (event.pointerType !== "touch") leave(); });
      entry.addEventListener("focusin", enter);
      entry.addEventListener("focusout", leave);
    }
    return item;
  });

  function readAlong(item) {
    const band = new IntersectionObserver((changes) => {
      for (const { target, isIntersecting } of changes) {
        if (isIntersecting) change(item, target.dataset.onHover, target);
        else if (item.name === target.dataset.onHover) change(item, item.base);
      }
    }, { rootMargin: "-58% 0px -41% 0px" });
    for (const entry of item.entries) band.observe(entry);
  }

  function change(item, name, entry) {
    if (item.name === name) return;
    for (const other of item.entries) other.classList.toggle("active", other === entry);
    if (item.caption) item.caption.textContent = entry ? entry.querySelector("h3").textContent : item.invitation;
    item.name = name;
    item.time = 0;
    item.old = item.grid;
    item.swap = 0;
    if (paused) rest(item);
  }

  // With motion off, show one telling frame.
  function rest(item) {
    item.swap = 1;
    render(item, SKETCHES[item.name].still);
  }

  function advance(item) {
    item.time += 1 / FPS;
    if (item.time >= SKETCHES[item.name].seconds) item.time = 0;
    if (item.swap < 1) item.swap += 1 / FPS / SWAP_SECONDS;
    render(item, item.time);
  }

  // `grid` holds characters or art pixels. Either dissolves one into the next,
  // characters singly and pixels in blocks of four by four.
  function render(item, t) {
    const ascii = look === "ascii";
    item.grid = ascii ? paint(item.name, t) : paintScene(item.name, t, look, dark);
    if (item.swap < 1 && item.old?.length === item.grid.length) {
      const order = ascii ? (i) => i : (i) => (i % WIDTH >> 2) + (Math.floor(i / WIDTH) >> 2) * 29;
      item.grid = item.grid.map((next, i) => ((order(i) * 0.618034) % 1 < item.swap ? next : item.old[i]));
    }
    if (ascii) show(item.element, item.grid);
    else item.ctx.putImageData(new ImageData(new Uint8ClampedArray(item.grid.buffer), WIDTH, HEIGHT), 0, 0);
  }

  // Redraw everything now, for a new look or theme.
  function refresh() {
    for (const item of list) {
      if (paused) rest(item);
      else render(item, item.time);
    }
  }

  function schedule() {
    clearInterval(timer);
    timer = 0;
    if (paused || document.hidden || !list.some((item) => item.seen)) return;
    timer = setInterval(() => { for (const item of list) if (item.seen) advance(item); }, 1000 / FPS);
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const item = list.find(({ element, canvas }) => element === entry.target || canvas === entry.target);
      if (entry.isIntersecting) item.showing.add(entry.target);
      else item.showing.delete(entry.target);
    }
    for (const item of list) {
      const seen = item.showing.size > 0; // the characters or the pixels, whichever this look displays
      if (seen && !item.seen && !paused) item.time = 0; // start from the top
      item.seen = seen;
    }
    schedule();
  });
  for (const item of list) {
    rest(item);
    observer.observe(item.element);
    observer.observe(item.canvas);
  }
  document.addEventListener("visibilitychange", schedule);
  return {
    setPaused(value) { paused = value; schedule(); },
    setLook(value) {
      for (const item of list) { item.old = item.grid; item.swap = 0; }
      look = value;
      refresh();
    },
    setDark(value) { dark = value; if (look !== "ascii") refresh(); },
  };
}
