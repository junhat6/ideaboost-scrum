// Carry-over: unfinished work goes to the next sprint by itself. Once a sprint's review day is
// over and a later sprint has started, every PBI and Task still open in it (not 完了, not
// 見送り) moves to the current sprint (the latest one that has started). Finished and dropped
// work stays where it was done. When no later sprint exists yet, nothing moves: the ended
// sprint stays the current one until the next is written, and no empty sprint is made.
//
// Each move is kept in school_carryovers with the item as it was at the move (its status,
// estimate, points ...), so the ended sprint's review keeps its numbers (its remaining Tasks
// and in-progress PBIs, read with ?sprint=N) and its velocity (only PBIs closed as done
// count) does not change afterwards. The move itself is a plain sprint change, so the burndown
// triggers (events.ts) log it like any other.
//
// The board (ideaboost-whiteboard) applies the same rule to what it sends in the morning sync
// (scrum-sync-laminar), so the sync and this agree instead of moving items back and forth.
// Runs from the hourly cron (deploy/laminar/entry.ts) and from the `carry` op of /bot/scrum.

import { jstDate } from "../daily/calendar";
import type { ScrumItem } from "./service";
import { ensureSchoolTables, fieldIds, load, project, snapshotOf } from "./service";

export interface CarryResult {
	/** The sprint the items went to, or null when nothing could move. */
	to: number | null;
	/** How many PBIs and Tasks moved, by the sprint they left. */
	from: { sprint: number; pbis: number; tasks: number }[];
}

/** A carried item as it was when it moved (the review of the sprint it left reads it). */
export interface CarriedItem {
	issueId: string;
	from: number;
	to: number;
	at: number;
	item: ScrumItem;
}

export async function carryOver(
	db: D1Database,
	workspaceId: string,
	nowMs: number = Date.now()
): Promise<CarryResult> {
	await ensureSchoolTables(db);
	const ctx = { db, workspaceId } as Parameters<typeof project>[0];
	const projectId = await project(ctx, false);
	if (!projectId) return { to: null, from: [] };
	const data = await load(ctx, projectId, await fieldIds(ctx, projectId, false));
	const today = jstDate(nowMs);
	const started = data.sprints.filter((s) => s.start && s.start <= today);
	const current = started.at(-1);
	if (!current) return { to: null, from: [] };
	const ended = new Map(
		data.sprints
			.filter((s) => s.number < current.number && s.review && s.review < today)
			.map((s) => [s.sprint_id, s.number])
	);
	if (!ended.size) return { to: current.number, from: [] };

	const snap = snapshotOf(data, {});
	const view = new Map<number, ScrumItem>([...snap.pbis, ...snap.tasks].map((i) => [i.id, i]));
	const open = (r: (typeof data.rows)[number]) =>
		r.status_category !== "done" && r.status_category !== "cancelled";
	const moving = data.rows.filter(
		(r) => r.type_key !== "epic" && r.sprint_id !== null && ended.has(r.sprint_id) && open(r)
	);
	const nowSec = Math.floor(nowMs / 1000);
	const counts = new Map<number, { sprint: number; pbis: number; tasks: number }>();
	const movedPbis = new Set<string>();
	for (const r of moving) {
		const from = ended.get(r.sprint_id as string) as number;
		const item = view.get(r.number);
		// Guarded by the old sprint: a write that moved it meanwhile wins.
		const res = await db
			.prepare(
				"UPDATE issues SET sprint_id = ?, updated_at = MAX(updated_at, ?) WHERE id = ? AND workspace_id = ? AND sprint_id = ?"
			)
			.bind(current.sprint_id, nowSec, r.id, workspaceId, r.sprint_id)
			.run();
		if (!res.meta.changes) continue;
		await db
			.prepare(
				`INSERT INTO school_carryovers (workspace_id, issue_id, from_sprint, to_sprint, at, item) VALUES (?, ?, ?, ?, ?, ?)
				 ON CONFLICT(workspace_id, issue_id, from_sprint) DO NOTHING`
			)
			.bind(workspaceId, r.id, from, current.number, nowMs, JSON.stringify(item ?? null))
			.run();
		const c = counts.get(from) ?? { sprint: from, pbis: 0, tasks: 0 };
		if (r.type_key === "task") c.tasks++;
		else {
			c.pbis++;
			movedPbis.add(r.id);
		}
		counts.set(from, c);
	}
	// A finished Task left behind under a PBI that moved keeps the sprint it was done in as its
	// own (the board's rule: a Task follows its PBI unless it has a sprint of its own).
	const stay = data.rows.filter(
		(r) =>
			r.type_key === "task" &&
			r.parent_id !== null &&
			movedPbis.has(r.parent_id) &&
			r.sprint_id !== null &&
			ended.has(r.sprint_id) &&
			!open(r)
	);
	for (const r of stay)
		await db
			.prepare(
				`INSERT INTO school_items (issue_id, workspace_id, kind, own_sprint) VALUES (?, ?, 'task', 1)
				 ON CONFLICT(issue_id) DO UPDATE SET own_sprint = 1`
			)
			.bind(r.id, workspaceId)
			.run();
	return {
		to: current.number,
		from: [...counts.values()].sort((a, b) => a.sprint - b.sprint),
	};
}

/** Every SCRUM workspace's carry-over (the hourly cron). */
export async function carryOverAll(db: D1Database, nowMs: number = Date.now()) {
	const spaces = (
		await db.prepare("SELECT DISTINCT workspace_id AS id FROM projects WHERE key = 'SCRUM'").all<{
			id: string;
		}>()
	).results;
	const out: (CarryResult & { workspaceId: string })[] = [];
	for (const { id } of spaces) out.push({ workspaceId: id, ...(await carryOver(db, id, nowMs)) });
	return out;
}
