// Carry-over (carry.ts): once a sprint's review day is over and a later sprint has started,
// its unfinished PBIs and Tasks move to the current sprint by themselves; done and dropped work
// stays, nothing moves while there is no later sprint, and the ended sprint's review numbers
// and velocity stay as they were. Fictional work only.
import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { seedDefaultCustomFields } from "../../services/custom-fields";
import { seedDefaultTaskStatuses } from "../../services/task-statuses";
import { seedDefaultTaskTypes } from "../../services/task-types";
import { authHeaders, seedFixture } from "../../test/helpers";
import { seedSchoolDefaults } from "../seed";
import { carryOver } from "./carry";

// biome-ignore lint/suspicious/noExplicitAny: response bodies are checked field by field
type Json = any;
let headers: Record<string, string>;
let wsId: string;
let n = 0;
const rid = () => `carry-${Date.now()}-${++n}`;
const at = (day: string) => Date.parse(`${day}T09:00:00+09:00`);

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
const write = (ops: unknown[]) => call("POST", "/bot/scrum", { requestId: rid(), ops });
const sprintOf = (snap: Json, ref: string) =>
	[...snap.pbis, ...snap.tasks].find((i: Json) => i.ref === ref)?.sprint;

const S5 = { op: "sprint", number: 5, start: "2026-12-01", review: "2026-12-08" };
const S6 = { op: "sprint", number: 6, start: "2026-12-08", review: "2026-12-15" };
const WORK = [
	{ op: "pbi", ref: "open", sprint: 5, title: "架空の途中", points: 3, status: "作業中" },
	{ op: "task", ref: "t-done", pbi: "open", title: "済んだ", estimate: 2, status: "完了" },
	{ op: "task", ref: "t-open", pbi: "open", title: "残った", estimate: 4, status: "作業中" },
	{ op: "pbi", ref: "done", sprint: 5, title: "架空の完了", points: 2, status: "完了" },
	{ op: "pbi", ref: "drop", sprint: 5, title: "架空の見送り", points: 1, status: "見送り" },
	{ op: "task", ref: "t-drop", pbi: "drop", title: "見送った", estimate: 1, status: "見送り" },
];

describe("carry-over", () => {
	it("moves unfinished PBIs and Tasks to the next sprint after the review day, and nothing else", async () => {
		expect((await write([S5, S6, ...WORK])).status).toBe(200);
		// On the review day nothing moves yet: the review still shows the sprint as it is.
		expect((await carryOver(env.DB, wsId, at("2026-12-08"))).from).toEqual([]);

		const r = await carryOver(env.DB, wsId, at("2026-12-09"));
		expect(r).toEqual({ to: 6, from: [{ sprint: 5, pbis: 1, tasks: 1 }] });
		const snap = (await call("GET", "/bot/scrum")).body;
		expect(sprintOf(snap, "open")).toBe(6);
		expect(sprintOf(snap, "t-open")).toBe(6);
		expect(sprintOf(snap, "t-done")).toBe(5);
		expect(sprintOf(snap, "done")).toBe(5);
		expect(sprintOf(snap, "drop")).toBe(5);
		expect(sprintOf(snap, "t-drop")).toBe(5);

		// Again: nothing more, no second record of the move.
		expect((await carryOver(env.DB, wsId, at("2026-12-10"))).from).toEqual([]);
		const rows = await env.DB.prepare(
			"SELECT COUNT(*) AS n FROM school_carryovers WHERE workspace_id = ?"
		)
			.bind(wsId)
			.first<{ n: number }>();
		expect(rows?.n).toBe(2);
	});

	it("keeps the ended sprint's review numbers as they were", async () => {
		await write([S5, S6, ...WORK]);
		const before = (await call("GET", "/bot/scrum?sprint=5")).body;
		await carryOver(env.DB, wsId, at("2026-12-09"));
		// Finishing the carried work in the next sprint does not change the ended one either.
		await write([{ op: "close", ref: "t-open" }]);

		const after = (await call("GET", "/bot/scrum?sprint=5")).body;
		expect(after.summary).toEqual(before.summary);
		const view = (s: Json) =>
			[...s.pbis, ...s.tasks]
				.map((i: Json) => [i.ref, i.sprint, i.status, i.state])
				.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
		expect(view(after)).toEqual(view(before));
	});

	it("keeps the ended sprint's velocity, and the next sprint has the carried work", async () => {
		await write([S5, S6, ...WORK]);
		const flowBefore = (await call("GET", "/api/school/scrum/flow?sprint=5")).body;
		await carryOver(env.DB, wsId, at("2026-12-09"));
		const flowAfter = (await call("GET", "/api/school/scrum/flow?sprint=5")).body;
		expect(flowAfter.velocity).toEqual(flowBefore.velocity);
		const six = (await call("GET", "/bot/scrum?sprint=6")).body;
		expect(six.pbis.map((p: Json) => p.ref)).toEqual(["open"]);
		expect(six.tasks.map((t: Json) => t.ref)).toEqual(["t-open"]);
	});

	it("moves nothing while there is no later sprint (no empty sprint is made)", async () => {
		await write([S5, ...WORK]);
		expect(await carryOver(env.DB, wsId, at("2026-12-20"))).toEqual({ to: 5, from: [] });
		const sprints = (await call("GET", "/bot/scrum")).body.sprints;
		expect(sprints.map((s: Json) => s.number)).toEqual([5]);
		expect(sprintOf((await call("GET", "/bot/scrum")).body, "open")).toBe(5);
	});

	it("runs from the carry op of /bot/scrum (REST and MCP)", async () => {
		// Dates in the past so today is after sprint 5's review and sprint 6 has started.
		await write([
			{ ...S5, start: "2026-01-05", review: "2026-01-12" },
			{ ...S6, start: "2026-01-12", review: "2026-01-19" },
			...WORK,
		]);
		const w = await write([{ op: "carry" }]);
		expect(w.status).toBe(200);
		expect(w.body.results).toEqual([{ op: "carry", created: false, changed: ["sprint"] }]);
		expect(sprintOf((await call("GET", "/bot/scrum")).body, "open")).toBe(6);
	});
});
