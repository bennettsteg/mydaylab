/**
 * Generates the icon set. Three logos, all lucide glyphs on a rounded tile:
 *
 *   - app (MyDayLab): the `atom` on a charcoal tile, off-white orbit, teal orbit, red nucleus.
 *     This is the PWA icon, favicon and Apple icon.
 *   - Student Sub-app: a white `graduation-cap` on the oxblood primary (#810505) tile.
 *   - Fitness Sub-app: a teal `dumbbell` on a dark slate tile.
 *
 *   node scripts/generate-icons.mjs
 *
 * Outputs (committed; re-run only when a logo changes):
 *   public/icons/icon-192.png, icon-512.png            app "any" icons, rounded tile
 *   public/icons/icon-maskable-192.png, -512.png        app, full-bleed, atom inside the safe zone
 *   public/icons/apple-touch-icon.png                   app, 180x180, opaque full-bleed (iOS rounds it)
 *   public/icons/icon.svg                               app, scalable "any" icon (favicon)
 *   public/icons/subapp-student.svg, subapp-fitness.svg  Sub-app tiles, for the Hub and the shells
 *   src/app/favicon.ico                                 app, 16/32/48 PNG-in-ICO
 *
 * Requires `sharp`, which ships with Next as an optional dependency.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const iconsDir = path.join(root, "public", "icons");

const OFF_WHITE = "#eeebeb";
const TEAL = "#2dd4a8";
const NUCLEUS = "#e0564a";

// Each glyph is drawn in lucide's 24x24 viewBox; `body` is its markup, given a stroke width.
const atom = {
  body: (strokeWidth) => `<g fill="none" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">
<path stroke="${OFF_WHITE}" d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z"/>
<path stroke="${TEAL}" d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z"/>
</g><circle cx="12" cy="12" r="1.9" fill="${NUCLEUS}"/>`,
};

const cap = {
  body: (strokeWidth) => `<g fill="none" stroke="#ffffff" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">
<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/>
<path d="M22 10v6"/>
<path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>
</g>`,
};

const dumbbell = {
  body: (strokeWidth) => `<g fill="none" stroke="${TEAL}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">
<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/>
<path d="m2.5 21.5 1.4-1.4"/>
<path d="m20.1 3.9 1.4-1.4"/>
<path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/>
<path d="m9.6 14.4 4.8-4.8"/>
</g>`,
};

const TILES = {
  atom: { glyph: atom, fill: `<linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2e2b2b"/><stop offset="1" stop-color="#292727"/></linearGradient>`, paint: "url(#t)" },
  student: { glyph: cap, paint: "#810505" },
  fitness: { glyph: dumbbell, paint: "#1c2733" },
};

/**
 * Square SVG of `size` px. `glyphSize` is the glyph's width as a fraction of the canvas,
 * `radius` the tile's corner radius as a fraction (0 = full bleed).
 */
function logoSvg({ tile = "atom", size, glyphSize, radius, strokeWidth = 2 }) {
  const { glyph, fill = "", paint } = TILES[tile];
  const scale = (size * glyphSize) / 20; // the glyph spans ~20 of its 24 units
  const offset = (size - 24 * scale) / 2;
  const rx = size * radius;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
${fill ? `<defs>${fill}</defs>
` : ""}<rect width="${size}" height="${size}" rx="${rx}" fill="${paint}"/>
<g transform="translate(${offset} ${offset}) scale(${scale})">${glyph.body(strokeWidth)}</g>
</svg>`;
}

// The SVG's width/height are in px; a high density keeps curves crisp, then we resize to exact size.
const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png().toBuffer();

/** Packs PNG buffers into an .ico (PNG-compressed entries, supported by every modern browser). */
function ico(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + 16 * entries.length;
  const dirs = entries.map(({ size, data }) => {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(size === 256 ? 0 : size, 0);
    dir.writeUInt8(size === 256 ? 0 : size, 1);
    dir.writeUInt16LE(1, 4); // colour planes
    dir.writeUInt16LE(32, 6); // bits per pixel
    dir.writeUInt32LE(data.length, 8);
    dir.writeUInt32LE(offset, 12);
    offset += data.length;
    return dir;
  });
  return Buffer.concat([header, ...dirs, ...entries.map((e) => e.data)]);
}

await mkdir(iconsDir, { recursive: true });

const any = (size) => logoSvg({ size, glyphSize: 0.56, radius: 0.22 });
const maskable = (size) => logoSvg({ size, glyphSize: 0.46, radius: 0 });

for (const size of [192, 512]) {
  await writeFile(path.join(iconsDir, `icon-${size}.png`), await png(any(size), size));
  await writeFile(path.join(iconsDir, `icon-maskable-${size}.png`), await png(maskable(size), size));
}

await writeFile(
  path.join(iconsDir, "apple-touch-icon.png"),
  await png(logoSvg({ size: 180, glyphSize: 0.56, radius: 0 }), 180),
);

await writeFile(path.join(iconsDir, "icon.svg"), any(512) + "\n");
for (const tile of ["student", "fitness"]) {
  await writeFile(
    path.join(iconsDir, `subapp-${tile}.svg`),
    logoSvg({ tile, size: 512, glyphSize: 0.56, radius: 0.22 }) + "\n",
  );
}

const favicons = [];
for (const size of [16, 32, 48]) {
  favicons.push({
    size,
    data: await png(logoSvg({ size, glyphSize: 0.62, radius: 0.22, strokeWidth: 2.4 }), size),
  });
}
await writeFile(path.join(root, "src", "app", "favicon.ico"), ico(favicons));

console.log("Icons written to public/icons and src/app/favicon.ico");
