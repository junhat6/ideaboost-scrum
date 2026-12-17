// The daily screen with a stubbed /api/school/daily (made-up people only).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DailyScrum, { CAPTION_EVENT, MIC_WAIT_MS } from "./DailyScrum";
import type { DailyView } from "./model";

const member = (userId: string, name: string) => ({
	userId,
	name,
	callNames: [name],
	avatar: null,
});
const VIEW: DailyView = {
	date: "2026-12-11",
	today: "2026-12-11",
	schoolDay: true,
	event: null,
	previousDate: "2026-12-10",
	project: { id: "p", key: "X", name: "演習" },
	sprint: { id: "s", name: "Sprint 3", goal: null, day: 4, total: 9 },
	members: [member("a", "アオイ"), member("b", "ハルト"), member("c", "ミナ")],
	entries: {
		a: {
			yesterday: "一覧を作った",
			today: "並び替え",
			blockers: "",
			absent: false,
			rev: 1,
			updatedAt: 0,
		},
		b: { yesterday: "", today: "", blockers: "", absent: true, rev: 1, updatedAt: 0 },
	},
	previous: {},
	notes: { general: { body: "", rev: 0 }, teacher: { body: "", rev: 0 } },
	tasks: {},
	trace: {},
	canWrite: true,
};

/** A stand-in for the live room's socket: records what the screen sends and lets the test speak for the room. */
class FakeSocket {
	static all: FakeSocket[] = [];
	readyState = 0;
	sent: { t: string; [k: string]: unknown }[] = [];
	onopen: (() => void) | null = null;
	onmessage: ((e: { data: string }) => void) | null = null;
	onclose: (() => void) | null = null;
	constructor(public url: string) {
		FakeSocket.all.push(this);
	}
	send(raw: string) {
		this.sent.push(JSON.parse(raw));
	}
	close() {
		this.readyState = 3;
	}
	room(m: Record<string, unknown>) {
		this.readyState = 1;
		this.onmessage?.({ data: JSON.stringify(m) });
	}
}
const socket = () => FakeSocket.all[FakeSocket.all.length - 1];

/** This browser's storage, fresh for each test (Node's own localStorage is off here). */
class MemoryStorage {
	items = new Map<string, string>();
	getItem(k: string) {
		return this.items.get(k) ?? null;
	}
	setItem(k: string, v: string) {
		this.items.set(k, String(v));
	}
	removeItem(k: string) {
		this.items.delete(k);
	}
}

