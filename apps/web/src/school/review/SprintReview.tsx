// The sprint review's first screen (fork-only), opened from the school panel on the Sprints page
// or straight at /review (the sprint running today). What the review's slides show first, on one
// screen with nothing to press: the progress ring (完了 SP ÷ 予定 SP), the burndown of what is left
// (days not reached stay gaps), the velocity next to past sprints, and the sprint's PBIs as
// 完了・進行中・未着手 with the Tasks being worked on (今) and ready next (次). Below: a filter by
// genre and person, each PBI's demo goal (from its body), the Tasks left with their reasons and one
// copy for the slides. The numbers are the board's: GET /api/school/scrum/flow (burndown, velocity)
// and GET /api/school/scrum?sprint=N&body=1 (reviewTotals in ./model.ts); reasons from GET
// /api/school/review/notes; names and icons from the daily's members when they load.
import { useEffect, useMemo, useState } from "preact/hooks";
import { apiFetch } from "../../utils/api-client";
import { Burndown, firstSchoolDay } from "../scrum/Burndown";
import { type SchoolFlow, Velocity } from "../scrum/SchoolSprintPanel";
import { Trail } from "../scrum/trail";
import { copyReview } from "./copy";
import { demoGoals, plainChecks } from "./goals";
import {
	applyFilter,
	type Filter,
	filterChoices,
	pbiKey,
	type ReviewItem,
	type ReviewRow,
	type ReviewSnapshot,
	remainingTasks,
	reviewRows,
	reviewTotals,
	STAGE_LABEL,
	type Stage,
} from "./model";
import { Ring } from "./Ring";

interface Person {
	name: string;
	avatar: string | null;
}
interface Props {
	workspaceSlug?: string;
}
export interface Notes {
	notes: Record<string, { text: string; revision: string }>;
	canWrite: boolean;
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);
const md = (d: string | null) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");
const BOARD: Stage[] = ["done", "doing", "todo"];
const STAGE_COLOR: Record<Stage, string> = {
	done: "var(--color-status-done)",
	doing: "color-mix(in oklab, var(--color-status-done) 45%, var(--color-velocity-bar-bg))",
	todo: "var(--color-velocity-bar-bg)",
	dropped: "var(--color-status-cancelled)",
};

function readSprint(): number | undefined {
	if (typeof window === "undefined") return undefined;
	const n = Number(new URLSearchParams(window.location.search).get("sprint"));
	return Number.isInteger(n) && n > 0 ? n : undefined;
}

