// The backlog's order set in Laminar (the rank op): the PBIs named take the rank slots they hold,
// in the new order, PBIs not named keep their place, and from then on the board's order op (the
// morning sync) no longer moves it. Each case keeps to 5 calls (the test rate limit).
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
let n = 0;
const rid = () => `rank-request-${Date.now()}-${++n}`;

beforeEach(async () => {
	const f = await seedFixture({ role: "admin" });
	await seedDefaultTaskTypes(env.DB, f.workspace.id);
	await seedDefaultTaskStatuses(env.DB, f.workspace.id);
	await seedDefaultCustomFields(env.DB, f.workspace.id);
	await seedSchoolDefaults(env.DB, f.workspace.id);
	headers = authHeaders(f.token, f.workspace.slug);
});

async function write(ops: unknown[], path = "/api/school/scrum") {
	const res = await SELF.fetch(`http://localhost${path}`, {
		method: "POST",
		headers,
		body: JSON.stringify({ requestId: rid(), ops }),
	});
	return { status: res.status, body: (await res.json()) as Record<string, Json> };
}
let owner = "";
async function order() {
	const res = await SELF.fetch("http://localhost/api/school/scrum", { headers });
	const body = (await res.json()) as Json;
	owner = body.order;
	return body.pbis.map((p: Json) => p.ref);
}

const pbi = (ref: string, sprint?: number) => ({
	op: "pbi",
	ref,
	...(sprint ? { sprint } : {}),
	title: `架空の ${ref}`,
	points: 2,
	status: "着手可能",
});

describe("rank: the backlog's order kept in Laminar", () => {
	it("puts the named PBIs in the slots they hold, leaves the rest where they are", async () => {
		const setup = await write([
			{ op: "sprint", number: 1, start: "2026-12-01", review: "2026-12-10" },
			pbi("s1", 1),
			pbi("b1"),
			pbi("b2"),
			pbi("b3"),
			{ op: "order", sprint: 1, pbis: ["b1", "s1", "b2", "b3"] },
		]);
		expect(setup.body).toMatchObject({ ok: true });
		expect(await order()).toEqual(["b1", "s1", "b2", "b3"]);
		expect(owner).toBe("board");

		const moved = await write([{ op: "rank", pbis: ["b3", "b1", "b2"] }]);
		expect(moved.status).toBe(200);
		expect(moved.body.results[0]).toMatchObject({ op: "rank", changed: ["order"] });
		// s1 (in the sprint, not named) keeps its slot; the backlog takes b3, b1, b2.
		expect(await order()).toEqual(["b3", "s1", "b1", "b2"]);
	});

	it("puts a PBI with no rank yet after the ranked ones it is moved among", async () => {
		await write([
			{ op: "sprint", number: 1 },
			pbi("a"),
			pbi("b"),
			{ op: "order", sprint: 1, pbis: ["a"] },
		]);
		await write([{ op: "rank", pbis: ["b", "a"] }]);
		expect(await order()).toEqual(["b", "a"]);
	});

	it("is not moved back by the board's order op (the morning sync) once set here", async () => {
		await write([
			{ op: "sprint", number: 1, start: "2026-12-01", review: "2026-12-10" },
			pbi("x"),
			pbi("y"),
			pbi("z"),
			{ op: "order", sprint: 1, pbis: ["x", "y", "z"] },
		]);
		await write([{ op: "rank", pbis: ["z", "x", "y"] }]);
		const sync = await write([{ op: "order", sprint: 1, pbis: ["x", "y", "z"] }], "/bot/scrum");
		expect(sync.status).toBe(200);
		expect(sync.body.results[0]).toMatchObject({ op: "order", changed: [] });
		expect(await order()).toEqual(["z", "x", "y"]);
		// The sync reads this and stops sending the board's order.
		expect(owner).toBe("laminar");
	});

	it("refuses a Task, an unknown PBI and the same PBI twice, writing nothing", async () => {
		await write([
			{ op: "sprint", number: 1 },
			pbi("p"),
			pbi("q"),
			{ op: "task", ref: "t", pbi: "p", title: "架空の作業", estimate: 1 },
			{ op: "order", sprint: 1, pbis: ["p", "q"] },
		]);
		for (const pbis of [["t", "p"], ["nope"], ["q", "q"]]) {
			const r = await write([{ op: "rank", pbis }]);
			expect(r.status).toBeGreaterThanOrEqual(400);
		}
		// Nothing was written: the order is still the board's, and its order op moves it.
		const board = await write([{ op: "order", sprint: 1, pbis: ["q", "p"] }]);
		expect(board.body.results[0]).toMatchObject({ op: "order", changed: ["order"] });
	});
});
