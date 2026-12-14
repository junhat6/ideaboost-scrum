import { describe, expect, it } from "vitest";
import { issueTree, type TreeIssue } from "./tree";

const item = (
	id: string,
	number: number,
	type_key: string,
	parent_id: string | null = null
): TreeIssue => ({ id, number, title: id, type_key, parent_id });

describe("issueTree", () => {
	const epics = [item("E2", 2, "epic"), item("E1", 1, "epic")];

	it("puts PBIs under their Epic (by Epic number) and Tasks right after their PBI", () => {
		const issues = [
			item("t1", 10, "task", "p1"),
			item("p2", 5, "story", "E2"),
			item("p1", 4, "story", "E1"),
			item("t2", 11, "task", "p2"),
			item("p3", 6, "story", "E1"),
		];
		const rows = issueTree(issues, epics);
		expect(rows.map((r) => [r.issue.id, r.depth, r.epic?.id ?? null])).toEqual([
			["p1", 0, "E1"],
			["t1", 1, null],
			["p3", 0, null],
			["p2", 0, "E2"],
			["t2", 1, null],
		]);
	});

	it("puts rows with no Epic or no listed parent last, under a blank heading", () => {
		const rows = issueTree(
			[item("t9", 9, "task", "gone"), item("p1", 1, "story", "E1"), item("p0", 2, "story")],
			epics
		);
		expect(rows.map((r) => [r.issue.id, r.depth, r.epic?.id ?? null, !!r.noEpic])).toEqual([
			["p1", 0, "E1", false],
			["t9", 0, null, true],
			["p0", 0, null, false],
		]);
	});

	it("uses a listed Epic as the heading instead of a row", () => {
		const rows = issueTree([item("E1", 1, "epic"), item("p1", 3, "story", "E1")], []);
		expect(rows.map((r) => [r.issue.id, r.epic?.id ?? null])).toEqual([["p1", "E1"]]);
	});
});
