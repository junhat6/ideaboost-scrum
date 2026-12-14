import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetRememberedState } from "../../lib/remembered-state";
import Backlog, { BacklogView } from "./Backlog";
import { type BacklogPbi, type BacklogSnapshot, backlogOf, moved } from "./model";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	forgetRememberedState();
});

const pbi = (id: number, o: Partial<BacklogPbi> = {}): BacklogPbi => ({
	id,
	ref: `B-${id}`,
	kind: "pbi",
	sprint: null,
	title: `作り物 ${id}`,
	status: "着手可能",
	state: "open",
	points: id,
	...o,
});
const SNAP: BacklogSnapshot = {
	sprints: [
		{ number: 4, start: "2026-12-01", review: "2026-12-09" },
		{ number: 5, start: "2026-12-09", review: "2026-12-17" },
		{ number: 6, start: "2026-12-17", review: "2026-12-25" },
	],
	pbis: [
		pbi(1),
		pbi(2, { sprint: 5 }),
		pbi(3, { sprint: 6 }),
		pbi(4, { state: "closed", status: "完了" }),
		pbi(5, { status: "見送り" }),
		pbi(6, { kind: "task" }),
		pbi(7, { points: null }),
	],
};
const refs = (c: Element) =>
	[...c.querySelectorAll("[data-pbi]")].map((e) => e.getAttribute("data-pbi"));

describe("the backlog", () => {
	it("is the open PBIs outside the sprint running today, in the record's order", () => {
		expect(backlogOf(SNAP, "2026-12-14").map((p) => p.id)).toEqual([1, 3, 7]);
		// On the review day both sprints run; the first one is the current one (as flow picks it).
		expect(backlogOf(SNAP, "2026-12-09").map((p) => p.id)).toEqual([1, 2, 3, 7]);
		expect(moved(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
	});

	it("shows the order and the SP on one screen with nothing to fill in", () => {
		const { container } = render(
			<BacklogView items={backlogOf(SNAP, "2026-12-14")} save={vi.fn()} />
		);
		expect(container.querySelector("[data-totals]")?.textContent).toContain(
			"3件 ・ 4 SP ・ SP なし 1件"
		);
		expect(screen.getByRole("option", { name: "1. 作り物 1 1 SP" })).toBeTruthy();
		expect(container.querySelectorAll("input, textarea, select, button")).toHaveLength(0);
	});

	it("moves a PBI with Alt+↑ / Alt+↓ and saves the whole order; ↑ / ↓ only move the focus", async () => {
		const save = vi.fn().mockResolvedValue(undefined);
		const { container } = render(<BacklogView items={backlogOf(SNAP, "2026-12-14")} save={save} />);
		const row = container.querySelector('[data-pbi="B-7"]') as HTMLElement;
		fireEvent.keyDown(row, { key: "ArrowUp" });
		expect(save).not.toHaveBeenCalled();
		fireEvent.keyDown(row, { key: "ArrowUp", altKey: true });
		expect(refs(container)).toEqual(["B-1", "B-7", "B-3"]);
		expect(save.mock.calls[0][0].map((p: BacklogPbi) => p.ref)).toEqual(["B-1", "B-7", "B-3"]);
		expect(screen.getByRole("status").textContent).toContain("2 番目");
		await waitFor(() => expect(document.activeElement?.getAttribute("data-pbi")).toBe("B-7"));
	});

	it("puts the order back when it could not be saved", async () => {
		const save = vi.fn().mockRejectedValue(new Error("no"));
		const { container } = render(<BacklogView items={backlogOf(SNAP, "2026-12-14")} save={save} />);
		fireEvent.keyDown(container.querySelector('[data-pbi="B-1"]') as HTMLElement, {
			key: "ArrowDown",
			altKey: true,
		});
		await waitFor(() => expect(refs(container)).toEqual(["B-1", "B-3", "B-7"]));
		expect(screen.getByRole("status").textContent).toBe("並びを保存できませんでした");
	});

	it("drags a row with the pointer to where it is let go", () => {
		const save = vi.fn().mockResolvedValue(undefined);
		const { container } = render(<BacklogView items={backlogOf(SNAP, "2026-12-14")} save={save} />);
		const rows = [...container.querySelectorAll("[data-pbi]")] as HTMLElement[];
		rows.forEach((r, i) => {
			r.getBoundingClientRect = () => ({ top: i * 50, bottom: i * 50 + 40, height: 40 }) as DOMRect;
		});
		const last = rows[2];
		fireEvent.pointerDown(last, { button: 0, clientY: 120, pointerId: 1 });
		fireEvent.pointerMove(last, { clientY: 60, pointerId: 1 });
		fireEvent.pointerMove(last, { clientY: 5, pointerId: 1 });
		fireEvent.pointerUp(last, { clientY: 5, pointerId: 1 });
		expect(refs(container)).toEqual(["B-7", "B-1", "B-3"]);
		expect(save).toHaveBeenCalledTimes(1);
	});

	it("sends the rank op with refs (or numbers) to the record", async () => {
		const bodies: unknown[] = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (_url: string, init?: RequestInit) => {
				if (init?.method === "POST") bodies.push(JSON.parse(String(init.body)));
				const body = init?.method === "POST" ? { ok: true, results: [] } : SNAP;
				return new Response(JSON.stringify(body), {
					headers: { "Content-Type": "application/json" },
				});
			})
		);
		const { container } = render(<Backlog workspaceSlug="ws" />);
		await waitFor(() => expect(container.querySelector('[data-pbi="B-3"]')).not.toBeNull());
		fireEvent.keyDown(container.querySelector('[data-pbi="B-3"]') as HTMLElement, {
			key: "ArrowUp",
			altKey: true,
		});
		await waitFor(() => expect(bodies).toHaveLength(1));
		expect(bodies[0]).toMatchObject({ ops: [{ op: "rank", pbis: ["B-3", "B-1", "B-7"] }] });
	});
});