beforeEach(() => {
	vi.stubGlobal("localStorage", new MemoryStorage());
	FakeSocket.all = [];
	vi.stubGlobal("WebSocket", FakeSocket);
	vi.stubGlobal(
		"fetch",
		vi.fn(
			async () =>
				new Response(JSON.stringify(VIEW), { headers: { "Content-Type": "application/json" } })
		)
	);
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const speaker = () => document.querySelector(".sd-speaker h2, .sd-phase-note h2")?.textContent;

describe("DailyScrum", () => {
	it("shows the sprint and its school day, then starts on one button", async () => {
		render(<DailyScrum workspaceSlug="ws" />);
		await screen.findByText("Sprint 3");
		expect(document.querySelector(".sd-sprint-day")?.textContent).toContain("4日目");
		fireEvent.click(screen.getByRole("button", { name: /始める/ }));
		expect(speaker()).toBe("全体の連絡");
		expect(screen.getByRole("timer")).toBeTruthy();
	});

	it("moves with the keys, skips the absent member, and shows all three fields", async () => {
		render(<DailyScrum workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		fireEvent.keyDown(window, { key: "ArrowDown" });
		expect(speaker()).toBe("アオイ");
		expect(screen.getByDisplayValue("一覧を作った")).toBeTruthy();
		expect(screen.getAllByRole("textbox")).toHaveLength(3);
		fireEvent.keyDown(window, { key: "j" });
		expect(speaker()).toBe("ミナ");
		fireEvent.keyDown(window, { key: "PageUp" });
		expect(speaker()).toBe("アオイ");
		fireEvent.keyDown(window, { key: "K" });
		expect(speaker()).toBe("全体の連絡");
	});

	it("shows captions sent by the voice module and the summary at the end", async () => {
		render(<DailyScrum workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		window.dispatchEvent(new CustomEvent(CAPTION_EVENT, { detail: "作り物の字幕" }));
		await waitFor(() => expect(screen.getByText("作り物の字幕")).toBeTruthy());
		for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: "PageDown" });
		expect(screen.getByRole("table")).toBeTruthy();
		expect(screen.getByText("欠席")).toBeTruthy();
	});
});

describe("DailyScrum with voice", () => {
	it("routes what is heard into the speaker's fields", async () => {
		const handlers: { onCommitted?: (t: string) => void } = {};
		vi.doMock("./voice", () => ({
			startVoice: (o: { onCommitted: (t: string) => void; onState: (s: string) => void }) => {
				handlers.onCommitted = o.onCommitted;
				o.onState("listening");
				return { stop: () => {} };
			},
		}));
		vi.resetModules();
		const { default: Screen } = await import("./DailyScrum");
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(
						JSON.stringify({ ...VIEW, entries: {}, features: { voice: true, ai: false } }),
						{
							headers: { "Content-Type": "application/json" },
						}
					)
			)
		);
		render(<Screen workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		expect(screen.getByRole("status", { name: "聞き取り中" })).toBeTruthy();
		fireEvent.keyDown(window, { key: "ArrowDown" });
		handlers.onCommitted?.("昨日やったことは一覧を作りました。今日やることは並び替えです");
		await waitFor(() => expect(screen.getByDisplayValue("一覧を作りました。")).toBeTruthy());
		expect(screen.getByDisplayValue("並び替えです")).toBeTruthy();
		vi.doUnmock("./voice");
	});
});

describe("DailyScrum switched by voice", () => {
	it("moves to the named speaker and on after 以上です, without a key press", async () => {
		const h: { onPartial?: (t: string) => void; onCommitted?: (t: string) => void } = {};
		vi.doMock("./voice", () => ({
			startVoice: (o: {
				onPartial: (t: string) => void;
				onCommitted: (t: string) => void;
				onState: (s: string) => void;
			}) => {
				h.onPartial = o.onPartial;
				h.onCommitted = o.onCommitted;
				o.onState("listening");
				return { stop: () => {} };
			},
		}));
		vi.resetModules();
		const { default: Screen } = await import("./DailyScrum");
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(
						JSON.stringify({ ...VIEW, entries: {}, features: { voice: true, ai: false } }),
						{
							headers: { "Content-Type": "application/json" },
						}
					)
			)
		);
		render(<Screen workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		h.onPartial?.("ミナです");
		await waitFor(() => expect(speaker()).toBe("ミナ"));
		h.onCommitted?.("ミナです。今日やることは詳細画面です");
		await waitFor(() => expect(screen.getByDisplayValue("詳細画面です")).toBeTruthy());
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(Date.now() + 10_000);
		h.onCommitted?.("以上です。");
		vi.useRealTimers();
		await waitFor(() => expect(speaker()).toBe("先生の講評"));
		vi.doUnmock("./voice");
	});
});

describe("DailyScrum with the AI", () => {
	it("fills the speaker's fields from the AI's tidy of the turn, not the raw words", async () => {
		const handlers: { onCommitted?: (t: string) => void } = {};
		vi.doMock("./voice", () => ({
			startVoice: (o: { onCommitted: (t: string) => void; onState: (s: string) => void }) => {
				handlers.onCommitted = o.onCommitted;
				o.onState("listening");
				return { stop: () => {} };
			},
		}));
		vi.resetModules();
		const { default: Screen } = await import("./DailyScrum");
		const bodies: Record<string, unknown>[] = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init?: RequestInit) => {
				const json = (v: unknown) =>
					new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } });
				if (String(url).endsWith("/ai")) {
					const b = JSON.parse(String(init?.body)) as Record<string, unknown>;
					bodies.push(b);
					if (b.mode === "tidy")
						return json({
							mode: "tidy",
							result: { yesterday: "一覧を作った", today: "並び替えを仕上げる", blockers: "" },
						});
					return json({ mode: b.mode, result: { yesterday: "", today: "", blockers: "" } });
				}
				if (init?.method === "PUT")
					return json({
						yesterday: "",
						today: "",
						blockers: "",
						absent: false,
						rev: 1,
						updatedAt: 0,
					});
				return json({ ...VIEW, entries: {}, features: { voice: true, ai: true } });
			})
		);
		render(<Screen workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		fireEvent.keyDown(window, { key: "ArrowDown" });
		handlers.onCommitted?.("えーと昨日は一覧を作りました。今日は並び替えを仕上げます");
		await waitFor(() => expect(screen.getByDisplayValue("一覧を作った")).toBeTruthy(), {
			timeout: 5000,
		});
		expect(screen.getByDisplayValue("並び替えを仕上げる")).toBeTruthy();
		expect(screen.queryByDisplayValue(/えーと/)).toBeNull();
		const t = bodies.find((b) => b.mode === "tidy");
		expect(t?.transcript).toBe("えーと昨日は一覧を作りました。今日は並び替えを仕上げます");
		expect(bodies.some((b) => b.mode === "warm")).toBe(true);
		vi.doUnmock("./voice");
	}, 10_000);
});

