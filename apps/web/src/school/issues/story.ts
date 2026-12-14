// The school's way of writing a PBI (the SCRUM wiki「Issue の書き方」): the body opens with one
// user story, "〇〇として、△△したい。なぜなら、◇◇だからだ。", or the short form "〇〇は△△できる".
// The detail page shows its three parts by weight alone (who small, what large, why muted), so
// they can be told apart without reading. Anything else in the body is shown as it is.

export type Story =
	| { kind: "full"; who: string; what: string; why: string }
	| { kind: "short"; text: string };

/** The first paragraph of the body and the rest, split at the first blank line. */
export function splitLead(body: string | null | undefined): { lead: string; rest: string } {
	const text = String(body ?? "").replace(/^\s+/, "");
	const m = /\n\s*\n/.exec(text);
	if (!m) return { lead: text.trim(), rest: "" };
	return { lead: text.slice(0, m.index).trim(), rest: text.slice(m.index).trim() };
}

// 〇〇として、△△したい。なぜなら、◇◇。 / 〇〇として△△したい、◇◇だからだ。
const FULL =
	/^(?<who>[^\n。]{1,80}?として)[、,]?\s*(?<what>[^\n]{1,200}?たい)(?<sep>[。、,]\s*)(?<why>(?:なぜなら)?[^\n]{1,300})$/;
// 〇〇は△△できる（簡易版）。
const SHORT =
	/^[^\n#>*|`-][^\n]{0,80}?は[^\n]{1,200}?(?:できる|られる|なる|分かる|わかる|ている)。?$/;

/** The story at the top of a PBI's body, or null when the body does not open with one. */
export function parseStory(body: string | null | undefined): Story | null {
	const { lead } = splitLead(body);
	if (!lead || lead.includes("\n")) return null;
	const full = FULL.exec(lead);
	if (full?.groups) {
		const { who, what, sep, why } = full.groups;
		return {
			kind: "full",
			who: `${who}、`,
			what: `${what}${sep.trim().startsWith("。") ? "。" : "、"}`,
			why: why.trim(),
		};
	}
	if (SHORT.test(lead)) return { kind: "short", text: lead };
	return null;
}

/** The body without its story, for the part shown under it. */
export function bodyAfterStory(body: string | null | undefined): string {
	return parseStory(body) ? splitLead(body).rest : String(body ?? "");
}
