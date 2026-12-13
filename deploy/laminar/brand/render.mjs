// Makes the Laminar icons (PNG and ICO) from the two hand-drawn SVGs in this folder:
//   bear.svg    the full bear (ears, sunglasses with highlights, nose, mouth), full-bleed square
//   favicon.svg the simplified bear for 16–32 px (no mouth, no highlights, no inner ears)
// Run from the repo root after editing either SVG, and commit the outputs:
//   node deploy/laminar/brand/render.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// sharp is a dependency of apps/docs (its favicon script); borrow it from there.
const sharp = createRequire(join(here, "../../../apps/docs/package.json"))("sharp");

const bear = readFileSync(join(here, "bear.svg"), "utf8");
const small = readFileSync(join(here, "favicon.svg"), "utf8");
// Maskable: the launcher may crop to a circle of 80% width, so shrink the bear into it.
const maskable = bear.replace(
	/(<rect[^>]*\/>)([\s\S]*)(<\/svg>)/,
	'$1<g transform="translate(50 51) scale(0.78) translate(-50 -51)">$2</g>$3'
);

// Rasterise at the target size straight from the vector (density is relative to the SVG's width).
const png = (svg, size) => {
	const width = Number(svg.match(/<svg[^>]*\swidth="(\d+)"/)[1]);
	return sharp(Buffer.from(svg), { density: (72 * size) / width }).resize(size, size).png().toBuffer();
};

const out = {
	"icon-192.png": await png(bear, 192),
	"icon-512.png": await png(bear, 512),
	"icon-maskable-192.png": await png(maskable, 192),
	"icon-maskable-512.png": await png(maskable, 512),
	"apple-touch-icon.png": await png(bear, 180),
};
for (const [name, buf] of Object.entries(out)) writeFileSync(join(here, name), buf);

// favicon.ico: 16, 32 and 48 px PNGs in one ICO container.
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map((s) => png(small, s)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
	const e = 6 + 16 * i;
	header.writeUInt8(s, e);
	header.writeUInt8(s, e + 1);
	header.writeUInt16LE(1, e + 4);
	header.writeUInt16LE(32, e + 6);
	header.writeUInt32LE(images[i].length, e + 8);
	header.writeUInt32LE(offset, e + 12);
	offset += images[i].length;
});
writeFileSync(join(here, "favicon.ico"), Buffer.concat([header, ...images]));
console.log("brand icons written:", [...Object.keys(out), "favicon.ico"].join(", "));
