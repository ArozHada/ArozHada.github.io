# arozhada.github.io

**[Visit the website](https://arozhada.github.io)**

Personal site. Plain HTML, CSS and JavaScript with no build step.

- `index.html`: all content
- `assets/style.css`: colors, type and layout
- `assets/tissue.js`: the ASCII tissue in the hero. Cell types, markers and colors are in `TYPES` at the top
- `assets/sketches.js`: the small ASCII animation in each section. An entry with `data-on-hover="name"` shows its own sketch while pointed at
- `assets/cell.js`: the turnable 3D cell in the footer, ray-marched into characters
- `assets/pixels.js`: the Sprite and Scope pixel art looks. Link to one with `?look=sprite` or `?look=scope`
- `assets/pixel-sketches.js`: the section animations as pixel art. A new sketch needs a scene of the same name here
- `assets/main.js`: style, theme and pause buttons
- `assets/logos/`: institution logos, each the property of its institution

Run locally with `python3 -m http.server`, then open http://localhost:8000.
(Opening the file directly will not work, because browsers block modules on `file://`.)

To publish, push to a repository named `ArozHada.github.io`, then choose the branch under Settings > Pages.

New sections can be folders with their own `index.html`, for example `playground/index.html`.

Fonts: Atkinson Hyperlegible Next and Mono, SIL Open Font License (`assets/fonts/LICENSE.txt`).
