/**
 * Empty the server-rendered markup of every island inside `<main>` of an incoming
 * ClientRouter document, except persisted ones. `@astrojs/preact` still hydrates
 * (the `ssr` attribute stays), but Preact hydrating into an empty element creates
 * every node, so it behaves as a clean render: the island's first render may differ
 * from its build-time "Loading…" markup (it draws from the response cache) without
 * hydration leaving stale attributes behind.
 */
let fresh = false;

/**
 * True once an in-app navigation has emptied island markup: an island mounting now
 * renders fresh, so its first render may read `window` (the URL) directly. False on a
 * full page load, where the first render must match the build-time markup it hydrates.
 */
export function islandsRenderFresh(): boolean {
	return fresh;
}

export function freshRenderIslands(doc: Document): void {
	fresh = true;
	const main = doc.querySelector("main");
	if (!main) return;
	for (const island of main.querySelectorAll("astro-island[ssr]")) {
		if (island.hasAttribute("data-astro-transition-persist")) continue;
		if (island.parentElement?.closest("astro-island")) continue;
		for (const child of [...island.childNodes]) {
			// Keep slotted children templates; only drop the rendered output.
			if (child instanceof Element && child.tagName === "TEMPLATE") continue;
			child.remove();
		}
	}
}
