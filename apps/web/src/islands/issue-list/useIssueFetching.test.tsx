import { render, waitFor } from "@testing-library/preact";
import { act } from "preact/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetRememberedState } from "../../lib/remembered-state";
import type { Issue } from "../board-utils";
import { useIssueFetching } from "./useIssueFetching";

const apiFetch = vi.fn();
vi.mock("../../utils/api-client", () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));

const issue = (n: number) => ({ id: `i${n}`, number: n }) as unknown as Issue;
const FILTERS = {
	filterStatuses: [],
	filterPriorities: [],
	filterProject: "",
	filterType: "",
	filterEpicId: "",
	filterSprintId: "",
	hideEpics: false,
	filterDateField: "",
	filterDateFrom: "",
	filterDateTo: "",
} as unknown as Parameters<typeof useIssueFetching>[2];

type Hook = ReturnType<typeof useIssueFetching>;
function mount() {
	const box: { hook?: Hook } = {};
	function Probe() {
		box.hook = useIssueFetching("ws", "list", FILTERS, [], []);
		return null;
	}
	render(<Probe />);
	return box;
}

describe("useIssueFetching loadMore (Laminar)", () => {
	beforeEach(() => {
		forgetRememberedState();
		apiFetch.mockReset();
	});

	it("adds a page only once when it is asked for twice", async () => {
		apiFetch.mockImplementation(async (url: string) =>
			url.includes("cursor=")
				? { items: [issue(2)], nextCursor: null, total: null }
				: { items: [issue(1)], nextCursor: 1, total: 2 }
		);
		const box = mount();
		await waitFor(() => expect(box.hook?.issues).toHaveLength(1));
		const { loadMore } = box.hook as Hook;
		await act(async () => {
			await Promise.all([loadMore(), loadMore()]);
		});
		expect(box.hook?.issues.map((i) => i.id)).toEqual(["i1", "i2"]);
	});

	it("drops a page that arrives after the list was fetched again", async () => {
		let release: () => void = () => {};
		apiFetch.mockImplementation(async (url: string) => {
			if (!url.includes("cursor=")) return { items: [issue(1)], nextCursor: 1, total: 2 };
			await new Promise<void>((r) => {
				release = r;
			});
			return { items: [issue(2)], nextCursor: null, total: null };
		});
		const box = mount();
		await waitFor(() => expect(box.hook?.issues).toHaveLength(1));
		let pending: Promise<void> | undefined;
		act(() => {
			pending = (box.hook as Hook).loadMore();
		});
		await act(async () => {
			await (box.hook as Hook).fetchIssues();
		});
		await act(async () => {
			release();
			await pending;
		});
		expect(box.hook?.issues.map((i) => i.id)).toEqual(["i1"]);
	});
});
