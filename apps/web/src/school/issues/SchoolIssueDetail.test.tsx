// The school project's issue page: a PBI shows its story in three parts under the title and lists
// its Tasks; a Task shows where it sits (Epic › PBI) instead of the parent badge.
import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import IssueDetail from "../../islands/IssueDetail";

const base = {
	priority: "none",
	assignee_id: null,
	assignee_name: null,
	project_key: "SCRUM",
	project_name: "学校のスクラム",
	status_id: "st",
	status_key: "todo",
	status_name: "Todo",
	status_category: "todo",
	created_at: 1000,
	updated_at: 1000,
	customFields: [],
};
const EPIC = {
	...base,
	id: "e1",
	number: 1,
	title: "アプリ",
	body: "架空の束",
	parent_id: null,
	type_key: "epic",
	type_name: "Epic",
};
const PBI = {
	...base,
	id: "p1",
	number: 2,
	title: "架空の取り組み",
	body: "架空の参加者として、付箋を続けて書きたい。なぜなら、忘れる前に残したいからだ。\n\n## デモ手順\n\n- 架空の画面で書くと板に出る",
	parent_id: "e1",
	type_key: "story",
	type_name: "Story",
};
const TASK = {
	...base,
	id: "t1",
	number: 3,
	title: "架空の欄を足す",
	body: "## 完了条件\n\n- 欄がある",
	parent_id: "p1",
	type_key: "task",
	type_name: "Task",
};
const byId: Record<string, unknown> = { e1: EPIC, p1: PBI, t1: TASK };

function setup() {
	vi.stubGlobal(
		"fetch",
		vi.fn().mockImplementation((url: string) => {
			const u = String(url);
			const ok = (v: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(v) });
			if (u.includes("/comments") || u.includes("/links") || u.includes("task-")) return ok([]);
			if (u.includes("parentId=p1")) return ok({ items: [TASK] });
			if (u.includes("parentId=")) return ok({ items: [] });
			const id = u.split("?")[0].split("/").pop() as string;
			return ok(byId[id] ?? PBI);
		})
	);
}

beforeEach(() => {
	localStorage.clear();
	history.replaceState(null, "", "/");
	setup();
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe("school PBI page", () => {
	it("shows the story's three parts under the title, not again in the body", async () => {
		render(<IssueDetail issueId="p1" />);
		const story = await screen.findByTestId("story");
		const parts = [...story.querySelectorAll("span")].map((s) => s.textContent);
		expect(parts).toEqual([
			"架空の参加者として、",
			"付箋を続けて書きたい。",
			"なぜなら、忘れる前に残したいからだ。",
		]);
		expect(screen.getAllByText(/付箋を続けて書きたい/)).toHaveLength(1);
		expect(screen.getByText("デモ手順")).toBeDefined();
	});

	it("lists its Tasks and shows its Epic above the title", async () => {
		render(<IssueDetail issueId="p1" />);
		await waitFor(() => expect(screen.getByText("架空の欄を足す")).toBeDefined());
		const trail = await screen.findByTestId("school-trail");
		await waitFor(() => expect(trail.textContent).toBe("アプリ"));
		expect(screen.queryByText(/Epic:/)).toBeNull();
	});
});

describe("school Task page", () => {
	it("shows Epic › PBI above the title and no story", async () => {
		render(<IssueDetail issueId="t1" />);
		const trail = await screen.findByTestId("school-trail");
		await waitFor(() => expect(trail.textContent).toBe("アプリ›架空の取り組み"));
		expect(screen.queryByTestId("story")).toBeNull();
		expect(screen.queryByText(/Story:/)).toBeNull();
	});
});
