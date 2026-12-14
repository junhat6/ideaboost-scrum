// The product backlog (fork-only): the PBIs not in the current sprint that are still open, in the
// record's order (GET /api/school/scrum lists PBIs by rank). The current sprint is picked the way
// GET /api/school/scrum/flow picks it: the first one running today, else the last one.

export interface BacklogPbi {
	id: number;
	ref: string | null;
	kind: "pbi" | "task";
	sprint: number | null;
	title: string;
	status: string;
	state: "open" | "closed";
	points?: number | null;
	size?: string | null;
	genre?: string | null;
}
export interface BacklogSnapshot {
	sprints: { number: number; start: string | null; review: string | null }[];
	pbis: BacklogPbi[];
}

export function currentSprint(snap: BacklogSnapshot, today: string): number | null {
	const s =
		snap.sprints.find((x) => x.start && x.start <= today && (!x.review || x.review >= today)) ??
		snap.sprints.at(-1);
	return s?.number ?? null;
}

export function backlogOf(snap: BacklogSnapshot, today: string): BacklogPbi[] {
	const now = currentSprint(snap, today);
	return snap.pbis.filter(
		(p) =>
			p.kind === "pbi" &&
			p.state === "open" &&
			p.status !== "見送り" &&
			(p.sprint === null || p.sprint !== now)
	);
}

/** How the rank op names a PBI: its ref, else its number. */
export const rankKey = (p: Pick<BacklogPbi, "ref" | "id">): string | number => p.ref ?? p.id;

/** `list` with the item at `from` moved to `to` (indexes in the list before the move). */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
	const out = list.slice();
	if (from < 0 || from >= out.length) return out;
	const [x] = out.splice(from, 1);
	out.splice(Math.max(0, Math.min(to, out.length)), 0, x);
	return out;
}