function Chip({
	on,
	onClick,
	children,
}: {
	on: boolean;
	onClick: () => void;
	children: preact.ComponentChildren;
}) {
	return (
		<button
			type="button"
			aria-pressed={on}
			onClick={onClick}
			class={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-sm border-0 cursor-pointer ${
				on ? "bg-accent text-on-accent" : "bg-surface text-text-base hover:bg-border"
			}`}
		>
			{children}
		</button>
	);
}

function Face({ person, login }: { person: Person | undefined; login: string }) {
	const name = person?.name ?? login;
	return person?.avatar ? (
		<img src={person.avatar} alt="" class="w-6 h-6 rounded-full" />
	) : (
		<span
			class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-border text-xs"
			aria-hidden="true"
		>
			{[...name][0]}
		</span>
	);
}

/** One Task line under a PBI card: 今 (being worked on) or 次 (ready next). */
function TaskLine({ task, now }: { task: ReviewItem; now: boolean }) {
	return (
		<li class="flex items-start gap-2 text-sm" data-task={now ? "now" : "next"}>
			<span
				class={`shrink-0 mt-px px-1.5 rounded text-xs font-semibold leading-5 ${
					now ? "bg-accent text-on-accent" : "border border-text-muted text-text-muted"
				}`}
			>
				{now ? "今" : "次"}
			</span>
			<span class="min-w-0 text-text-base">{task.title}</span>
		</li>
	);
}

function Card({
	row,
	people,
	trail,
}: {
	row: ReviewRow;
	people: Map<string, Person>;
	trail: Map<number, SchoolFlow["pbis"][number]>;
}) {
	const r = row;
	const tasks =
		r.stage === "done"
			? []
			: [...r.now.map((t) => [t, true] as const), ...r.next.map((t) => [t, false] as const)];
	return (
		<li
			data-pbi={r.item.ref ?? r.item.id}
			class="p-3 rounded-lg bg-bg border-l-4"
			style={{ borderLeftColor: STAGE_COLOR[r.stage] }}
		>
			<div class="flex items-start gap-3">
				<span class="min-w-0 flex-1 text-base text-text-base leading-snug">{r.item.title}</span>
				<span class="shrink-0 text-base font-semibold tabular-nums text-text-base">
					{typeof r.item.points === "number" ? `${fmt(r.item.points)} SP` : "—"}
				</span>
			</div>
			<div class="mt-2 flex items-center gap-2 text-xs text-text-muted">
				<span>{r.item.ref ?? `#${r.item.id}`}</span>
				{r.item.genre && <span>{r.item.genre}</span>}
				{r.stage === "doing" && <span>{r.item.status}</span>}
				{r.tasks > 0 && r.stage !== "done" && (
					<span>
						タスク {r.tasksDone}/{r.tasks}
					</span>
				)}
				<span class="ml-auto flex items-center gap-1">
					{r.item.assignees.map((a) => (
						<span key={a} title={people.get(a.toLowerCase())?.name ?? a}>
							<Face person={people.get(a.toLowerCase())} login={a} />
						</span>
					))}
				</span>
				<Trail prs={trail.get(r.item.id)?.prs} tasks={r.tasks} />
			</div>
			{tasks.length > 0 && (
				<ul class="mt-2 mb-0 p-0 list-none flex flex-col gap-1">
					{tasks.map(([t, now]) => (
						<TaskLine key={t.id} task={t} now={now} />
					))}
				</ul>
			)}
		</li>
	);
}

export function SprintReviewView({
	flow,
	snap,
	people,
	notes = null,
}: {
	flow: SchoolFlow;
	snap: ReviewSnapshot;
	people: Map<string, Person>;
	notes?: Notes | null;
}) {
	const [copied, setCopied] = useState("");
	const [filter, setFilter] = useState<Filter>({ genre: null, person: null });
	const all = useMemo(() => reviewRows(snap, flow.sprint.number), [snap, flow.sprint.number]);
	const rows = applyFilter(all, filter);
	const totals = reviewTotals(rows);
	const choices = filterChoices(all);
	const sprint = snap.sprints.find((s) => s.number === flow.sprint.number);
	const filtered = filter.genre !== null || filter.person !== null;
	const goals = new Map(all.map((r) => [pbiKey(r.item), demoGoals(r.item.body)]));
	const left = remainingTasks(snap, rows);
	const nameOf = (login: string) => people.get(login.toLowerCase())?.name ?? login;
	const copy = async () => {
		const allTotals = reviewTotals(all);
		const ok = await copyReview({
			title: flow.sprint.title,
			period: `${md(firstSchoolDay(flow))}〜${md(flow.sprint.review)}`,
			goal: sprint?.goal ?? "",
			done: allTotals.done,
			planned: allTotals.planned,
			average: flow.velocity.average,
			rows: all,
			nameOf,
			goals,
			left: remainingTasks(snap, all),
			notes: Object.fromEntries(Object.entries(notes?.notes ?? {}).map(([k, v]) => [k, v.text])),
		});
		setCopied(ok ? "コピーしました" : "コピーできませんでした");
	};
	const withGoals = rows.filter((r) => r.group !== "dropped" && goals.get(pbiKey(r.item))?.length);
	const trail = useMemo(() => new Map(flow.pbis.map((p) => [p.id, p])), [flow.pbis]);
	const dropped = rows.filter((r) => r.stage === "dropped");
	const rest = flow.now.remaining + flow.now.deferred;
	const legend: [Stage, number][] = [
		["done", totals.done],
		["doing", totals.doing],
		["todo", totals.todo],
	];
	return (
		<div class="max-w-[1440px] mx-auto px-6 py-6">
			<header class="flex items-baseline gap-4 flex-wrap">
				<h1 class="m-0 text-3xl font-bold text-text-base">{flow.sprint.title}</h1>
				<span class="text-lg text-text-muted">
					{md(firstSchoolDay(flow))}〜{md(flow.sprint.review)}
				</span>
				<span class="ml-auto flex items-center gap-3">
					<span role="status" class="text-sm text-text-muted">
						{copied}
					</span>
					<button type="button" class="btn btn-sm btn-outline" onClick={copy}>
						スライド用にコピー
					</button>
				</span>
			</header>
			{sprint?.goal && (
				<p class="mt-2 mb-0 text-lg text-text-base whitespace-pre-line">{sprint.goal}</p>
			)}

			<div class="mt-6 grid gap-6 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,1.6fr)_minmax(0,1.2fr)]">
				<section
					class="p-5 bg-surface rounded-xl flex flex-col items-center"
					aria-label="Progress"
					data-totals
				>
					<h2 class="self-start m-0 mb-3 text-lg font-semibold text-text-base">Progress</h2>
					<Ring done={totals.done} doing={totals.doing} planned={totals.planned} />
					<ul class="mt-4 mb-0 p-0 list-none flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-text-base">
						{legend.map(([st, sp]) => (
							<li key={st} class="inline-flex items-center gap-1.5" data-sp={st}>
								<span
									class="inline-block w-3 h-3 rounded-sm"
									style={{ background: STAGE_COLOR[st] }}
								/>
								{STAGE_LABEL[st]} {fmt(sp)} SP
							</li>
						))}
					</ul>
					{totals.unpointed > 0 && (
						<p class="mt-2 mb-0 text-sm text-text-muted">SP なし {totals.unpointed}件</p>
					)}
				</section>
				<section class="p-5 bg-surface rounded-xl min-w-0" aria-label="Burndown">
					<h2 class="m-0 mb-3 text-lg font-semibold text-text-base">
						Burndown{filtered ? "（Sprint 全体）" : ""}
						<span class="ml-3 text-base font-normal text-text-muted" data-rest>
							残り {fmt(rest)}h
						</span>
					</h2>
					<Burndown days={flow.days} remaining width={460} height={280} font={14} />
				</section>
				<section class="p-5 bg-surface rounded-xl min-w-0" aria-label="Velocity">
					<h2 class="m-0 mb-3 text-lg font-semibold text-text-base">
						Velocity{filtered ? "（Sprint 全体）" : ""}
					</h2>
					<Velocity v={flow.velocity} current={flow.sprint.number} large />
				</section>
			</div>

			{(choices.genres.length > 1 || choices.people.length > 1) && (
				<fieldset
					class="mt-6 m-0 p-0 border-0 flex flex-wrap items-center gap-2"
					aria-label="絞り込み"
				>
					{choices.genres.map((g) => (
						<Chip
							key={g}
							on={filter.genre === g}
							onClick={() => setFilter((f) => ({ ...f, genre: f.genre === g ? null : g }))}
						>
							{g}
						</Chip>
					))}
					{choices.genres.length > 0 && choices.people.length > 0 && <span class="w-3" />}
					{choices.people.map((p) => (
						<Chip
							key={p}
							on={filter.person === p}
							onClick={() => setFilter((f) => ({ ...f, person: f.person === p ? null : p }))}
						>
							<Face person={people.get(p.toLowerCase())} login={p} />
							{people.get(p.toLowerCase())?.name ?? p}
						</Chip>
					))}
				</fieldset>
			)}

			<div class="mt-6 grid gap-6 lg:grid-cols-3" data-board>
				{BOARD.map((st) => {
					const in_ = rows.filter((r) => r.stage === st);
					const sp = in_.reduce((a, r) => a + (r.item.points ?? 0), 0);
					return (
						<section key={st} class="min-w-0 p-4 bg-surface rounded-xl" data-group={st}>
							<h2 class="m-0 mb-3 flex items-center gap-2 text-lg font-semibold text-text-base">
								<span
									class="inline-block w-3 h-3 rounded-sm"
									style={{ background: STAGE_COLOR[st] }}
								/>
								{STAGE_LABEL[st]}
								<span class="ml-auto text-base font-normal text-text-muted tabular-nums">
									<span data-count={st}>{in_.length}</span>件 ・ {fmt(sp)} SP
								</span>
							</h2>
							{in_.length > 0 ? (
								<ul class="m-0 p-0 list-none flex flex-col gap-2">
									{in_.map((r) => (
										<Card key={r.item.id} row={r} people={people} trail={trail} />
									))}
								</ul>
							) : (
								<p class="m-0 text-sm text-text-muted">なし</p>
							)}
						</section>
					);
				})}
			</div>
			{dropped.length > 0 && (
				<section class="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1" data-group="dropped">
					<h2 class="m-0 text-sm font-semibold text-text-muted">
						{STAGE_LABEL.dropped} <span data-count="dropped">{dropped.length}</span>件
					</h2>
					{dropped.map((r) => (
						<span
							key={r.item.id}
							data-pbi={r.item.ref ?? r.item.id}
							class="text-sm text-text-muted line-through"
						>
							{r.item.title}
							{typeof r.item.points === "number" && ` ${fmt(r.item.points)} SP`}
						</span>
					))}
				</section>
			)}
			{rows.length === 0 && <p class="mt-8 text-text-muted">この Sprint の PBI はありません。</p>}

			{withGoals.length > 0 && (
				<section class="mt-10" aria-label="デモゴール">
					<h2 class="m-0 mb-3 text-lg font-semibold text-text-base">デモゴール</h2>
					<div class="grid gap-6 lg:grid-cols-2">
						{withGoals.map((r) => (
							<div key={r.item.id} class="min-w-0" data-goal={pbiKey(r.item)}>
								<h3 class="m-0 mb-1 text-base font-semibold text-text-base">{r.item.title}</h3>
								{(goals.get(pbiKey(r.item)) ?? []).map((g) => (
									<div key={g.heading} class="mt-1">
										{g.heading && <div class="text-xs text-text-muted">{g.heading}</div>}
										<p class="m-0 whitespace-pre-line text-sm text-text-base">
											{plainChecks(g.text)}
										</p>
									</div>
								))}
							</div>
						))}
					</div>
				</section>
			)}

			{left.size > 0 && (
				<section class="mt-10" aria-label="残ったタスク">
					<h2 class="m-0 mb-3 text-lg font-semibold text-text-base">残ったタスク</h2>
					<ul class="m-0 p-0 list-none">
						{[...left.values()].flat().map((t) => {
							const reason = notes?.notes[`reason:${t.ref ?? t.id}`]?.text;
							return (
								<li key={t.id} class="py-1 text-sm text-text-base">
									{t.title}
									<span class="ml-2 text-text-muted">{t.status}</span>
									{reason && <span class="ml-2 text-text-muted">— {reason}</span>}
								</li>
							);
						})}
					</ul>
				</section>
			)}
		</div>
	);
}

export default function SprintReview({ workspaceSlug }: Props) {
	const [data, setData] = useState<{ flow: SchoolFlow; snap: ReviewSnapshot } | null>(null);
	const [notes, setNotes] = useState<Notes | null>(null);
	const [people, setPeople] = useState(new Map<string, Person>());
	const [error, setError] = useState<string | null>(null);
	useEffect(() => {
		const n = readSprint();
		(async () => {
			const flow = await apiFetch<SchoolFlow>(`/api/school/scrum/flow${n ? `?sprint=${n}` : ""}`, {
				workspaceSlug,
			});
			const snap = await apiFetch<ReviewSnapshot>(
				`/api/school/scrum?sprint=${flow.sprint.number}&body=1`,
				{ workspaceSlug }
			);
			setData({ flow, snap });
			setNotes(await readNotes(flow.sprint.number));
		})().catch((e) => setError(e instanceof Error ? e.message : String(e)));
		apiFetch<{ members: { userId: string; name: string; avatar: string | null }[] }>(
			"/api/school/daily",
			{ workspaceSlug }
		)
			.then((d) =>
				setPeople(
					new Map(
						d.members
							.filter((m) => m.userId.startsWith("gh:"))
							.map((m) => [m.userId.slice(3).toLowerCase(), { name: m.name, avatar: m.avatar }])
					)
				)
			)
			.catch(() => undefined);
	}, [workspaceSlug]);
	const readNotes = (sprint: number) =>
		apiFetch<Notes>(`/api/school/review/notes?sprint=${sprint}`, { workspaceSlug })
			.then((n) => (n && typeof n.notes === "object" && n.notes ? n : null))
			.catch(() => null);
	if (error) return <p class="p-8 text-text-muted">{error}</p>;
	if (!data) return <div class="p-8" aria-busy="true" />;
	return <SprintReviewView flow={data.flow} snap={data.snap} people={people} notes={notes} />;
}