describe("DailyScrum in the live room", () => {
	it("follows the screen that runs the daily: its turn and its captions", async () => {
		render(<DailyScrum workspaceSlug="ws" />);
		await screen.findByText("Sprint 3");
		await waitFor(() => expect(socket()).toBeTruthy());
		expect(socket().url).toContain("/api/school/daily/live?date=2026-12-11");
		socket().room({ t: "hello", you: "me", host: { id: "other", phase: "a" }, mic: null });
		fireEvent.click(screen.getByRole("button", { name: /始める/ }));
		expect(speaker()).toBe("アオイ");
		expect(socket().sent.some((m) => m.t === "claim")).toBe(false);
		socket().room({ t: "phase", phase: "c" });
		await waitFor(() => expect(speaker()).toBe("ミナ"));
		socket().room({ t: "caption", phase: "c", lines: ["作り物の字幕"], partial: "" });
		await waitFor(() => expect(screen.getByText("作り物の字幕")).toBeTruthy());
	});

	it("runs the daily on the classroom mic when it is in the room", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(JSON.stringify({ ...VIEW, entries: {} }), {
						headers: { "Content-Type": "application/json" },
					})
			)
		);
		render(<DailyScrum workspaceSlug="ws" />);
		await screen.findByText("Sprint 3");
		await waitFor(() => expect(socket()).toBeTruthy());
		socket().room({ t: "hello", you: "me", host: null, mic: { state: "idle" } });
		fireEvent.click(screen.getByRole("button", { name: /始める/ }));
		const claim = socket().sent.find((m) => m.t === "claim");
		expect(claim?.listen).toBeTruthy();
		expect(claim?.terms).toEqual(["アオイ", "ハルト", "ミナ"]);
		socket().room({ t: "mic", mic: { state: "listening", session: claim?.listen } });
		await waitFor(() => expect(screen.getByRole("status", { name: "聞き取り中" })).toBeTruthy());
		expect(screen.getByRole("img", { name: "教室のマイク" })).toBeTruthy();
		fireEvent.keyDown(window, { key: "ArrowDown" });
		expect(socket().sent.at(-1)).toEqual({ t: "phase", phase: "a" });
		socket().room({
			t: "heard",
			kind: "partial",
			text: "昨日やったことは",
			session: claim?.listen,
		});
		socket().room({
			t: "heard",
			kind: "commit",
			text: "昨日やったことは一覧を作りました",
			session: claim?.listen,
		});
		await waitFor(() => expect(screen.getByDisplayValue("一覧を作りました")).toBeTruthy());
		expect(socket().sent.some((m) => m.t === "caption" && m.phase === "a")).toBe(true);
		// Words for another session are not ours.
		socket().room({ t: "heard", kind: "commit", text: "今日やることは別の回", session: "other" });
		for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: "PageDown" });
		expect(socket().sent.at(-1)).toEqual({ t: "release", phase: "end" });
	});

	it("hears on this device when the classroom mic does not start listening", async () => {
		render(<DailyScrum workspaceSlug="ws" />);
		await screen.findByText("Sprint 3");
		await waitFor(() => expect(socket()).toBeTruthy());
		socket().room({ t: "hello", you: "me", host: null, mic: { state: "idle" } });
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		try {
			fireEvent.click(screen.getByRole("button", { name: /始める/ }));
			const claim = socket().sent.find((m) => m.t === "claim");
			expect(claim?.listen).toBeTruthy();
			expect(screen.getByRole("img", { name: "教室のマイク" })).toBeTruthy();
			vi.advanceTimersByTime(MIC_WAIT_MS);
		} finally {
			vi.useRealTimers();
		}
		const again = socket()
			.sent.filter((m) => m.t === "claim")
			.at(-1);
		expect(again?.listen).toBeUndefined();
		await waitFor(() => expect(screen.getByRole("img", { name: "この端末のマイク" })).toBeTruthy());
	});

	it("hears on this device when the classroom mic is done with this screen's session", async () => {
		render(<DailyScrum workspaceSlug="ws" />);
		await screen.findByText("Sprint 3");
		await waitFor(() => expect(socket()).toBeTruthy());
		socket().room({ t: "hello", you: "me", host: null, mic: { state: "idle" } });
		fireEvent.click(screen.getByRole("button", { name: /始める/ }));
		const claim = socket().sent.find((m) => m.t === "claim");
		socket().room({ t: "mic", mic: { state: "listening", session: claim?.listen } });
		await waitFor(() => expect(screen.getByRole("status", { name: "聞き取り中" })).toBeTruthy());
		socket().room({ t: "mic", mic: { state: "idle", session: claim?.listen } });
		await waitFor(() => expect(screen.getByRole("img", { name: "この端末のマイク" })).toBeTruthy());
		expect(
			socket()
				.sent.filter((m) => m.t === "claim")
				.at(-1)?.listen
		).toBeUndefined();
	});

	it("asks the classroom mic again with a new session after the page is reloaded", async () => {
		const first = render(<DailyScrum workspaceSlug="ws" />);
		await screen.findByText("Sprint 3");
		await waitFor(() => expect(socket()).toBeTruthy());
		socket().room({ t: "hello", you: "me", host: null, mic: { state: "idle" } });
		fireEvent.click(screen.getByRole("button", { name: /始める/ }));
		const before = socket().sent.find((m) => m.t === "claim")?.listen;
		expect(before).toBeTruthy();
		first.unmount();

		render(<DailyScrum workspaceSlug="ws" />);
		await waitFor(() => expect(screen.getByRole("timer")).toBeTruthy());
		socket().room({
			t: "hello",
			you: "me",
			host: null,
			mic: { state: "listening", session: before },
		});
		await waitFor(() => expect(socket().sent.some((m) => m.t === "claim")).toBe(true));
		const after = socket().sent.find((m) => m.t === "claim")?.listen;
		expect(after).toBeTruthy();
		expect(after).not.toBe(before);
	});
});

