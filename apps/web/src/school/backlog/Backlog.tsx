// The product backlog (fork-only, /backlog): the PBIs not in the current sprint, top = most
// important, with their SP, on one screen for the refinement's picture. Drag a row up or down to
// change the order (pointer events: a mouse, pen or finger), or focus it and press Alt+↑ / Alt+↓ (↑ / ↓ move between rows). The order is
// saved in Laminar with the rank op (POST /api/school/scrum), which the morning sync no longer
// moves back (docs/SCHOOL-SCRUM.md). Data: GET /api/school/scrum.
import { useEffect, useRef, useState } from "preact/hooks";
import { useRememberedState } from "../../lib/remembered-state";
import { apiFetch } from "../../utils/api-client";
import { jstToday } from "../scrum/SchoolOverview";
import { type BacklogPbi, type BacklogSnapshot, backlogOf, moved, rankKey } from "./model";

const fmt = (n: number) => String(Math.round(n * 10) / 10);
const requestId = () => `backlog-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function Row({
	p,
	index,
	dragging,
	over,
	onPointerDown,
	onKey,
	rowRef,
}: {
	p: BacklogPbi;
	index: number;
	dragging: boolean;
	over: "above" | "below" | null;
	onPointerDown: (e: PointerEvent) => void;
	onKey: (e: KeyboardEvent) => void;
	rowRef: (el: HTMLDivElement | null) => void;
}) {
	return (
		<div
			ref={rowRef}
			role="option"
			aria-selected={false}
			tabIndex={0}
			aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
			aria-label={`${index + 1}. ${p.title}${typeof p.points === "number" ? ` ${fmt(p.points)} SP` : ""}`}
			data-pbi={p.ref ?? p.id}
			onPointerDown={onPointerDown}
			onKeyDown={onKey}
			class={`relative grid touch-none select-none grid-cols-[2.5rem_minmax(0,1fr)_auto_4.5rem] items-center gap-4 px-4 py-3 rounded-lg bg-surface cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-accent ${
				dragging ? "opacity-40" : ""
			}`}
		>
			{over && (
				<span
					aria-hidden="true"
					class={`absolute left-0 right-0 h-0.5 bg-accent ${over === "above" ? "-top-1" : "-bottom-1"}`}
				/>
			)}
			<span class="text-lg font-semibold tabular-nums text-text-muted text-right">{index + 1}</span>
			<span class="min-w-0">
				<span class="block text-base text-text-base truncate">{p.title}</span>
				<span class="mt-0.5 flex gap-2 text-xs text-text-muted">
					<span>{p.ref ?? `#${p.id}`}</span>
					{p.genre && <span>{p.genre}</span>}
					<span>{p.status}</span>
					{p.sprint !== null && <span>Sprint {p.sprint}</span>}
				</span>
			</span>
			<span class="text-sm text-text-muted">{p.size ?? ""}</span>
			<span class="text-lg font-semibold tabular-nums text-right text-text-base">
				{typeof p.points === "number" ? `${fmt(p.points)} SP` : "—"}
			</span>
		</div>
	);
}

