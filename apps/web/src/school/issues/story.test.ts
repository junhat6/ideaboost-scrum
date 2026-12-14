import { describe, expect, it } from "vitest";
import { bodyAfterStory, parseStory, splitLead } from "./story";

describe("parseStory", () => {
	it("reads the three parts of the school's sentence", () => {
		expect(
			parseStory(
				"架空の参加者として、付箋を続けて書きたい。なぜなら、思いついたことを忘れる前に残したいからだ。\n\n## デモ手順\n\n- 架空の画面で書くと板に出る"
			)
		).toEqual({
			kind: "full",
			who: "架空の参加者として、",
			what: "付箋を続けて書きたい。",
			why: "なぜなら、思いついたことを忘れる前に残したいからだ。",
		});
	});

	it("reads the form with a comma before the reason", () => {
		expect(parseStory("架空の運営として告知を届けられるようにしたい、人が足りないからだ")).toEqual({
			kind: "full",
			who: "架空の運営として、",
			what: "告知を届けられるようにしたい、",
			why: "人が足りないからだ",
		});
	});

	it("reads the short form", () => {
		expect(parseStory("架空の進行役は、流れを選んで始められる。")).toEqual({
			kind: "short",
			text: "架空の進行役は、流れを選んで始められる。",
		});
	});

	it("is null for a body that does not open with a story", () => {
		expect(parseStory("## 誰の・何の困りごと\n\n架空の文")).toBeNull();
		expect(parseStory("")).toBeNull();
		expect(parseStory(null)).toBeNull();
		expect(parseStory("1 行目\n2 行目として、何かしたい。なぜなら。")).toBeNull();
	});
});

describe("bodyAfterStory", () => {
	it("drops the story and keeps the rest", () => {
		expect(
			bodyAfterStory("架空として、試したい。なぜなら、要るからだ。\n\n## デモ手順\n\n- 1")
		).toBe("## デモ手順\n\n- 1");
		expect(splitLead("一文だけ").rest).toBe("");
	});

	it("keeps a body without a story whole", () => {
		expect(bodyAfterStory("## Why\n\n架空")).toBe("## Why\n\n架空");
	});
});
