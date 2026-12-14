// ListSection — project colour tints the issue ref with the issue's project colour.
import { render, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import type { Issue, TaskStatus } from "../board-utils";
import ListSection from "./ListSection";
import type { ProjectMeta } from "./types";

const STATUSES: TaskStatus[] = [
	{ id: "st-todo", key: "todo", name: "Todo", category: "todo", color: null },
];

function makeIssue(overrides: Partial<Issue> = {}): Issue {
	return {
		id: "i1",
		number: 1,
		title: "Alpha issue",
		priority: "high",
		assignee_id: null,
		assignee_name: null,
		parent_id: null,
		project_id: "p1",
		project_key: "PROJ",
		project_name: "Projektor",
		type_key: null,
		type_name: null,
		status_id: "st-todo",
		status_key: "todo",
		status_name: "Todo",
		status_category: "todo",
		sprint_id: null,
		updated_at: 1000,
		created_at: 1000,
		...overrides,
	};
}

function renderList(issues: Issue[], projects: ProjectMeta[]) {
	render(
		<ListSection
			issues={issues}
			projects={projects}
			statuses={STATUSES}
			updatingId={null}
			updatingPriorityId={null}
			changeStatus={() => {}}
			changePriority={() => {}}
			sortBy="number"
			sortDir="asc"
			onSort={() => {}}
			nextCursor={null}
			loadingMore={false}
			loadMore={() => {}}
		/>
	);
}

describe("ListSection — project colour", () => {
	it("tints a row's ref with its project's colour", () => {
		const projects: ProjectMeta[] = [
			{ id: "p1", key: "PROJ", name: "Projektor", description: null, color: "#0090ff" },
		];
		renderList([makeIssue()], projects);

		expect(screen.getByText("PROJ-1").style.color).toBe("rgb(0, 144, 255)");
	});

	it("leaves a row's ref untinted when its project has no colour", () => {
		const projects: ProjectMeta[] = [
			{ id: "p1", key: "PROJ", name: "Projektor", description: null, color: null },
		];
		renderList([makeIssue()], projects);

		expect(screen.getByText("PROJ-1").style.color).toBe("");
	});

	it("tints each row with its own project's colour", () => {
		const projects: ProjectMeta[] = [
			{ id: "p1", key: "PROJ", name: "Projektor", description: null, color: "#e5484d" },
			{ id: "p2", key: "OTHR", name: "Other", description: null, color: "#46a758" },
		];
		renderList(
			[
				makeIssue(),
				makeIssue({
					id: "i2",
					number: 2,
					title: "Beta issue",
					project_id: "p2",
					project_key: "OTHR",
					project_name: "Other",
				}),
			],
			projects
		);

		expect(screen.getByText("PROJ-1").style.color).toBe("rgb(229, 72, 77)");
		expect(screen.getByText("OTHR-2").style.color).toBe("rgb(70, 167, 88)");
	});
});

// Multiple assignees (Dec 2026): the assignee cell shows the first name +N,
// with the full set in the tooltip; an unassigned issue still shows "—".
describe("ListSection — multiple assignees", () => {
	const projects: ProjectMeta[] = [
		{ id: "p1", key: "PROJ", name: "Projektor", description: null, color: null },
	];

	it("renders first +N with the full set in the title", () => {
		renderList(
			[
				makeIssue({
					assignee_id: "u1",
					assignee_name: "Ana",
					assignees: [
						{ id: "u1", name: "Ana" },
						{ id: "u2", name: "Ben" },
					],
				}),
			],
			projects
		);
		const cell = screen.getByText("Ana +1");
		expect(cell.getAttribute("title")).toBe("Ana, Ben");
	});

	it("falls back to the legacy single-assignee fields when no array is present", () => {
		renderList([makeIssue({ assignee_id: "u1", assignee_name: "Ana" })], projects);
		expect(screen.getByText("Ana")).toBeTruthy();
	});

	it("shows a dash for an unassigned issue", () => {
		renderList([makeIssue({ assignees: [] })], projects);
		expect(screen.getByText("—")).toBeTruthy();
	});
});

describe("ListSection — school tree (Laminar fork)", () => {
	it("shows Epic headings, PBIs, and their Tasks indented under them", () => {
		const epic = makeIssue({ id: "e1", number: 1, title: "アプリ", type_key: "epic" });
		const pbi = makeIssue({
			id: "pb",
			number: 2,
			title: "架空の取り組み",
			type_key: "story",
			parent_id: "e1",
		});
		const task = makeIssue({
			id: "tk",
			number: 3,
			title: "架空を直す",
			type_key: "task",
			parent_id: "pb",
		});
		render(
			<ListSection
				issues={[task, pbi]}
				projects={[]}
				statuses={STATUSES}
				updatingId={null}
				updatingPriorityId={null}
				changeStatus={() => {}}
				changePriority={() => {}}
				sortBy="number"
				sortDir="asc"
				onSort={() => {}}
				nextCursor={null}
				loadingMore={false}
				loadMore={() => {}}
				epics={[epic]}
			/>
		);
		const rows = [...document.querySelectorAll("tbody tr")].map((r) => r.textContent ?? "");
		expect(rows[0]).toBe("アプリ");
		expect(rows[1]).toContain("架空の取り組み");
		expect(rows[2]).toContain("架空を直す");
		expect(screen.getByText("架空の取り組み").className).toContain("font-semibold");
		expect(screen.getByText("架空を直す").closest("td")?.className).toContain("pl-8");
	});
});

describe("ListSection — school tree loads every page (Laminar fork)", () => {
	it("asks for the next page at once in tree mode, and not otherwise", () => {
		const observed = vi.fn();
		vi.stubGlobal(
			"IntersectionObserver",
			class {
				observe() {
					observed();
				}
				disconnect() {}
			}
		);
		const loadMore = vi.fn();
		const props = {
			issues: [makeIssue({ id: "pb", type_key: "story" })],
			projects: [],
			statuses: STATUSES,
			updatingId: null,
			updatingPriorityId: null,
			changeStatus: () => {},
			changePriority: () => {},
			sortBy: "number" as const,
			sortDir: "asc" as const,
			onSort: () => {},
			nextCursor: "c1",
			loadingMore: false,
			loadMore,
		};
		const { unmount } = render(<ListSection {...props} />);
		expect(loadMore).not.toHaveBeenCalled();
		unmount();
		expect(observed).toHaveBeenCalledTimes(1);
		render(<ListSection {...props} epics={[]} />);
		expect(loadMore).toHaveBeenCalledTimes(1);
		// the scroll sentinel does not also ask for it (the same page twice)
		expect(observed).toHaveBeenCalledTimes(1);
		vi.unstubAllGlobals();
	});
});