describe("DailyScrum at the end", () => {
	it("puts the day into the school's sheet with one press and opens the rows", async () => {
		const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
		vi.stubGlobal(
			"open",
			vi.fn(() => tab)
		);
		const id = "a".repeat(30);
		const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
			const body = url.includes("/sheet")
				? {
						job: {
							id: "j",
							state: "done",
							result: {
								ok: true,
								tab: "DS管理簿",
								firstRow: 30,
								lastRow: 32,
								spreadsheetId: id,
								gid: 0,
							},
						},
					}
				: { ...VIEW, features: { voice: false, ai: false, sheet: true } };
			void init;
			return new Response(JSON.stringify(body), {
				headers: { "Content-Type": "application/json" },
			});
		});
		vi.stubGlobal("fetch", fetchMock);
		render(<DailyScrum workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: "PageDown" });
		fireEvent.click(screen.getByRole("button", { name: "管理簿へ入れる" }));
		await waitFor(() =>
			expect(screen.getByRole("status").textContent).toBe(
				"管理簿に入れました（DS管理簿 の 30〜32 行目）"
			)
		);
		expect(tab.location.href).toContain(`/spreadsheets/d/${id}/edit?gid=0#gid=0&range=A30`);
		expect(tab.opener).toBeNull();
		const post = fetchMock.mock.calls.find(
			([u, i]) => String(u).includes("/sheet") && i?.method === "POST"
		);
		expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ date: "2026-12-11" });
	});
});

