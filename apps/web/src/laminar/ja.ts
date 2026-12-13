// Laminar: 画面の「文」の日本語の辞書（1 か所に集める）。
// 鍵は上流の英語の文そのもの。上流のファイルでは文を書き換えず、表示する所で ja() に通すだけにする。
// 上流が英語の文を変えたら辞書に当たらず英語のまま出る（壊れない）。ja.test.ts が当たらない文を見つける。
// 「名前」（画面・指標・状態の名前、表の見出し、短いボタン）は訳さない。文の中でも名前は英語のまま書く。
// 何を書き換えたかは docs/FORK.md の「画面の文の日本語」。

const JA: Record<string, string> = {
	// ── Metrics の i の説明（apps/web/src/islands/metric-definitions.ts） ──
	"How long an issue waits from becoming ready to work through to done.":
		"Issue が ready になってから done になるまでの時間。",
	"Lead time = done − ready, for issues completed in the window.":
		"Lead time = done − ready（期間内に完了した Issue）。",
	"How long active work on an issue takes, once someone starts it.":
		"誰かが着手してから、Issue の作業にかかる時間。",
	"Cycle time = done − claimed, for issues completed in the window.":
		"Cycle time = done − claimed（期間内に完了した Issue）。",
	"How many issues are actively in progress at once, across the window.":
		"期間中、同時に進行中の Issue の数。",
	"Count of issues in the in_progress status, sampled daily.":
		"in_progress の Issue の数（毎日数える）。",
	"How many issues the factory finishes per bucket.": "区間ごとに完了した Issue の数。",
	"Count of issues reaching done per bucket (day or week).":
		"区間（日または週）ごとに done になった Issue の数。",
	"What fraction of completed work each bucket was bug fixes, not new work.":
		"区間ごとの完了した作業のうち、新しい作業でなくバグ修正の割合。",
	"Bug share = bug-typed issues completed ÷ all issues completed, per bucket; buckets with no completions are gapped, not zero.":
		"Bug share = 完了した bug の Issue ÷ 完了した全 Issue（区間ごと）。完了が無い区間は 0 でなく空ける。",
	"How long an issue sits in review before a human signs off.":
		"Issue が review に入ってから、人が承認するまでの時間。",
	"Review latency = done − first entered review, for issues completed in the window.":
		"Review latency = done − 最初に review に入った時刻（期間内に完了した Issue）。",
	"How many review decisions a completed issue needed.":
		"完了した Issue に review の判断が何回要ったか。",
	"Times sent back out of review, plus one for the sign-off if it went through review, per completed issue.":
		"完了した Issue ごとの、review から差し戻された回数（review を通ったなら承認の 1 回を足す）。",
	"What share of a completed issue's cycle time an agent held the work unattended.":
		"完了した Issue の Cycle time のうち、エージェントが人の手なしで作業を持っていた割合。",
	"Autonomy ratio = lease-held time ÷ total cycle time, per completed issue that held an agent lease.":
		"Autonomy ratio = lease を持っていた時間 ÷ Cycle time 全体（エージェントの lease があった完了 Issue ごと）。",
	"How many issues sit in each status category over time — a widening band shows where work is backing up.":
		"状態の区分ごとの Issue の数の推移。帯が広がる所で作業が詰まっている。",
	"Stacked counts of issues in backlog/todo, in progress, in review, and done, sampled per bucket.":
		"backlog/todo・in progress・in review・done の Issue の数を、区間ごとに積み上げたもの。",
	"How long an issue spends being actively worked, before review.":
		"review の前に、Issue が実際に作業されていた時間。",
	"Time in progress = entered review (or done, if review was skipped) − claimed, for issues completed in the window.":
		"Time in progress = review に入った時刻（review を飛ばしたなら done）− claimed（期間内に完了した Issue）。",
	"Whether the backlog is growing or shrinking, bucket by bucket.":
		"区間ごとに、Backlog が増えているか減っているか。",
	"Net = issues created − issues completed, per bucket; a positive net means the backlog is growing.":
		"Net = 作られた Issue − 完了した Issue（区間ごと）。正なら Backlog が増えている。",
	"What share of an issue's total time from ready to done was actual agent work, versus waiting.":
		"Issue の ready から done までの時間のうち、待ちでなく実際にエージェントが作業した割合。",
	"Flow efficiency = lease-held time ÷ lead time (ready → done), for leased issues completed in the window.":
		"Flow efficiency = lease を持っていた時間 ÷ Lead time（ready → done）。期間内に完了した lease のある Issue。",
	"How long issues that are still open have already been in progress or review — stuck work shows up here before it finishes.":
		"まだ開いている Issue が、進行中か review にどれだけ留まっているか。詰まった作業は終わる前にここに出る。",
	"Age since claim for every currently open in_progress/in_review issue, plotted against this window's cycle-time p50/p90.":
		"開いている in_progress/in_review の各 Issue の claim からの経過時間を、この期間の Cycle time の p50/p90 と並べたもの。",
	"How often an agent died mid-work and its claim on an issue had to be reclaimed.":
		"エージェントが作業の途中で止まり、Issue の claim を取り戻すことになった回数。",
	"Count of issue leases reclaimed because the holding agent stopped heartbeating, in the window.":
		"持っていたエージェントの heartbeat が止まって取り戻された Issue の lease の数（期間内）。",
	"How often an agent went silent while holding file claims, instead of finishing or releasing them.":
		"エージェントがファイルの claim を持ったまま、終えも手放しもせず黙った回数。",
	"Count of agent sessions, in the window, whose claims were reclaimed after they stopped heartbeating or are still held by the stale session.":
		"期間内に、heartbeat が止まって claim を取り戻されたか、止まった session がまだ claim を持っているエージェントの session の数。",
	"How often review sent work back for rework instead of approving it.":
		"review が承認せず、作業を差し戻した回数。",
	"Count of issues moved from in review back to in progress, in the window.":
		"in review から in progress に戻された Issue の数（期間内）。",
	"How often a claim was denied because the project's agent WIP cap was already full.":
		"プロジェクトのエージェントの WIP 上限が埋まっていて、claim が断られた回数。",
	"Count of claim_issue calls rejected for exceeding the project's agent WIP limit, in the window.":
		"プロジェクトのエージェントの WIP 上限を超えて断られた claim_issue の数（期間内）。",
	"Which parts of the codebase are seeing the most work, by file claims.":
		"ファイルの claim から見た、作業の多いコードの場所。",
	"Directories/paths sized by distinct issues that claimed files there, from file-claim history in the window.":
		"ディレクトリ・パスの大きさは、期間内のファイルの claim の履歴で、そこのファイルを claim した Issue の数。",
	"Which parts of the codebase cause agents to collide over file claims, blocking parallelism.":
		"エージェントがファイルの claim でぶつかり、並行作業を止めているコードの場所。",
	"Directories/paths sized by distinct issues whose claim_files attempt was rejected or overridden there, in the window.":
		"ディレクトリ・パスの大きさは、期間内にそこで claim_files が断られたか上書きされた Issue の数。",

	// ── Metrics の見出しの下の文（MetricsDashboard.tsx・charts/CodeHeatmap.tsx） ──
	"Bugs as a share of completed throughput — a rising trend is a quality signal, not just a volume one":
		"完了した Throughput のうちバグの割合。上がり続けるのは量でなく品質の兆し",
	"Age since claim for every currently open issue, against this window's cycle-time p50/p90 — stuck items show up before they finish and skew the percentiles":
		"開いている各 Issue の claim からの経過時間を、この期間の Cycle time の p50/p90 と比べる。詰まった Issue は終わって百分位を歪める前にここに出る",
	"Issue counts per status category over time — a widening band is where the factory is choking":
		"状態の区分ごとの Issue の数の推移。帯が広がる所で詰まっている",
	"Review latency has its own breakdown under Efficiency & collaboration, below":
		"Review latency の内訳は下の Efficiency & collaboration にある",
	"Issues created vs completed per bucket, with the net — is the backlog growing or burning?":
		"区間ごとの作られた Issue と完了した Issue、その差。Backlog は増えているか減っているか",
	"Lease-held time ÷ lead time — how much of the wait, not just the work, was agent-driven":
		"lease を持っていた時間 ÷ Lead time。作業だけでなく待ちも含め、エージェントが動かした割合",
	"Directories sized by distinct issues whose claim was rejected or overridden there — click a row to drill in":
		"そこで claim が断られたか上書きされた Issue の数でディレクトリの大きさを決める。行を押すと中を見る",
	"Directories sized by distinct issues claiming files there — click a row to drill in":
		"そこのファイルを claim した Issue の数でディレクトリの大きさを決める。行を押すと中を見る",
	"How much work agents finished on their own, and how long reviews took.":
		"エージェントが自分で終えた作業の量と、review にかかった時間。",
	"Warning signs in how agents claim, hold and hand back work.":
		"エージェントが作業を claim し、持ち、返すやり方に出る警告。",
	"Which parts of the codebase agents are working in.": "エージェントが作業しているコードの場所。",

	// ── ナビとタブの i の説明（apps/web/src/islands/glossary-definitions.ts） ──
	"A fixed time window (often 1-2 weeks) used to plan and track a batch of issues together.":
		"Issue をまとめて計画し追うための決まった期間（多くは 1〜2 週間）。",
	"A large body of work broken down into several smaller, related issues.":
		"関連する小さな Issue に分けた大きな作業。",
	"Teams of members that share the same project access permissions.":
		"同じプロジェクトの権限を持つメンバーのまとまり。",
	"API keys that let external tools or AI agents act on your behalf.":
		"外部のツールや AI エージェントがあなたの代わりに動くための API キー。",
	// ── 空の画面の文 ──
	"No projects yet.": "Project はまだない。",
	"No API tokens yet.": "API トークンはまだない。",
	"Create a token to allow agents and scripts to authenticate.":
		"エージェントやスクリプトが認証できるよう、トークンを作ってください。",
	"No epics yet": "Epic はまだない",
	"Epics group related issues into a larger goal so you can track progress at a glance. Create one with “New epic”.":
		"Epic は関連する Issue を大きな目標にまとめ、進み具合をひと目で追えるようにする。「New epic」で作れる。",
	"No epics match the active filters.": "絞り込みに合う Epic はない。",
	"No new feedback": "新しい Feedback なし",
	"Everything has been triaged. Switch the status filter to All to see older items.":
		"すべて仕分け済み。古いものは状態の絞り込みを All にすると見られる。",
	"No feedback yet": "Feedback はまだない",
	"Submissions appear here as soon as a site or app posts to one of this project's feedback sources.":
		"サイトやアプリがこのプロジェクトの feedback source に送ると、ここに出る。",
	"Collect feedback from your users": "利用者から Feedback を集める",
	"A feedback source is a collection point, such as an in-app widget or a survey, with its own submit token. Create one, then paste the snippet into your site or app.":
		"feedback source は、アプリ内のウィジェットやアンケートのような集め口で、専用の送信トークンを持つ。作ってから、スニペットをサイトやアプリに貼ってください。",
	"No feedback sources yet. Ask a workspace owner or admin to create one.":
		"feedback source はまだない。workspace の owner か admin に作ってもらってください。",
	"No activity yet": "まだ動きはない",
	"No page open": "ページを開いていない",
	"Pick a page from the list, search for one, or start a new page with “New page”.":
		"一覧から選ぶか、探すか、「New page」で新しいページを作ってください。",
	"No groups yet.": "Group はまだない。",
	"You don't belong to any groups yet. An owner or admin can add you to one.":
		"まだどの Group にも入っていない。owner か admin が加えられる。",
	"No connected applications.": "つながっているアプリはない。",
	"Add this workspace as a connector in Claude to authorize one — it will appear here, and you can withdraw it at any time.":
		"Claude でこの workspace をコネクタとして足すと、ここに出る。いつでも取り消せる。",
	"No completed sprints yet": "完了した Sprint はまだない",
	"No sprints yet.": "Sprint はまだない。",
	"Create a sprint to organise issues into time-boxed iterations.":
		"Sprint を作ると、Issue を期間を区切った回にまとめられる。",
	"No project specified. Add ?projectId= to the URL.":
		"プロジェクトが指定されていない。URL に ?projectId= を足してください。",
	"No project specified.": "プロジェクトが指定されていない。",
	"No workspace configured.": "workspace が設定されていない。",
	"No issues assigned to you": "あなたに割り当てられた Issue はない",
	"You have no issues across any project.": "どのプロジェクトにもあなたの Issue はない。",
	'You have no open issues. Toggle "Include done" to see completed ones.':
		"開いている Issue はない。完了したものは「Include done」で見られる。",
	"No issues yet.": "Issue はまだない。",
	"No wiki pages yet.": "Wiki のページはまだない。",
	"No members yet.": "メンバーはまだいない。",
	"No completed issues yet": "完了した Issue はまだない",
	"No review-latency data yet": "Review latency のデータはまだない",
	"No WIP data yet": "WIP のデータはまだない",
	"No arrivals or completions yet": "作られた Issue も完了した Issue もまだない",
	"No issues currently in progress or review": "進行中か review 中の Issue はない",
	"No issues in this window yet": "この期間の Issue はまだない",
	"No file claims in this window yet": "この期間のファイルの claim はまだない",
	"No claim conflicts in this window": "この期間に claim のぶつかりはない",
	"Agents aren't queuing up over the same files — that's a healthy sign for fleet parallelism.":
		"エージェントが同じファイルで待っていない。並行作業がうまくいっている印。",
	"No child issues yet.": "子の Issue はまだない。",
	"No comments yet.": "コメントはまだない。",
	"Nothing needs verification": "確かめが要るページはない",
	"No matching pages": "合うページはない",
	"No pages yet": "ページはまだない",
	"No backlog issues match the current filters.": "今の絞り込みに合う Backlog の Issue はない。",
	"No issues match the current filters.": "今の絞り込みに合う Issue はない。",

	// ── エラー・確認・通知の文（値を差し込む文は {name} を jaf() で埋める） ──
	"Failed to load projects: {error}": "Project を読み込めなかった: {error}",
	"Failed to load projects": "Project を読み込めなかった",
	"Failed to load connected applications: {error}":
		"つながっているアプリを読み込めなかった: {error}",
	"Failed to load issue: {error}": "Issue を読み込めなかった: {error}",
	"Failed to load issues: {error}": "Issue を読み込めなかった: {error}",
	"Failed to load resource limits: {error}": "リソースの上限を読み込めなかった: {error}",
	"Failed to load tokens: {error}": "トークンを読み込めなかった: {error}",
	"Failed to load feedback: {error}": "Feedback を読み込めなかった: {error}",
	"Failed to load page: {error}": "ページを読み込めなかった: {error}",
	"Error: {error}": "エラー: {error}",
	"Failed to create epic: {error}": "Epic を作れなかった: {error}",
	"Failed to create issue: {error}": "Issue を作れなかった: {error}",
	"Save failed: {error}": "保存できなかった: {error}",
	"Delete failed: {error}": "削除できなかった: {error}",
	"Couldn't delete attachment: {error}": "添付を削除できなかった: {error}",
	"Failed to post comment: {error}": "コメントを送れなかった: {error}",
	"Undo failed: {error}": "元に戻せなかった: {error}",
	"Status update failed: {error}": "状態を変えられなかった: {error}",
	"Priority update failed: {error}": "優先度を変えられなかった: {error}",
	"Issue {ref} not found": "Issue {ref} が見つからない",
	'"{title}" moved to trash.': "「{title}」をゴミ箱に移した。",
	"Restore this page to the version from {when}? This creates a new revision — no history is lost.":
		"{when} の版に戻しますか？新しい revision として残るので、履歴は消えません。",
	'Delete "{title}"? The page (and any children) will move to trash for 30 days. You can undo this right after, or restore it from the trash later.':
		"「{title}」を削除しますか？ページ（と子ページ）は 30 日間ゴミ箱に入ります。直後に元に戻すか、後でゴミ箱から戻せます。",
	"Key must be 1–10 alphanumeric characters.": "Key は 1〜10 文字の英数字にしてください。",
	"Read-only demo — projects can't be created here.":
		"読み取り専用のデモ。ここでは Project を作れない。",
	"Enter the expiry as a whole number of days, like 90":
		"期限は 90 のような日数（整数）で入れてください",
	"Expiry must be between 1 and 365 days": "期限は 1〜365 日にしてください",
	"Only workspace owners and admins can manage groups.":
		"Group を管理できるのは workspace の owner と admin だけ。",
	"Only admins can create groups.": "Group を作れるのは admin だけ。",
	"Delete this issue?": "この Issue を削除しますか？",
	"This cannot be undone.": "元に戻せません。",
	"You have an unsaved description edit.": "保存していない説明の編集がある。",
	"Enter an issue reference (e.g. PROJ-12)": "Issue の参照を入れてください（例: PROJ-12）",
	"Format must be KEY-NUMBER (e.g. PROJ-12)": "KEY-NUMBER の形にしてください（例: PROJ-12）",
	"Delete this comment?": "このコメントを削除しますか？",
	"Enter a number, like 3 or 0.5": "3 や 0.5 のような数を入れてください",
	"Couldn't check for an unsaved draft from another device, so autosave is off for this edit. Save when you're done.":
		"別の端末の保存していない下書きを確かめられなかったので、この編集では自動保存が止まっている。終わったら保存してください。",
	"You're offline — the issue wasn't created. Try again once your connection returns.":
		"オフラインのため Issue は作られなかった。つながったらもう一度試してください。",
	"Link not found or expired": "リンクが無いか、期限が切れている",
	"Something went wrong": "問題が起きた",
	"This share link may have expired (links are valid for 3 days) or the URL is incorrect.":
		"共有リンクの期限（3 日）が切れたか、URL が違う。",
	"Unable to load the shared issue. Please try again later.":
		"共有された Issue を読み込めなかった。後でもう一度試してください。",
	"Feedback source not found.": "feedback source が見つからない。",
	"You're offline — changes won't save until your connection returns.":
		"オフライン。つながるまで変更は保存されない。",
	"A sprint is already active. Only one sprint can be active at a time — the backend will reject activating a second one.":
		"active な Sprint が既にある。active にできる Sprint は 1 つだけで、2 つ目は断られる。",
	"Rotate the token? The current token stops working immediately; update your site with the new one.":
		"トークンを替えますか？今のトークンはすぐ使えなくなるので、サイトを新しいトークンに直してください。",
	"Revoke this source permanently? Its token stops working for good. Past feedback is kept.":
		"この source を取り消しますか？トークンは二度と使えなくなります。これまでの Feedback は残ります。",
	"New token below. Copy it now: it is shown only once.":
		"新しいトークンは下にある。表示は一度だけなので、今コピーしてください。",
	"Copy the token now. It is shown only once; rotate the source if you lose it.":
		"トークンを今コピーしてください。表示は一度だけで、なくしたら source のトークンを替えてください。",
	"This page was changed by someone else since you started editing. Overwrite it with your version, or copy your text and reload to merge by hand.":
		"編集を始めた後に、誰かがこのページを変えた。自分の版で上書きするか、文をコピーしてから読み直し、手で合わせてください。",
	"This page was changed by someone else since you loaded it. Reload the page before restoring.":
		"読み込んだ後に、誰かがこのページを変えた。戻す前にページを読み直してください。",
	"Restore failed: {error}": "戻せなかった: {error}",
	"Move failed: {error}": "移せなかった: {error}",
	"Verify failed: {error}": "確かめられなかった: {error}",
	"Create failed: {error}": "作れなかった: {error}",
	"Name is required.": "Name を入れてください。",
	"Title is required.": "Title を入れてください。",
	"Invalid share link.": "共有リンクが正しくない。",
};

/** 上流の英語の文を日本語にする。辞書に無ければ英語のまま返す。 */
export function ja(en: string): string;
export function ja(en: string | undefined): string | undefined;
export function ja(en: string | undefined): string | undefined {
	if (en === undefined) return undefined;
	return JA[en] ?? en;
}

/** 文の中の {name} を値で埋める。 */
export function fill(template: string, vars: Readonly<Record<string, string | number>>): string {
	return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/**
 * 値を差し込む文。鍵は {name} の入った英語の文（例: "Failed to load projects: {error}"）。
 * 文をつなぎ合わせず、日本語の側で値の位置を決める。
 */
export function jaf(en: string, vars: Readonly<Record<string, string | number>>): string {
	return fill(JA[en] ?? en, vars);
}

/** 試験用: 辞書の鍵（上流の英語の文）の一覧。 */
export const JA_KEYS: readonly string[] = Object.keys(JA);
