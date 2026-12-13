// Genres as Epics: a PBI with a genre sits under the Epic of that genre (title = the genre),
// so Projektor's Epics tab and epic filter show the school's grouping, while the record
// (get_scrum's pbis, summary, genre) stays as it was. Fictional work only.
import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { seedDefaultCustomFields } from "../../services/custom-fields";
import { seedDefaultTaskStatuses } from "../../services/task-statuses";
import { seedDefaultTaskTypes } from "../../services/task-types";
import { authHeaders, seedFixture } from "../../test/helpers";
import { seedSchoolDefaults } from "../seed";

// biome-ignore lint/suspicious/noExplicitAny: response bodies are checked field by field
type Json = any;
let headers: Record<string, string>;
let wsId: string;
let n = 0;
const rid = () => `epics-${Date.now()}-${++n}`;

beforeEach(async () => {
	const f = await seedFixture({ role: "admin" });
	wsId = f.workspace.id;
	await seedDefaultTaskTypes(env.DB, f.workspace.id);
	await seedDefaultTaskStatuses(env.DB, f.workspace.id);
	await seedDefaultCustomFields(env.DB, f.workspace.id);
	await seedSchoolDefaults(env.DB, f.workspace.id);
	headers = authHeaders(f.token, f.workspace.slug);
});

const call = (method: string, path: string, body?: unknown) =>
	SELF.fetch(`http://localhost${path}`, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	}).then(async (r) => ({ status: r.status, body: (await r.json()) as Json }));
const write = (ops: unknown[], read?: unknown) =>
	call("POST", "/bot/scrum", { requestId: rid(), ops, ...(read ? { read } : {}) });

/** Each SCRUM issue's type, title and parent's title, by title. */
async function tree() {
	const rows = await env.DB.prepare(
		`SELECT i.title, tt.key AS type, pe.title AS parent FROM issues i
		 JOIN projects p ON p.id = i.project_id LEFT JOIN task_types tt ON tt.id = i.type_id
		 LEFT JOIN issues pe ON pe.id = i.parent_id WHERE p.key = 'SCRUM' AND i.workspace_id = ?`
	)
		.bind(wsId)
		.all<{ title: string; type: string; parent: string | null }>();
	return Object.fromEntries(rows.results.map((r) => [r.title, { type: r.type, parent: r.parent }]));
}

const SPRINT = { op: "sprint", number: 5, start: "2026-12-01", review: "2026-12-08" };

