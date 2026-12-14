// Laminar: what the daily screen keeps in this browser until the server has it (fork-only).
//
// Every edit and every heard line is saved to the server as it comes (DailyScrum.tsx). This is
// the copy that outlives the page: moving to another tab, closing the tab, reloading or losing
// the connection between an edit and its save. The screen writes it on every change, sends
// what is left when it is left, and on the way back takes the unsaved part up again and
// carries on from the same turn. Pure and storage-injected so the tests can drive it.
import type { Field } from "./model";
import { routeSegments } from "./phrases.js";

export type Fields = Record<Field, string>;
export type NotePhase = "general" | "teacher";

/** The running daily on this screen: its turn, clock and whether it ran the room. */
export interface Run {
	phase: string;
	startedAt: number;
	laps: Record<string, number>;
	host: boolean;
	tab: string;
	session: string | null;
	/** When this was last written (a run untouched this long is over). */
	at: number;
}

export interface Kept {
	drafts: Record<string, Partial<Fields>>;
	notes: Partial<Record<NotePhase, string>>;
	/** Lines heard but not yet put in the fields (waiting on the AI). */
	heard: Record<string, string[]>;
	run: Run | null;
}

/** A run untouched this long is over: the screen opens at the start again, with what was saved. */
export const RUN_STALE_MS = 30 * 60_000;

export const EMPTY_KEPT: Kept = { drafts: {}, notes: {}, heard: {}, run: null };

export const keepKey = (workspaceSlug: string | undefined, date: string) =>
	`laminar:daily:${workspaceSlug ?? ""}:${date}`;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The browser's localStorage, or null where it is blocked (private windows, previews). */
export function localStore(): Store | null {
	try {
		return typeof window === "undefined" ? null : window.localStorage;
	} catch {
		return null;
	}
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	!!v && typeof v === "object" && !Array.isArray(v);

export function readKept(store: Store | null, key: string): Kept {
	try {
		const raw = store?.getItem(key);
		if (!raw) return EMPTY_KEPT;
		const v = JSON.parse(raw) as Partial<Kept>;
		return {
			drafts: isRecord(v.drafts) ? (v.drafts as Kept["drafts"]) : {},
			notes: isRecord(v.notes) ? (v.notes as Kept["notes"]) : {},
			heard: isRecord(v.heard) ? (v.heard as Kept["heard"]) : {},
			run: isRecord(v.run) && typeof v.run.phase === "string" ? (v.run as Run) : null,
		};
	} catch {
		return EMPTY_KEPT;
	}
}

const isEmpty = (k: Kept) =>
	!k.run &&
	!Object.keys(k.drafts).length &&
	!Object.keys(k.notes).length &&
	!Object.values(k.heard).some((l) => l.length);

/** Write the copy (or drop it when nothing is left). Never throws: a full or blocked store is skipped. */
export function writeKept(store: Store | null, key: string, kept: Kept): void {
	try {
		if (isEmpty(kept)) store?.removeItem(key);
		else store?.setItem(key, JSON.stringify(kept));
	} catch {
		/* blocked or full: the server save still runs */
	}
}

/** The run to pick up again, or null when there is none or it is over. */
export function liveRun(run: Run | null, now: number): Run | null {
	if (!run || now - run.at > RUN_STALE_MS) return null;
	return run;
}

/**
 * What is left of a draft once `sent` is saved: the fields that changed while the save was on
 * its way stay (dropping the whole draft lost words heard during the request).
 */
export function afterSave<T extends string>(
	draft: Partial<Record<T, string>> | undefined,
	sent: Partial<Record<T, string>>
): Partial<Record<T, string>> | undefined {
	if (!draft) return undefined;
	const rest: Partial<Record<T, string>> = {};
	for (const [k, v] of Object.entries(draft) as [T, string | undefined][])
		if (v !== undefined && v !== sent[k]) rest[k] = v;
	return Object.keys(rest).length ? rest : undefined;
}

/**
 * Put a heard line into a member's fields as said: "昨日は…" / "今日は…" / "困っているのは…" pick the
 * field, and text without a lead-in goes on in the field last used (or 昨日 at the start of a turn,
 * so nothing heard is dropped).
 */
export function addRaw(
	draft: Partial<Fields>,
	saved: Partial<Fields> | undefined,
	text: string,
	routed: Field | null
): { draft: Partial<Fields>; routed: Field | null } {
	const parts = routeSegments(text, routed) as { field: Field | null; text: string }[];
	const next = { ...draft };
	let field = routed;
	for (const part of parts) {
		field = part.field ?? field ?? "yesterday";
		const cur = next[field] ?? saved?.[field] ?? "";
		next[field] = cur ? `${cur}\n${part.text}` : part.text;
	}
	return { draft: next, routed: field };
}

/** A line added to a note. */
export const addLine = (cur: string, text: string) => (cur ? `${cur}\n${text}` : text);
