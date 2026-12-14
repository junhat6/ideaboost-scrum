// The sprint's progress as one ring (fork-only): 完了 SP ÷ 予定 SP in the middle, the done arc in
// the done colour and the in-progress SP as a lighter arc after it. 見送り is not in the plan and
// never counts as done. The numbers are reviewTotals' (./model.ts), nothing computed here.

const fmt = (n: number) => String(Math.round(n * 10) / 10);

export function Ring({
	done,
	doing,
	planned,
	size = 240,
}: {
	done: number;
	doing: number;
	planned: number;
	size?: number;
}) {
	const stroke = Math.round(size * 0.1);
	const r = (size - stroke) / 2;
	const c = 2 * Math.PI * r;
	const part = (v: number) => (planned > 0 ? Math.min(Math.max(v / planned, 0), 1) : 0);
	const pDone = part(done);
	const pDoing = Math.min(part(doing), 1 - pDone);
	const pct = planned > 0 ? Math.round((done / planned) * 100) : 0;
	const arc = (from: number, len: number, color: string, key: string) =>
		len > 0 ? (
			<circle
				key={key}
				data-arc={key}
				cx={size / 2}
				cy={size / 2}
				r={r}
				fill="none"
				stroke={color}
				stroke-width={stroke}
				stroke-dasharray={`${len * c} ${c}`}
				stroke-dashoffset={-from * c}
				transform={`rotate(-90 ${size / 2} ${size / 2})`}
			/>
		) : null;
	return (
		<svg
			viewBox={`0 0 ${size} ${size}`}
			width={size}
			height={size}
			role="img"
			aria-label={`達成率 ${pct}%（完了 ${fmt(done)} / 予定 ${fmt(planned)} SP）`}
			data-ring
		>
			<circle
				cx={size / 2}
				cy={size / 2}
				r={r}
				fill="none"
				stroke="var(--color-velocity-bar-bg)"
				stroke-width={stroke}
			/>
			{arc(
				pDone,
				pDoing,
				"color-mix(in oklab, var(--color-status-done) 45%, var(--color-velocity-bar-bg))",
				"doing"
			)}
			{arc(0, pDone, "var(--color-status-done)", "done")}
			<text
				x={size / 2}
				y={size / 2 + size * 0.04}
				text-anchor="middle"
				font-size={size * 0.24}
				font-weight="700"
				fill="var(--color-text-base)"
				data-pct
			>
				{pct}%
			</text>
			<text
				x={size / 2}
				y={size / 2 + size * 0.17}
				text-anchor="middle"
				font-size={size * 0.075}
				fill="var(--color-text-muted)"
			>
				{fmt(done)} / {fmt(planned)} SP
			</text>
		</svg>
	);
}
