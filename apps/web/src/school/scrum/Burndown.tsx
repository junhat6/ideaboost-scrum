// The hours burndown of a school sprint, as a part other school screens can use (the review
// summary in school/review/ too): 範囲 = scope with dropped work, 済み = done, and a faint
// ideal line from the first rest to 0 on the last day. Day 0 is the start (planning) day.
// Days with no value are gaps, never 0. Data: `days` of GET /api/school/scrum/flow.

export interface FlowDay {
	date: string;
	day: number;
	total: number | null;
	done: number | null;
	remaining: number | null;
	deferred: number | null;
	openUnestimated: number | null;
}

// Drawn about as wide as it is shown at PC width, so the labels stay near 12px. A narrower
// place (the review's first screen) passes its own width so the labels keep their size.
const W0 = 900;
const H0 = 280;
const fmt = (n: number) => String(Math.round(n * 10) / 10);
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
// The first point is day 0: the sprint's start (the morning of its first school day), not a day of
// its own, so it is labelled 開始 and the dates on the axis are the sprint's school days.
const label = (days: { date: string }[], i: number) => (i === 0 ? "開始" : md(days[i].date));

/** The sprint's first school day: days[0] is day 0 (the start), its own days come after it. */
export function firstSchoolDay(flow: {
	sprint: { start: string | null };
	days: { date: string }[];
}) {
	return flow.days[1]?.date ?? flow.sprint.start;
}

/** Polyline paths, broken where a day has no value (never drawn as 0). */
function paths(values: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
	const out: string[] = [];
	let cur = "";
	values.forEach((v, i) => {
		if (v === null) {
			if (cur) out.push(cur);
			cur = "";
			return;
		}
		cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
	});
	if (cur) out.push(cur);
	return out;
}

export function Burndown({
	days,
	remaining = false,
	width = W0,
	height = H0,
	font = 12,
}: {
	days: FlowDay[];
	/** Draw the rest (範囲 − 済み) as one line instead of 範囲 and 済み. Days not reached stay gaps. */
	remaining?: boolean;
	width?: number;
	height?: number;
	font?: number;
}) {
	const W = width;
	const H = height;
	const PAD = { l: Math.round(font * 4.3), r: 24, t: 12, b: Math.round(font * 2.3) };
	const scope = days.map((d) => (d.total === null ? null : d.total + (d.deferred ?? 0)));
	const done = days.map((d) => d.done);
	const rest = scope.map((v, i) => (v === null ? null : v - (done[i] ?? 0)));
	// A round top (10, 20, 50, 100, 200, ... steps of a quarter) so the ticks read as whole hours.
	const top = Math.max(1, ...scope.map((v) => v ?? 0));
	const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((s) => top / s <= 4) ?? 1000;
	const max = Math.ceil(top / step) * step;
	const n = Math.max(days.length - 1, 1);
	const x = (i: number) => PAD.l + (i / n) * (W - PAD.l - PAD.r);
	const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
	const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
	// Ideal: from the rest (scope − done) on the first day that has a value, to 0 on the last day.
	const first = scope.findIndex((v) => v !== null);
	const ideal =
		first >= 0 && first < days.length - 1
			? {
					x1: x(first),
					y1: y((scope[first] as number) - (done[first] ?? 0)),
					x2: x(days.length - 1),
					y2: y(0),
				}
			: null;
	const series = remaining
		? [{ key: "rest", label: "残り", color: "var(--color-accent)", values: rest }]
		: [
				{ key: "scope", label: "範囲", color: "var(--color-accent)", values: scope },
				{ key: "done", label: "済み", color: "var(--color-status-done)", values: done },
			];
	return (
		<div>
			<svg
				viewBox={`0 0 ${W} ${H}`}
				class="w-full h-auto"
				role="img"
				aria-label="バーンダウン（時間）"
			>
				{ticks.map((t) => (
					<g key={t}>
						<line
							x1={PAD.l}
							x2={W - PAD.r}
							y1={y(t)}
							y2={y(t)}
							stroke="var(--color-border)"
							stroke-width="1"
						/>
						<text
							x={PAD.l - 6}
							y={y(t) + 4}
							text-anchor="end"
							font-size={font}
							fill="var(--color-text-muted)"
						>
							{fmt(t)}h
						</text>
					</g>
				))}
				{days.map((d, i) => (
					<text
						key={d.date}
						x={x(i)}
						y={H - 6}
						text-anchor="middle"
						font-size={font}
						fill="var(--color-text-muted)"
					>
						{label(days, i)}
					</text>
				))}
				{ideal && (
					<line
						{...ideal}
						stroke="var(--color-text-muted)"
						stroke-width="1.5"
						stroke-dasharray="6 4"
						opacity="0.5"
						data-series="ideal"
					/>
				)}
				{series.map((s) =>
					paths(s.values, x, y).map((p) => (
						<path
							key={`${s.key}${p}`}
							d={p}
							fill="none"
							stroke={s.color}
							stroke-width={remaining ? 3 : 2}
							data-series={s.key}
						/>
					))
				)}
				{series.map((s) =>
					s.values.map((v, i) =>
						v === null ? null : (
							<circle
								key={`${s.key}${days[i].date}`}
								cx={x(i)}
								cy={y(v)}
								r={remaining ? 4 : 3}
								fill={s.color}
							>
								<title>{`${label(days, i)} ${s.label} ${fmt(v)}h`}</title>
							</circle>
						)
					)
				)}
			</svg>
			<div class={`mt-2 flex gap-4 text-text-muted ${remaining ? "text-sm" : "text-xs"}`}>
				{series.map((s) => (
					<span key={s.key} class="inline-flex items-center gap-1">
						<span class="inline-block w-3 h-[2px]" style={{ background: s.color }} />
						{s.label}
					</span>
				))}
			</div>
		</div>
	);
}
