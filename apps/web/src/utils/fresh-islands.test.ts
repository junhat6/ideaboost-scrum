import { describe, expect, it } from "vitest";
import { freshRenderIslands, islandsRenderFresh } from "./fresh-islands";

function doc(html: string): Document {
	return new DOMParser().parseFromString(html, "text/html");
}

describe("freshRenderIslands", () => {
	it("empties the build-time markup of islands in <main>, keeping persisted ones and the ssr flag", () => {
		const d = doc(`<body>
			<header><astro-island ssr id="menu"><button>me</button></astro-island></header>
			<main>
				<astro-island ssr id="nav" data-astro-transition-persist="project-nav"><nav>tabs</nav></astro-island>
				<astro-island ssr id="list"><p>Loading issues…</p><template data-astro-template>slot</template></astro-island>
			</main></body>`);
		expect(islandsRenderFresh()).toBe(false);
		freshRenderIslands(d);
		expect(islandsRenderFresh()).toBe(true);
		const list = d.getElementById("list");
		expect(list?.hasAttribute("ssr")).toBe(true);
		expect(list?.querySelector("template")).not.toBeNull();
		expect(list?.querySelector("p")).toBeNull();
		expect(d.getElementById("nav")?.textContent).toBe("tabs");
		expect(d.getElementById("menu")?.textContent).toBe("me");
	});
});