describe("genres as Epics", () => {
	it("puts a PBI under its genre's Epic, makes the Epic once, and keeps the record the same", async () => {
		const w = await write(
			[
				SPRINT,
				{ op: "pbi", ref: "a", sprint: 5, title: "架空 A", genre: "アプリ", points: 3 },
				{ op: "pbi", ref: "b", sprint: 5, title: "架空 B", genre: "アプリ", points: 2 },
				{ op: "pbi", ref: "c", sprint: 5, title: "架空 C", points: 1 },
				{ op: "task", ref: "t", pbi: "a", title: "架空 T", estimate: 2 },
			],
			{ sprint: 5 }
		);
		expect(w.status).toBe(200);
		const t = await tree();
		expect(t.アプリ).toEqual({ type: "epic", parent: null });
		expect(t["架空 A"]).toEqual({ type: "story", parent: "アプリ" });
		expect(t["架空 B"]).toEqual({ type: "story", parent: "アプリ" });
		expect(t["架空 C"]).toEqual({ type: "story", parent: null });
		expect(t["架空 T"]).toEqual({ type: "task", parent: "架空 A" });
		// The Epic is not a PBI: the record counts 3 PBIs and 6 SP as before.
		const snap = w.body.snapshot;
		expect(snap.pbis.map((p: Json) => [p.ref, p.genre])).toEqual([
			["a", "アプリ"],
			["b", "アプリ"],
			["c", null],
		]);
		expect(snap.summary[0]).toMatchObject({ pbis: 3, points: 6, tasks: 1, hours: 2 });
		const all = await call("GET", "/bot/scrum");
		expect(all.body.pbis.some((p: Json) => p.title === "アプリ")).toBe(false);
	});

	it("moves a PBI to another genre's Epic and takes it out when the genre is cleared", async () => {
		await write([SPRINT, { op: "pbi", ref: "a", sprint: 5, title: "架空 A", genre: "発信" }]);
		await write([{ op: "pbi", ref: "a", genre: "ハッカソン" }]);
		expect((await tree())["架空 A"].parent).toBe("ハッカソン");
		await write([{ op: "pbi", ref: "a", genre: null }]);
		expect((await tree())["架空 A"].parent).toBeNull();
		const r = await call("GET", "/bot/scrum");
		expect(r.body.pbis[0].genre).toBeNull();
	});

	it("reads the genre from the parent Epic, so moving it in the UI moves the genre", async () => {
		await write([
			SPRINT,
			{ op: "pbi", ref: "a", sprint: 5, title: "架空 A", genre: "アプリ" },
			{ op: "pbi", ref: "b", sprint: 5, title: "架空 B", genre: "発信" },
		]);
		const snap = (await call("GET", "/bot/scrum")).body;
		const epic = await env.DB.prepare(
			"SELECT i.id FROM issues i JOIN task_types tt ON tt.id = i.type_id WHERE tt.key = 'epic' AND i.title = '発信' AND i.workspace_id = ?"
		)
			.bind(wsId)
			.first<{ id: string }>();
		const a = await env.DB.prepare(
			"SELECT id FROM issues WHERE title = '架空 A' AND workspace_id = ?"
		)
			.bind(wsId)
			.first<{ id: string }>();
		expect(snap.pbis.find((p: Json) => p.ref === "a").genre).toBe("アプリ");
		const moved = await call("PATCH", `/api/issues/${a?.id}`, { parentId: epic?.id });
		expect(moved.status).toBe(200);
		const after = (await call("GET", "/bot/scrum")).body;
		expect(after.pbis.find((p: Json) => p.ref === "a").genre).toBe("発信");
	});

	it("leaves a parent that is not a genre Epic alone", async () => {
		await write([SPRINT, { op: "pbi", ref: "a", sprint: 5, title: "架空 A" }]);
		const proj = await env.DB.prepare(
			"SELECT id FROM projects WHERE key = 'SCRUM' AND workspace_id = ?"
		)
			.bind(wsId)
			.first<{ id: string }>();
		const own = await call("POST", "/api/issues", {
			projectId: proj?.id,
			title: "架空の大きな Epic",
			type: "epic",
		});
		const a = await env.DB.prepare(
			"SELECT id FROM issues WHERE title = '架空 A' AND workspace_id = ?"
		)
			.bind(wsId)
			.first<{ id: string }>();
		await call("PATCH", `/api/issues/${a?.id}`, { parentId: own.body.id });
		await write([{ op: "pbi", ref: "a", genre: "アプリ" }]);
		expect((await tree())["架空 A"].parent).toBe("架空の大きな Epic");
	});

	it("epics: links the PBIs that have a genre but no parent, once, and removes nothing", async () => {
		await write([
			SPRINT,
			{ op: "pbi", ref: "a", sprint: 5, title: "架空 A", genre: "アプリ" },
			{ op: "pbi", ref: "b", sprint: 5, title: "架空 B", genre: "その他" },
		]);
		// The record as it was before genres were Epics: genre in school_items, no parent.
		await env.DB.prepare(
			"UPDATE issues SET parent_id = NULL WHERE workspace_id = ? AND title IN ('架空 A', '架空 B')"
		)
			.bind(wsId)
			.run();
		await env.DB.prepare(`DELETE FROM issues WHERE workspace_id = ? AND title = 'その他'`)
			.bind(wsId)
			.run();
		const before = (await call("GET", "/bot/scrum")).body;
		expect(before.pbis.map((p: Json) => p.genre)).toEqual(["アプリ", "その他"]);

		const r = await write([{ op: "epics" }]);
		expect(r.status).toBe(200);
		const t = await tree();
		expect(t["架空 A"].parent).toBe("アプリ");
		expect(t["架空 B"].parent).toBe("その他");
		expect(Object.values(t).filter((x) => x.type === "epic")).toHaveLength(2);
		await write([{ op: "epics" }]);
		expect(Object.values(await tree()).filter((x) => x.type === "epic")).toHaveLength(2);
		const after = (await call("GET", "/bot/scrum")).body;
		expect(after.pbis.map((p: Json) => p.genre)).toEqual(["アプリ", "その他"]);
		expect(after.summary).toEqual(before.summary);
	});
});
