// Puts the Laminar name and the bear icons into the built web app (apps/web/dist) before deploy,
// so the first paint already says Laminar. The icons are drawn in brand/ (see brand/render.mjs). The upstream sources keep "Projektor": the running app
// gets the name from BRAND_NAME / BRAND_MARK (wrangler.jsonc), and this only fixes what is baked
// into the HTML and bundles before that runs. "Projektor Mono" is a font name and stays.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "../../apps/web/dist");
const NAME = "Laminar";
const MARK = "L";
// The header mark shows the small bear (favicon.svg) instead of the letter. The letter stays as
// the text (the running app still writes BRAND_MARK into it), hidden behind the picture.
const MARK_STYLE = "background:url(/favicon.svg) center/cover;color:transparent";
const ICONS = [
	"favicon.svg",
	"favicon.ico",
	"apple-touch-icon.png",
	"icon-192.png",
	"icon-512.png",
	"icon-maskable-192.png",
	"icon-maskable-512.png",
];
const seen = { mark: 0, appleTouch: 0, ico: 0 };

let files = 0;
function walk(dir) {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) walk(path);
		else if (/\.(html|js|json|webmanifest)$/.test(name)) rewrite(path);
	}
}
function rewrite(path) {
	const before = readFileSync(path, "utf8");
	const after = before
		.replace(/\bProjektor\b(?! Mono)/g, NAME)
		.replace(/<span class="brand-mark">P<\/span>/g, () => {
			seen.mark++;
			return `<span class="brand-mark" style="${MARK_STYLE}" aria-hidden="true">${MARK}</span>`;
		})
		.replace(/<link rel="apple-touch-icon" href="\/icon-192\.png"\s*\/?>/g, () => {
			seen.appleTouch++;
			return '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />';
		})
		// favicon.ico (16/32/48) for browsers that skip the SVG; listed first so the SVG wins.
		.replace(/<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"\s*\/?>/g, (svgLink) => {
			seen.ico++;
			return `<link rel="icon" href="/favicon.ico" sizes="32x32" />${svgLink}`;
		});
	if (after !== before) {
		writeFileSync(path, after);
		files++;
	}
}

walk(dist);
for (const icon of ICONS) {
	copyFileSync(join(here, "brand", icon), join(dist, icon));
}
// PWA manifest: the maskable entries get the bear with room for the launcher's crop.
const manifestPath = join(dist, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
let maskable = 0;
for (const icon of manifest.icons ?? []) {
	if (icon.purpose === "maskable") {
		icon.src = icon.src.replace(/\/icon-(\d+)\.png$/, "/icon-maskable-$1.png");
		maskable++;
	}
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
// Fail the deploy rather than ship a half-branded build if the upstream markup moved.
if (!seen.mark || !seen.appleTouch || seen.ico !== seen.appleTouch || maskable !== 2) {
	throw new Error(`brand: upstream markup changed (mark ${seen.mark}, apple-touch ${seen.appleTouch}, ico ${seen.ico}, maskable ${maskable})`);
}
// The service worker precaches the build's files with an md5 revision each, computed before this
// script ran. Unhashed files we just changed (favicon.svg, icon-*.png, manifest.json) would keep the
// upstream revision, so a browser with the worker installed would never fetch them again. Put the
// revision of what is now in dist.
const swPath = join(dist, "sw.js");
let revised = 0;
const sw = readFileSync(swPath, "utf8").replace(/\{url:"([^"]+)",revision:"([0-9a-f]{32})"\}/g, (entry, url, revision) => {
	const file = join(dist, url);
	if (!existsSync(file)) return entry;
	const now = createHash("md5").update(readFileSync(file)).digest("hex");
	if (now === revision) return entry;
	revised++;
	return `{url:"${url}",revision:"${now}"}`;
});
writeFileSync(swPath, sw);
if (!sw.includes('url:"favicon.svg"') || revised < 4) {
	throw new Error(`brand: sw.js precache not updated (revised ${revised}); icons would stay stale`);
}
const left = execLeft();
console.log(`brand: ${files} files now say ${NAME}; icons replaced; ${revised} sw revisions updated; ${left} "Projektor" left (font name)`);

function execLeft() {
	let n = 0;
	const count = (dir) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name);
			if (statSync(path).isDirectory()) count(path);
			else if (/\.(html|js|json)$/.test(name)) n += (readFileSync(path, "utf8").match(/\bProjektor\b/g) ?? []).length;
		}
	};
	count(dist);
	return n;
}
