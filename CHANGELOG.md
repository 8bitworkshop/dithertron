# Changelog

All notable changes to Dithertron are documented here. Versions follow the
`package.json` version history.

## [Unreleased]

### Fixed

- Downloaded file names keep dots that are part of the image name. Only the
  last extension is removed, so `photo.v1.jpg` no longer becomes `photo`.

## [1.4.2] - 2026-12-22

### Added

- **PC VGA (Mode 13h)** (320 x 200, 256 colors) and **PC VGA (Mode 12h)**
  (640 x 480, 16 colors), both choosing from the 262,144 colors of the 18-bit
  DAC. Native exports start with the DAC palette (red, green, blue, 0-63),
  followed by one byte per pixel for mode 13h or four bitplanes for mode 12h.
- **NEC PC-98** (640 x 400, 16 out of 4096 colors) and **NEC PC-88** (640 x 200,
  8 fixed colors), both with native export. The PC-98 file is a 48-byte palette
  (green, red, blue per color) followed by four 32000-byte bitplanes; the PC-88
  file is the blue, red and green planes, 16000 bytes each.
- **Apple //e (Double-Hires)** now has a native export and an 8bitworkshop
  viewer. It stays 140 x 192 with any of 16 colors per pixel (a pixel is four of
  the //e's 560 dots, and its value is the lo-res color number, rotated into the dot pattern on export). The export is
  16 KB: the main page followed by the page for auxiliary RAM; the viewer
  turns on 80 columns, copies the second page into aux RAM and then enables
  hi-res, which the //e displays as double hi-res. A new `idePlatform` setting
  sends it to the `apple2.enh` platform instead of the `apple2` one the system
  id implies. The preset is renamed from "Apple ][" to "Apple //e".

### Fixed

- **SNES (8bpp and Mode 7)** and **Commander X16 (Lores)** make better use of
  their 256 colors. The palette search now starts from colors in the image; it
  used to leave many of the 256 unused.
- **PC CGA** native exports now match video memory: four packed 2-bit pixels per
  byte with the leftmost in the high bits, even scanlines first and odd
  scanlines at offset 2000h (16192 bytes). They were written as two bitplanes.
- **PC EGA** native exports had the 8 pixels in each byte reversed; the leftmost
  pixel is now the high bit.
- **PC EGA (Mode 10h)** export now starts with the 16 palette register values;
  before, the file did not say which 16 of the 64 colors it used. Its palette
  can also be edited in the UI now.
- **PC CGA (Mode 05h, bright)** used the wrong shade of light cyan (#00FFFF
  instead of #55FFFF).
- **Apple ][ (Lores)** export is now the 1 KB page for $400: two stacked pixels
  per byte with interleaved rows. It was packed side by side in linear order.
- **Apple //e (Double-Hires)** export wrote each pixel's lo-res color number as the
  dot pattern, so every color but black and white came out wrong on the //e. The
  dot pattern is the lo-res number rotated right by one bit (yellow 1101 is
  1110, magenta 0001 is 1000), and the export now does that rotation.

- Serpentine error diffusion no longer deposits error into pixels that were
  already scanned. On right-to-left rows the mirrored kernel offsets could
  wrap into the previous row, and that stale error carried over into the next
  iteration, so serpentine dithered images oscillated and took far longer to
  settle (or never did). Left-to-right output is unchanged.
- Dithering now stops when the number of changed pixels has not improved for
  ten iterations. A few block-based systems could settle into a small limit
  cycle that never reached zero changes and kept running until the iteration
  cap.

## [1.4.1] - 2026-11-15

### Fixed

- The **Gray** bias no longer darkens palettes that have no gray shades. It is
  now ignored when a palette has fewer than two gray entries, so bright grays
  stay bright on the green Game Boy screen (white used to become mid green) and
  on 4-color CGA palettes that only contain black as a gray (mid gray used to
  become black). Palettes with real grays (MSX, ZX Spectrum, Game Boy Mono,
  ...) are unaffected.

## [1.4.0] - 2026-11-15

### Added

- An optional **Serpentine** scan (the `serpentine` setting / `dither()`
  option) that alternates the error-diffusion direction every row. The UI has
  a checkbox for it, on by default; the library default stays left-to-right so
  existing output is unchanged. HAM6 keeps scanning left-to-right because each
  pixel depends on the previous one.
- Palette editing in the UI: click a swatch to change that color and use
  **Reset colors** to return to the generated palette. Only adaptive-palette
  formats whose native export carries (or can interpret) the palette offer
  editing; fixed hardware palettes stay read-only.
- A **Lock crop to target aspect** checkbox. The crop box is locked by
  default; uncheck it to crop freely.
- PNG downloads include a `pHYs` chunk with the target pixel aspect ratio, so
  the image has the same shape outside the browser.
- **MSX2 (Screen 2)** — 256 x 192, 16 of 512 colors, 2 colors per 8x1 block,
  with a native export (pattern table, color table and RGB333 palette).
- **Amiga Workbench 1.3 / 2.0** presets (320 x 256, 4 colors) with native
  export.
- The PC EGA mode 10h preset now dithers from the full 64-color EGA palette
  and picks the best 16, instead of using the 16 fixed CGA colors.
- The NES viewer pads the CHR bank to a full 8 KB, as emulators expect.
- A **Gray** slider (and the `grayBias` setting / `dither()` option) that
  makes gray parts of an image prefer gray palette entries. This keeps a
  black-and-white image from picking colorful midtones on palettes with few
  grays, such as MSX/Coleco (TMS9918A). Colored source pixels are unaffected.
  The UI slider defaults to 50, which is enough to keep a black-and-white
  image gray; the `grayBias` setting/option defaults to 0 so library behavior
  is unchanged.

### Changed

- Error diffusion reuses its per-pixel difference buffer instead of allocating
  a new array for every pixel.

## [1.3.1] - 2026-10-19

### Changed

- The npm package is published under the `@8bws` scope as
  `@8bws/dithertron`, with `publishConfig.access` set to `public`, Node 18
  as the minimum, and only `gen/`, `README.md`, and `LICENSE` in the tarball.
  The library build is now ESM-only (no CJS bundle) and is emitted into
  `gen/` with TypeScript declarations; the browser app's esbuild bundles moved
  from `gen/` to `dist/` so the two builds no longer share a directory.
- Relative imports in the TypeScript sources now use explicit `.js`
  specifiers, so the published `gen/` output runs directly in Node ESM without
  a bundler.
- `npm run build:lib` replaces `build-lib`; `prepack` builds the library
  before packing, and `prepublishOnly` runs typecheck plus unit tests.
- Added `npm run release -- <patch|minor|major|x.y.z>`
  (`scripts/release.mjs`), which refuses a dirty tree, runs typecheck and
  tests, moves the changelog's `[Unreleased]` entries under
  `## [x.y.z] - date`, bumps `package.json`/`package-lock.json`, and commits
  and tags `vx.y.z`. The pure version/changelog helpers live in
  `scripts/release-lib.mjs` and are unit tested.
- Tap is limited to `test/unit/*.ts`; Nightwatch's CommonJS test files and
  config are kept out of ESM resolution.

## [1.3.0] - 2026-10-12

- Preserve settings in the URL hash and restore them on back/forward navigation; slider values included.
- Generalized Game Boy Color palette handling into `SubPalette_Canvas`; NES attributes via sub-palettes.
- Added tile codebook for tile reuse on NES full-screen images, plus tile settings for GB/SMS.
- New System/Game Gear/Game Boy tile-palette systems (`sms.tiles`, `sms-gg.tiles`, `gb.color.tiles`,
  `genesis.tiles`) with proper palettes and 6-bit CRAM / tile-format `.asm` exports for NES, SMS, GG, GB, GBC.
- Mark preview-only systems with `*`; list exportable systems first; show system caveats; fixed HAM6 and
  added Amiga native export.
- Redesigned file selector with drag/drop; selecting images no longer clears the URL hash; longer 8bitworkshop
  URLs are stored directly in local storage.
- Fixed aspect ratios; show crop width x height; more accurate `getSystemInfo()`.
- Added preset audit and smoke tests; enabled `strictNullChecks`; pinned GitHub workflow actions.
- Published as the `dithertron` npm library: `dither()`, `createSystem()` for user-defined
  width/height/color count, `exportNative()`, plus the built-in systems, palettes and kernels.
  ESM, CJS and type declarations are built into `dist/` with `npm run build-lib`.
- UI-only packages (jquery, bootstrap, ...) moved to `devDependencies`.
- `package.json` license corrected to GPL-3.0 to match `LICENSE`.

## 1.2.2 — 2025-10-31

- Added Intellivision STIC dithering (color stack and one-BG modes), SNES dithering and experimental SNES export,
  ZX Spectrum bright/dark modes, VIC-20 cell export, and fixed TMS9918 Coleco transparency.
- Added unit tests (tap), `devcontainer.json`, `make setupwin`, and an improved GitHub workflow; refactored
  core code for testability (manual `restart()`, temperature falloff, similarity tests).
- Exact width/height source images now skip cropping and convert pixel-to-pixel.
- Fixed "rgba array mismatch", C64 hires color-block copy, and layout/responsive UI issues.
- Added error dialog for fingerprinting protection; upgraded Bootstrap to 4.6.2 and applied npm audit fixes.

## 1.2.1 — 2023-11-13

- Grouped system sub-types in the selector with `<optgroup>`.
- Preliminary VIC-20 dithering support.
- Added Nightwatch browser tests and `make watch`; moved several dependencies to imports.

## 1.1.21 — 2023-11-12

- Refactored into TypeScript modules and used esbuild text loaders for `.asm` files.
- Added GitHub workflow to build and deploy to GitHub Pages.
- VIC-II FLI improvements: bad-line bug handling, freeze color params after 50%, X-direction border sampling.

## 1.1.20 — 2023-11-06

- Added PC Engine support.
- Added C64 Multi FLI (MCI) support.

## 1.1.19 — 2023-10-26

- Fixed issues for TypeScript strict checking.
- Added MC6847 CG2/CG3/CG6 modes.

## 1.0.18 — 2023-05-14

- Fixed NES error.
- Added Atari ST.
- Updated Sentry and other dependencies.

## 1.0.17 — 2022-11-22

- Added Atari 8-bit 800.
- Updated Cropper.js.

## 1.0.16 — 2022-11-21

- Fixed C64 hires not using all colors.

## 1.0.15 — 2022-11-17

- Added Teletext.
- Use CSS `aspect-ratio` for the output canvas; crop rectangle defaults to the system aspect ratio.
- Reduced ordered dither strength.

## 1.0.14 — 2022-09-13

- Added ordered (hybrid) dithering slider.
- Added Compucolor, Sega Game Gear, and Commander X16 modes.

## 1.0.13 — 2022-09-07

- Added Apple IIgs.

## 1.0.12 — 2022-09-02

- Added Atari 800 support and GTIA mode 9/10.
- Added more sample images.

## 1.0.11 — 2022-08-28

- Added Amiga modes, including HAM (untested).
- k-means-like palette reduction with a diversity slider.
- Save the current system in the URL fragment.
- Added LICENSE.

## 1.0.10 — 2022-08-24

- Tweaked C64 FLI assembly.

## 1.0.9 — 2022-08-23

- Added GTIA mode 10.

## 1.0.8 — 2022-08-23

- Added palette diversity slider.
- Remove similar colors during palette selection.

## 1.0.7 — 2022-08-22

- Updated palette reduction.

## 1.0.6 — 2022-08-22

- Removed `rnd()` to improve stability with low palettes.
- Fixed C64 hires regression.

## 1.0.5 — 2022-08-22

- Fixed C64 export; use the PAL palette; added C64 FLI option.

## 1.0.4 — 2021-12-05

- Added Amstrad CPC modes.

## 1.0.3 — 2021-09-20

- Added VCS color.

## 1.0.2 — 2021-08-02

- Added CGA/EGA modes (correct 1.37 aspect ratio), Game Boy, ZX Spectrum export, and Atari ANTIC mode D.
- Dependency updates.

## 1.0.0 — 2020-06-30

- Added full-screen NES mode.
- Palette selection based on the selected error function.
- "Open in 8bitworkshop" links and more export formats; native formats for C64 and Apple II.
- `TwoColor_Canvas` refactor; TMS9918A export; VCS and Astrocade export.
- Split source files; `Float32Array` error buffer; limited Channel F colors.

## 0.0.3 — 2020-06-25

- Converted to a web worker; TypeScript build.
- Added system selection and palette swatches; initial systems: Apple II hi-res, C64 (hires/multi), NES,
  VCS, SMS, and ZX Spectrum.
- Brightness/contrast and saturation sliders; selectable dither (error) function.
- Binary download buttons (Apple II hi-res initial).

## 0.0.1 — 2020-06-18

- Initial release.