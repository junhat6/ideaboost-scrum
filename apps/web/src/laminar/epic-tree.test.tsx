// Laminar: the Epics page opens Epic → PBI → Task in place (laminar/epic-tree.tsx).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EpicList from "../islands/EpicList";
import { __resetProjectStoreForTests } from "../lib/project-context";
import { forgetRememberedState } from "../lib/remembered-state";
import { childrenIndex, progressOf } from "./epic-tree";

const base = {
	priority: "medium",
	assignee_id: null,
	assignee_name: null,
	project_id: "p1",
	project_key: "DEMO",
	project_name: "見本",
	type_name: null,
	status_id: "s",
	status_key: "todo",
	status_name: "Todo",
	status_category: "todo",
	sprint_id: null,
	updated_at: 1,
	created_at: 1,
};
const sp = (n: number) => [{ key: "story_points", label: "SP", type: "number", value: String(n) }];
const hours = (n: number) => [
	{ key: "estimate_hours", label: "h", type: "number", value: String(n) },
];

const EPIC = {
	...base,
	id: "e1",
	number: 1,
	title: "見本の Epic",
	type_key: "epic",
	parent_id: null,
};
const PBI = {
	...base,
	id: "s1",
	number: 2,
	title: "見本の PBI",
	type_key: "story",
	parent_id: "e1",
	status_category: "in_progress",
	status_name: "In Progress",
	customFields: sp(3),
	body: "架空の参加者として、付箋を続けて書きたい。なぜなら、忘れる前に残したいからだ。\n\n## デモ手順\n\n- 架空の板を開く",
};
const PBI_DONE = {
	...base,
	id: "s2",
	number: 3,
	title: "終わった PBI",
	type_key: "story",
	parent_id: "e1",
	status_category: "done",
	status_name: "Done",
	customFields: sp(2),
};
const TASK = {
	...base,
	id: "t1",
	number: 4,
	title: "見本の Task",
	type_key: "task",
	parent_id: "s1",
	customFields: hours(4),
	body: "## 完了条件\n\n- 架空の欄がある",
};

function serve(calls: string[] = []) {
	vi.stubGlobal(
		"fetch",
		vi.fn().mockImplementation((url: string) => {
			const u = String(url);
			calls.push(u);
			let body: unknown = {};
			if (u.includes("/api/task-types")) body = [{ id: "tt1", key: "epic", name: "Epic" }];
			else if (u.includes("/api/projects")) body = [{ id: "p1", key: "DEMO", name: "見本" }];
			else if (u.includes("/api/issues"))
				body = {
					items: u.includes("excludeTypeIds") ? [PBI, PBI_DONE, TASK] : [EPIC],
				};
			return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
		})
	);
	return calls;
}

const toggle = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

beforeEach(() => {
	__resetProjectStoreForTests();
	forgetRememberedState();
	history.replaceState(null, "", "?projectId=p1");
});
afterEach(() => {
	cleanup();
	history.replaceState(null, "", "/");
});

describe("Epics: Epic → PBI → Task in place", () => {
	it("reads every issue under the epics once, with bodies", async () => {
		const calls = serve();
		render(<EpicList />);
		await screen.findByRole("button", { name: "Expand all" });
		const child = calls.find((u) => u.includes("excludeTypeIds"));
		expect(child).toContain("excludeTypeIds=tt1");
		expect(child).toContain("includeBody=1");
		expect(child).toContain("project=p1");
	});

	it("shows the children's progress and SP on the epic row", async () => {
		serve();
		render(<EpicList />);
		await screen.findByRole("button", { name: "Expand all" });
		expect(screen.getByText("1/2")).toBeTruthy();
		expect(screen.getByText("2/5 SP")).toBeTruthy();
	});

	it("opens an epic, then a PBI (story, demo steps, tasks), then a task (done criteria)", async () => {
		serve();
		render(<EpicList />);
		await screen.findByRole("button", { name: "Expand all" });
		expect(screen.queryByText("見本の PBI")).toBeNull();

		fireEvent.click(toggle("見本の Epic"));
		expect(toggle("見本の Epic").getAttribute("aria-expanded")).toBe("true");
		expect(screen.getByText("見本の PBI")).toBeTruthy();
		expect(screen.getByText("3 SP")).toBeTruthy();
		expect(screen.queryByText("見本の Task")).toBeNull();

		fireEvent.click(toggle("見本の PBI"));
		expect(screen.getByText("付箋を続けて書きたい。")).toBeTruthy();
		expect(screen.getByText("デモ手順")).toBeTruthy();
		expect(screen.getByText("見本の Task")).toBeTruthy();
		expect(screen.getByText("4h")).toBeTruthy();
		expect(screen.queryByText("完了条件")).toBeNull();

		fireEvent.click(toggle("見本の Task"));
		expect(screen.getByText("完了条件")).toBeTruthy();

		fireEvent.click(toggle("見本の Epic"));
		expect(screen.queryByText("見本の PBI")).toBeNull();
	});

	it("keeps a link to each row's own page", async () => {
		serve();
		render(<EpicList />);
		await screen.findByRole("button", { name: "Expand all" });
		fireEvent.click(toggle("見本の Epic"));
		expect(screen.getByRole("link", { name: "DEMO-2" }).getAttribute("href")).toBe(
			"/projects/DEMO/issues/2/pbi"
		);
	});

	it("opens and closes everything with one button", async () => {
		serve();
		render(<EpicList />);
		fireEvent.click(await screen.findByRole("button", { name: "Expand all" }));
		expect(screen.getByText("デモ手順")).toBeTruthy();
		expect(screen.getByText("完了条件")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
		expect(screen.queryByText("見本の PBI")).toBeNull();
	});

	it("draws the open rows at once when the tab is visited again", async () => {
		serve();
		const first = render(<EpicList />);
		await screen.findByRole("button", { name: "Expand all" });
		fireEvent.click(toggle("見本の Epic"));
		fireEvent.click(toggle("見本の PBI"));
		first.unmount();

		serve();
		render(<EpicList />);
		expect(screen.queryByText(/Loading/)).toBeNull();
		expect(screen.getByText("見本の Task")).toBeTruthy();
		await waitFor(() => expect(toggle("見本の PBI").getAttribute("aria-expanded")).toBe("true"));
	});
});

describe("progressOf / childrenIndex", () => {
	it("leaves dropped children out and sums SP", () => {
		const dropped = { ...PBI_DONE, id: "x", status_category: "cancelled", customFields: sp(8) };
		expect(progressOf([PBI, PBI_DONE, dropped])).toEqual({
			done: 1,
			total: 2,
			doneSp: 2,
			totalSp: 5,
		});
	});

	it("never puts an epic under a row", () => {
		const nested = { ...EPIC, id: "e2", parent_id: "e1" };
		expect(
			childrenIndex([nested, PBI])
				.get("e1")
				?.map((i) => i.id)
		).toEqual(["s1"]);
	});
});
