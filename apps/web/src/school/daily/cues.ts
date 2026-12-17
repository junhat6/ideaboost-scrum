// Switching speakers by voice (fork-only). Wraps phrases.js's voiceCue with the screen's
// rules: weak cues (a bare name, "以上です") wait for committed text and are ignored right
// after a switch, so a stray word never bounces the turn around. A bare name right after moving on
// to the next turn still counts: that is the facilitator choosing who goes next ("以上です" → "次、ユイ").
import type { DailyMember } from "./model";
import { voiceCue } from "./phrases.js";

/** A weak cue this soon after a switch is ignored. */
export const WEAK_COOLDOWN_MS = 6000;

export interface CueAction {
	/** A member's userId, "next" for the next turn, or null when the cue names the current speaker. */
	to: string | "next" | null;
	/** Words before the cue (still the current speaker's). */
	before: string;
	/** Words after the cue (the new speaker's). */
	rest: string;
}

export function cueAction(
	text: string,
	final: boolean,
	members: DailyMember[],
	current: string | null,
	lastSwitchAt: number,
	now: number,
	afterAdvance = false
): CueAction | null {
	const cue = voiceCue(
		text,
		members.map((m) => ({ login: m.userId, names: m.callNames })),
		{ final }
	) as {
		login: string | null;
		advance: boolean;
		weak: boolean;
		before: string;
		rest: string;
	} | null;
	if (!cue) return null;
	const cooling = now - lastSwitchAt < WEAK_COOLDOWN_MS && !(afterAdvance && !cue.advance);
	if (cue.weak && (!final || cooling)) return null;
	const to = cue.advance ? "next" : cue.login;
	return { to: to === current ? null : to, before: cue.before, rest: cue.rest };
}