export function BacklogView({
	items,
	save,
}: {
	items: BacklogPbi[];
	/** Saves the new order; rejects when it could not be saved. */
	save: (order: BacklogPbi[]) => Promise<void>;
}) {
	const [order, setOrder] = useState(items);
	// Dragging with the pointer (mouse, pen or touch): the row picked up and where it would land.
	const [drag, setDrag] = useState<number | null>(null);
	const [over, setOver] = useState<{ index: number; where: "above" | "below" } | null>(null);
	const press = useRef<{ index: number; y: number; moved: boolean } | null>(null);
	const [said, setSaid] = useState("");
	const rows = useRef<(HTMLDivElement | null)[]>([]);
	const focusNext = useRef<number | null>(null);
	useEffect(() => setOrder(items), [items]);
	useEffect(() => {
		if (focusNext.current !== null) rows.current[focusNext.current]?.focus();
		focusNext.current = null;
	});

	const move = (from: number, to: number) => {
		if (from === to) return;
		const before = order;
		const next = moved(order, from, to);
		setOrder(next);
		setSaid(`「${before[from].title}」を ${Math.min(to, next.length - 1) + 1} 番目に`);
		save(next).catch(() => {
			setOrder(before);
			setSaid("並びを保存できませんでした");
		});
	};
	/** The row under the pointer and which half of it. */
	const landing = (y: number) => {
		for (let i = 0; i < order.length; i++) {
			const box = rows.current[i]?.getBoundingClientRect();
			if (!box || y > box.bottom + 4) continue;
			return { index: i, where: y < box.top + box.height / 2 ? "above" : "below" } as const;
		}
		return { index: order.length - 1, where: "below" } as const;
	};
	const onPointerDown = (i: number) => (e: PointerEvent) => {
		if (e.button !== 0) return;
		press.current = { index: i, y: e.clientY, moved: false };
		const el = e.currentTarget as HTMLElement;
		el.setPointerCapture?.(e.pointerId);
		const onMove = (m: PointerEvent) => {
			const p = press.current;
			if (!p) return;
			if (!p.moved && Math.abs(m.clientY - p.y) < 4) return;
			p.moved = true;
			setDrag(p.index);
			setOver(landing(m.clientY));
		};
		const onUp = (u: PointerEvent) => {
			el.removeEventListener("pointermove", onMove);
			el.removeEventListener("pointerup", onUp);
			el.removeEventListener("pointercancel", onUp);
			const p = press.current;
			press.current = null;
			setDrag(null);
			setOver(null);
			if (!p?.moved || u.type === "pointercancel") return;
			const l = landing(u.clientY);
			const at = l.where === "above" ? l.index : l.index + 1;
			move(p.index, at > p.index ? at - 1 : at);
		};
		el.addEventListener("pointermove", onMove);
		el.addEventListener("pointerup", onUp);
		el.addEventListener("pointercancel", onUp);
	};
	const total = order.reduce((a, p) => a + (typeof p.points === "number" ? p.points : 0), 0);
	const unpointed = order.filter((p) => typeof p.points !== "number").length;
	return (
		<div class="max-w-[1100px] mx-auto px-6 py-6">
			<header class="flex items-baseline gap-4 flex-wrap mb-5">
				<h1 class="m-0 text-3xl font-bold text-text-base">Backlog</h1>
				<span class="text-lg text-text-muted tabular-nums" data-totals>
					{order.length}件 ・ {fmt(total)} SP
					{unpointed > 0 && ` ・ SP なし ${unpointed}件`}
				</span>
				<span role="status" class="ml-auto text-sm text-text-muted">
					{said}
				</span>
			</header>
			{order.length === 0 ? (
				<p class="text-text-muted">なし</p>
			) : (
				<div class="flex flex-col gap-2" role="listbox" aria-label="Backlog">
					{order.map((p, i) => (
						<Row
							key={p.id}
							p={p}
							index={i}
							dragging={drag === i}
							over={over?.index === i && drag !== null && drag !== i ? over.where : null}
							rowRef={(el) => {
								rows.current[i] = el;
							}}
							onPointerDown={onPointerDown(i)}
							onKey={(e) => {
								const up = e.key === "ArrowUp";
								const down = e.key === "ArrowDown";
								if (!up && !down) return;
								e.preventDefault();
								const to = up ? i - 1 : i + 1;
								if (to < 0 || to >= order.length) return;
								focusNext.current = to;
								if (e.altKey) move(i, to);
								else rows.current[to]?.focus();
							}}
						/>
					))}
				</div>
			)}
		</div>
	);
}

export default function Backlog({ workspaceSlug }: { workspaceSlug?: string }) {
	// Shown at once when coming back; the fetch below replaces it.
	const [items, setItems] = useRememberedState<BacklogPbi[] | null>(
		`school-backlog:${workspaceSlug ?? ""}`,
		null
	);
	const [error, setError] = useState<string | null>(null);
	const load = () =>
		apiFetch<BacklogSnapshot>("/api/school/scrum", { workspaceSlug })
			.then((snap) => setItems(backlogOf(snap, jstToday())))
			.catch((e) => setError(e instanceof Error ? e.message : String(e)));
	useEffect(() => {
		load();
	}, [workspaceSlug]);
	const save = async (order: BacklogPbi[]) => {
		await apiFetch("/api/school/scrum", {
			workspaceSlug,
			method: "POST",
			body: { requestId: requestId(), ops: [{ op: "rank", pbis: order.map(rankKey) }] },
		});
	};
	if (error && !items) return <p class="p-8 text-text-muted">{error}</p>;
	if (!items) return <div class="p-8" aria-busy="true" />;
	return <BacklogView items={items} save={save} />;
}