describe("DailyScrum when the screen is left and opened again", () => {
	const json = (v: unknown) =>
		new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } });
	/** The server: GET gives the day as saved so far; PUT saves (or fails while `down`). */
	function server(opts: { down?: boolean } = {}) {
		const saved: DailyView = structuredClone({ ...VIEW, entries: {} });
		const puts: { url: string; body: Record<string, unknown>; keepalive?: boolean }[] = [];
		const state = { down: !!opts.down };
		const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
			if (init?.method === "PUT") {
				const body = JSON.parse(String(init.body)) as Record<string, unknown>;
				puts.push({ url: String(url), body, keepalive: init.keepalive });
				if (state.down) throw new TypeError("offline");
				const id = decodeURIComponent(String(url).split("/").at(-1) ?? "");
				const before = saved.entries[id] ?? {
					yesterday: "",
					today: "",
					blockers: "",
					absent: false,
					rev: 0,
					updatedAt: 0,
				};
				const e = { ...before, ...(body.fields as object), rev: before.rev + 1 };
				saved.entries[id] = e;
				return json(e);
			}
			return json(saved);
		});
		vi.stubGlobal("fetch", fetchMock);
		return { saved, puts, state };
	}

	it("sends what was typed when the page is left, and comes back on the same turn", async () => {
		const s = server();
		const first = render(<DailyScrum workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		fireEvent.keyDown(window, { key: "ArrowDown" });
		expect(speaker()).toBe("アオイ");
		const today = screen.getAllByRole("textbox")[1] as HTMLTextAreaElement;
		fireEvent.input(today, { target: { value: "並び替えを作る" } });
		// Leave before the save's short wait is over (another tab, in the app).
		first.unmount();
		await waitFor(() => expect(s.saved.entries.a?.today).toBe("並び替えを作る"));
		expect(s.puts.at(-1)?.keepalive).toBe(true);

		render(<DailyScrum workspaceSlug="ws" />);
		await waitFor(() => expect(speaker()).toBe("アオイ"));
		expect(screen.getByDisplayValue("並び替えを作る")).toBeTruthy();
		expect(screen.getByRole("timer")).toBeTruthy();
	});

	it("keeps what could not be sent, says so, and sends it once it can", async () => {
		const s = server({ down: true });
		const first = render(<DailyScrum workspaceSlug="ws" />);
		fireEvent.click(await screen.findByRole("button", { name: /始める/ }));
		fireEvent.keyDown(window, { key: "ArrowDown" });
		const today = screen.getAllByRole("textbox")[1] as HTMLTextAreaElement;
		fireEvent.input(today, { target: { value: "検索を作る" } });
		fireEvent.blur(today);
		await waitFor(() =>
			expect(screen.getByRole("alert").textContent).toContain("保存できていません")
		);
		// Closed while offline: the words stay in this browser.
		first.unmount();
		expect(s.saved.entries.a).toBeUndefined();

		s.state.down = false;
		render(<DailyScrum workspaceSlug="ws" />);
		await waitFor(() => expect(s.saved.entries.a?.today).toBe("検索を作る"));
		await waitFor(() => expect(screen.getByDisplayValue("検索を作る")).toBeTruthy());
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("shows what is saved for the day before the start", async () => {
		render(<DailyScrum workspaceSlug="ws" />);
		await screen.findByRole("button", { name: /始める/ });
		expect(screen.getByRole("table")).toBeTruthy();
		expect(screen.getByText("一覧を作った")).toBeTruthy();
	});
});

describe("DailyScrum's recent days", () => {
	it("lists today and the last school days, marks the ones with a record, and links to each", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(
						JSON.stringify({
							...VIEW,
							recent: [
								{ date: "2026-12-11", recorded: true },
								{ date: "2026-12-10", recorded: false },
								{ date: "2026-12-09", recorded: true },
								{ date: "2026-12-08", recorded: true },
							],
						}),
						{ headers: { "Content-Type": "application/json" } }
					)
			)
		);
		render(<DailyScrum workspaceSlug="ws" />);
		const nav = await screen.findByRole("navigation", { name: "日付" });
		const links = [...nav.querySelectorAll("a")];
		expect(links.map((a) => a.textContent)).toEqual(["12/11今日", "12/10木", "12/9水", "12/8火"]);
		expect(links[0].getAttribute("href")).toBe("/daily/");
		expect(links[0].getAttribute("aria-current")).toBe("date");
		expect(links[2].getAttribute("href")).toBe("/daily/?date=2026-12-09");
		expect(nav.querySelectorAll('[aria-label="記録あり"]')).toHaveLength(2);
	});
});
