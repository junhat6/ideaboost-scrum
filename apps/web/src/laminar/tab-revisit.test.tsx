// Laminar: coming back to a tab draws what it showed last time at once (no "Loading…"),
// still asks the server, and replaces it with the answer. After a write, it starts over.
import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import IssueList from "../islands/IssueList";
import ProjectList from "../islands/ProjectList";
import ProjectNav from "../islands/ProjectNav";
import { __resetProjectStoreForTests } from "../lib/project-context";
import { apiFetch } from "../utils/api-client";

const PROJECT = {
	id: "p1",
	name: "見本",
	key: "DEMO",
	slug: "demo",
	description: null,
	color: null,
	workspace_id: "w1",
	workspace_name: "WS",
	workspace_slug: "ws",
	open_issue_count: 1,
	backlog_issue_count: 0,
	archived_at: null,
	created_at: 0,
	updated_at: 0,
};

const issue = (n: number, title: string) => ({
	id: `i${n}`,
	project_id: "p1",
	project_key: "DEMO",
	number: n,
	title,
	status_id: "s1",
	status_name: "Todo",
	status_category: "todo",
	priority: "medium",
	type_key: "task",
	created_at: n,
	updated_at: n,
});

/** Answers by URL; `issues` can be swapped between mounts to stand in for another member's edit. */
function serve(state: { projects: string[]; issues: string[] }) {
	const fetchMock = vi.fn().mockImplementation((url: string) => {
		const u = String(url);
		let body: unknown = [];
		if (u.startsWith("/api/projects")) body = state.projects.map((name) => ({ ...PROJECT, name }));
		else if (u.startsWith("/api/issues"))
			body = { items: state.issues.map((t, i) => issue(i + 1, t)), nextCursor: null, total: 1 };
		else if (u.startsWith("/api/sprints")) body = { items: [] };
		else if (u.startsWith("/auth/me")) body = { user: { id: "u1", email: "u@example.test" } };
		return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

beforeEach(() => {
	localStorage.clear();
	history.replaceState(null, "", "/");
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	history.replaceState(null, "", "/");
});

describe("coming back to a tab", () => {
	it("Projects: draws the last list at once, then replaces it with the server's", async () => {
		const state = { projects: ["前の名前"], issues: [] };
		const fetchMock = serve(state);
		const first = render(<ProjectList />);
		expect(await screen.findByText("前の名前")).toBeTruthy();
		first.unmount();

		state.projects = ["新しい名前"];
		const callsBefore = fetchMock.mock.calls.length;
		render(<ProjectList />);
		expect(screen.queryByText(/Loading projects/)).toBeNull();
		expect(screen.getByText("前の名前")).toBeTruthy();
		expect(await screen.findByText("新しい名前")).toBeTruthy();
		expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
	});

	it("Issues: draws the last issues at once on the same project, then refreshes", async () => {
		history.replaceState(null, "", "/issues?project=DEMO");
		const state = { projects: ["見本"], issues: ["古い課題"] };
		serve(state);
		const first = render(<IssueList />);
		expect(await screen.findByText("古い課題")).toBeTruthy();
		first.unmount();

		state.issues = ["他の人が足した課題"];
		render(<IssueList />);
		expect(screen.queryByText(/Loading issues/)).toBeNull();
		expect(screen.getByText("古い課題")).toBeTruthy();
		expect(await screen.findByText("他の人が足した課題")).toBeTruthy();
	});

	it("after a write, the next visit does not draw from before it", async () => {
		const state = { projects: ["書く前"], issues: [] };
		serve(state);
		const first = render(<ProjectList />);
		expect(await screen.findByText("書く前")).toBeTruthy();
		first.unmount();

		await apiFetch("/api/projects", { method: "POST", body: { key: "NEW", name: "x" } });
		state.projects = ["書いた後"];
		render(<ProjectList />);
		expect(screen.getByText(/Loading projects/)).toBeTruthy();
		expect(screen.queryByText("書く前")).toBeNull();
		await waitFor(() => expect(screen.getByText("書いた後")).toBeTruthy());
	});
});

describe("ProjectNav kept across tab moves (Laminar)", () => {
	it("titles the page with the incoming tab's label and moves the active tab", async () => {
		__resetProjectStoreForTests();
		const project = { id: "p1", key: "PROJ", name: "Sample", slug: "sample", color: null };
		vi.stubGlobal(
			"fetch",
			vi.fn().mockImplementation((url: string) =>
				Promise.resolve({
					ok: true,
					json: () => Promise.resolve(String(url).endsWith("/api/projects") ? [project] : project),
				})
			)
		);
		window.history.pushState({}, "", "/projects/view?projectId=p1");
		render(<ProjectNav pageLabel="Overview" />);
		await screen.findByText("Sample");
		await waitFor(() => expect(document.title).toBe("Overview — Sample"));

		// A ClientRouter move to Wiki: the persisted island keeps its first props.
		const incoming = document.implementation.createHTMLDocument("Wiki — Laminar");
		incoming.body.innerHTML = `<astro-island data-astro-transition-persist="project-nav" props='{"pageLabel":[0,"Wiki"]}'></astro-island>`;
		const swap = Object.assign(new Event("astro:before-swap"), { newDocument: incoming });
		document.dispatchEvent(swap);
		window.history.pushState({}, "", "/wiki?projectId=p1");
		document.title = "Wiki — Laminar";
		document.dispatchEvent(new Event("astro:page-load"));

		await waitFor(() => expect(document.title).toBe("Wiki — Sample"));
		await waitFor(() =>
			expect(screen.getByRole("link", { name: "Wiki" }).getAttribute("aria-current")).toBe("page")
		);
		await new Promise((r) => setTimeout(r, 20));
		expect(document.title).toBe("Wiki — Sample");
	});
});
