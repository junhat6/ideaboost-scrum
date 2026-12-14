// What the daily keeps in the browser until the server has it (keep.ts).
import { describe, expect, it } from "vitest";
import {
	addRaw,
	afterSave,
	EMPTY_KEPT,
	keepKey,
	liveRun,
	RUN_STALE_MS,
	type Run,
	readKept,
	writeKept,
} from "./keep";

class MemoryStore {
	items = new Map<string, string>();
	getItem(k: string) {
		return this.items.get(k) ?? null;
	}
	setItem(k: string, v: string) {
		this.items.set(k, v);
	}
	removeItem(k: string) {
		this.items.delete(k);
	}
}

const run = (at: number): Run => ({
	phase: "a",
	startedAt: at - 60_000,
	laps: { general: 30_000 },
	host: true,
	tab: "t1",
	session: null,
	at,
});

describe("keep", () => {
	it("writes the unsaved part per workspace and day, and drops the copy once nothing is left", () => {
		const store = new MemoryStore();
		const key = keepKey("ws", "2026-12-14");
		writeKept(store, key, {
			...EMPTY_KEPT,
			drafts: { a: { today: "並び替え" } },
			heard: { b: ["昨日は一覧"] },
			run: run(1000),
		});
		const back = readKept(store, key);
		expect(back.drafts).toEqual({ a: { today: "並び替え" } });
		expect(back.heard).toEqual({ b: ["昨日は一覧"] });
		expect(back.run?.phase).toBe("a");
		expect(readKept(store, keepKey("ws", "2026-12-15"))).toEqual(EMPTY_KEPT);
		writeKept(store, key, EMPTY_KEPT);
		expect(store.items.size).toBe(0);
	});

	it("reads nothing from a broken or blocked store", () => {
		const store = new MemoryStore();
		store.setItem("k", "{not json");
		expect(readKept(store, "k")).toEqual(EMPTY_KEPT);
		expect(readKept(null, "k")).toEqual(EMPTY_KEPT);
		const full = {
			getItem: () => null,
			setItem: () => {
				throw new Error("full");
			},
			removeItem: () => {},
		};
		expect(() => writeKept(full, "k", { ...EMPTY_KEPT, notes: { general: "x" } })).not.toThrow();
	});

	it("picks a run up again only while it is fresh", () => {
		const now = 10_000_000;
		expect(liveRun(run(now - 60_000), now)?.tab).toBe("t1");
		expect(liveRun(run(now - RUN_STALE_MS - 1), now)).toBeNull();
		expect(liveRun(null, now)).toBeNull();
	});

	it("keeps the words that came in while a save was on its way", () => {
		expect(afterSave({ today: "並び替え" }, { today: "並び替え" })).toBeUndefined();
		expect(afterSave({ today: "並び替えと検索", blockers: "なし" }, { today: "並び替え" })).toEqual(
			{
				today: "並び替えと検索",
				blockers: "なし",
			}
		);
		expect(afterSave(undefined, { today: "x" })).toBeUndefined();
	});

	it("puts heard words in as said, and words without a lead-in in 昨日 rather than nowhere", () => {
		const first = addRaw({}, undefined, "えーと、一覧を作りました", null);
		expect(first.draft).toEqual({ yesterday: "えーと、一覧を作りました" });
		const next = addRaw(first.draft, undefined, "今日は並び替えです", first.routed);
		expect(next.draft.today).toBe("並び替えです");
		expect(next.routed).toBe("today");
		const onSaved = addRaw(
			{},
			{ yesterday: "前から", today: "", blockers: "" },
			"続き",
			"yesterday"
		);
		expect(onSaved.draft.yesterday).toBe("前から\n続き");
	});
});
