import { createTissue } from "./tissue.js";
import { createSketches } from "./sketches.js";
import { createCell } from "./cell.js";

const root = document.documentElement;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const touchOnly = matchMedia("(hover: none)");
const isDark = () => root.dataset.theme !== "light";

const themeButton = document.getElementById("theme");
const pauseButton = document.getElementById("pause");
const hint = document.getElementById("hint");

// The cells are drawn in the mono font and packed around the headline, so wait
// for both fonts before measuring.
await Promise.all([
  document.fonts.load('500 12px "Atkinson Mono"'),
  document.fonts.load('500 64px "Atkinson Next"'),
]).catch(() => {});

let paused = reducedMotion.matches;
const tissue = createTissue({
  canvas: document.getElementById("tissue"),
  keepClear: document.querySelector(".hero-text"),
  dark: isDark(),
  paused,
});
const cell = createCell({ canvas: document.getElementById("cell"), dark: isDark(), paused });
const sketches = createSketches(document.querySelectorAll("[data-sketch]"), { paused });

function showTheme() {
  const dark = isDark();
  themeButton.textContent = dark ? "Brightfield" : "Fluorescence";
  themeButton.setAttribute("aria-label", dark ? "Brightfield, light theme" : "Fluorescence, dark theme");
  tissue.setDark(dark);
  cell.setDark(dark);
}

function showPause() {
  const touch = touchOnly.matches;
  pauseButton.textContent = paused ? "Play" : "Pause";
  if (paused) hint.textContent = touch ? "Tap a cell to phenotype it" : "Point at a cell to phenotype it";
  else hint.textContent = touch ? "Tap a cell to phenotype and divide it" : "Point at a cell to phenotype it, click to divide it";
}

function setPaused(value) {
  paused = value;
  tissue.setPaused(paused);
  sketches.setPaused(paused);
  cell.setPaused(paused);
  showPause();
}

function switchTheme() {
  root.dataset.theme = isDark() ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch {}
  showTheme();
}

themeButton.addEventListener("click", () => {
  if (!document.startViewTransition || reducedMotion.matches) return switchTheme();
  const box = themeButton.getBoundingClientRect();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(switchTheme).ready.then(() => {
    root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
      { duration: 650, easing: "cubic-bezier(.77, 0, .175, 1)", pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => {});
});
pauseButton.addEventListener("click", () => setPaused(!paused));
reducedMotion.addEventListener("change", () => setPaused(reducedMotion.matches));

showTheme();
showPause();
themeButton.hidden = false;
document.getElementById("note").hidden = false;
