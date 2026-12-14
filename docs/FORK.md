# Laminar（Projektor の fork）の持ち方

## 上流の追従（merge の手順）

上流 Projektor は「ソースは触らず、リリースの事前ビルド（`v*` タグの成果物）を設定だけのリポジトリからデプロイする」前提（`apps/docs/src/content/docs/contributing/releasing.md`）。この fork は学校の機能を足すためにソースを持ち、`deploy/laminar/deploy.sh` でソースからビルドして出す。そのため次の形で上流に追いつく。

1. `git fetch upstream && git switch -c sync/upstream-YYYYMMDD origin/main && git merge upstream/main`（rebase はしない。fork の履歴を保つ）。
2. 衝突は下の「上流のファイルを書き換えた所」の表の行にだけ出る想定。表の「何を」どおりに足し直す。
3. migration の番号が上流と重なっても、ファイル名が違えば両方当たる（学校のものは `NNNN_school_*.sql`）。`apps/api/src/test/migrations.ts` の import は両方残す。
4. `pnpm --filter @projektor/api test`・`pnpm --filter @projektor/web test`・`pnpm turbo type-check` が通ってから PR で main へ入れる。出すのは下の「出し方」のとおり自動。

## 出し方

- main への push（PR のマージ）ごとに `.github/workflows/deploy-laminar.yml` が `deploy/laminar/deploy.sh` を流す（画面のビルド、D1 の migration、Worker）。出した後に `/api/health` と `/api/config/brand` を見て、だめなら赤になる。
- 同時には 1 本だけ流れ、途中で止めない。待っている版は新しい方だけ残るので、途中の版は飛ぶことがあるが、最新の main は必ず出る。
- **手では出さない。** 手で出すと、後から自動で出る版と前後して古い版で上書きすることがある。手で出すのは自動が壊れたときの緊急時だけで、そのときも最新の origin/main から出し、終わったら Actions の「Deploy Laminar」を `workflow_dispatch` で流し直して揃える。
- 秘密は GitHub の environment `production`（main からだけ使える）に置く: `CLOUDFLARE_API_TOKEN`（Workers Editor・D1 Write・Account Settings Read だけのトークン。1Password Automation の `laminar-cloudflare-deploy`）、`CF_ACCESS_CLIENT_ID`・`CF_ACCESS_CLIENT_SECRET`（bot 用の Access の service token。health を見るため）。

## 名前（Laminar）

上流のソースは「Projektor」のまま。名前は設定から入れる。
- 動いている画面と API: `deploy/laminar/wrangler.jsonc` の `BRAND_NAME=Laminar`・`BRAND_MARK=L`（上流の `/api/config/brand` の仕組み）。
- 最初の表示（ビルド済みの HTML・JS・manifest・アイコン）: `deploy/laminar/brand.mjs` がデプロイ前に `apps/web/dist` を書き換える。フォント名の「Projektor Mono」は残す。
- アイコン（サングラスのクマ）: `deploy/laminar/brand/` に手描きの SVG が 2 枚（`bear.svg` は細部まで、`favicon.svg` は 16〜32px 用に口・レンズの光・耳の内側を省いた版）。PNG と `favicon.ico` は `node deploy/laminar/brand/render.mjs` で作ってコミットする。`brand.mjs` がビルド後に favicon（svg・ico）、`apple-touch-icon.png`（180）、manifest のアイコン（maskable は `icon-maskable-*`）、ヘッダー左上の印（文字の L の上に `favicon.svg` を重ねる）を差し替える。差し替えたファイルは service worker（`sw.js`）の precache の revision も付け直す（付け直さないと、SW を入れた端末は上流の revision のまま古いアイコンと manifest を出し続ける）。上流の HTML や `sw.js` の形が変わって差し替えが当たらないときは、デプロイを止める。上流のソースは書き換えていない。
- ホストは `laminar.junhat6.com`。旧 `scrum.junhat6.com` の画面は 301 で移し、`/api`・`/bot`・`/mcp` と認証の経路は両方で答える（`deploy/laminar/entry.ts`）。Worker・D1・KV・R2 の名前は最初の `ideaboost-scrum` のまま。
- `LICENSE` の著作権表示は上流のまま残す（MIT の条件）。

## 置き場所の決まり

- API・記録: `apps/api/src/school/`（デイリーは `apps/api/src/school/daily/`）。画面: `apps/web/src/school/`（デイリーは `apps/web/src/school/daily/`）。
- 表は上流の `packages/db/src/schema` に足さず、`apps/api/src/school/**/schema.ts` に drizzle の定義を置く。SQL は `packages/db/migrations/NNNN_school_*.sql`。
- 学校の表には外部キーを付けない（`ON DELETE` を付けると上流の FK 掃除の許可リストを書き換えることになるため）。どの読み書きも `workspace_id` で絞る。
- 学校の画面用の口（`/api/school/daily`）は MCP に出さず、自前の小さな Hono アプリ（認証・workspace の middleware 込み）にまとめ、本体からは `app.all` 1 本で渡す。上流の operation 一覧・OpenAPI・その許可リストの試験に混ぜない（それらは上流の API の REST と MCP の揃いを守るためのもの）。エージェントにも使わせる学校の口（`/bot/scrum`・`get_scrum`/`scrum_write`。形と取り込み済みの記録との照合は [SCHOOL-SCRUM.md](SCHOOL-SCRUM.md)）は operation として登録する。
- 実名・メールアドレス・呼び名・Discord の ID は git に書かず、記録（D1）にだけ入れる。試験データは作り物だけ。

## 上流のファイルを書き換えた所

| ファイル | 何を | なぜ |
|---|---|---|
| `apps/api/src/index.ts` | `seedSchoolDefaults` の import と呼び出し | workspace を作るときに学校の既定値（見送りの Status・estimate_hours・size）を入れる |
| `apps/api/src/services/workspaces.ts` | `seedSchoolDefaults` の import と呼び出し | 同上（workspace 作成の経路） |
| `apps/api/src/index.ts` | `mountSchoolDaily` の import と `mountSchoolDaily(app)` の 1 行 | デイリーの API（`/api/school/daily`）を載せる |
| `apps/api/src/index.ts` | `schoolScrumRouter` の import、`/api/school/scrum` と `/api/school/scrum/*` の middleware と `/bot/*` の rate limit・認証、route 2 行 | 学校のスクラムの記録の口（flow・baseline・history を含む） |
| `apps/api/src/mcp/catalog.ts`・`apps/api/src/routes/mcp.ts`・`apps/api/src/openapi.ts` | `schoolTools`／`schoolScrumOperations` の import と 1 行 | MCP の `get_scrum`・`scrum_write` と OpenAPI |
| `apps/api/src/routes/mcp.ts` | MCP の説明文の「Projektor」を `BRAND_NAME` に置き換える 1 行 | MCP に Laminar と名乗らせる |
| `apps/api/src/test/openapi.test.ts` | REST の表に `GET/POST /bot/scrum` と `GET /bot/scrum/flow`・`/baseline`・`/history`、`POST /bot/scrum/prs` の行 | 口の別名を表に載せる |
| `apps/web/src/islands/issue-list/ListSection.tsx`・`MainContent.tsx`・`IssueListLayout.tsx` | ListSection に `epics`（あれば Epic → PBI → Task の木で並べる、`school/issues/tree.ts`）、IssueListLayout は SCRUM で絞ったときだけ渡す。木のときは残りのページを一度に読む（Task の PBI が後のページにあるため） | 学校の一覧で段が一目で分かるように（[SCHOOL-SCRUM.md](SCHOOL-SCRUM.md)「書き方の型」） |
| `apps/web/src/islands/IssueDetail.tsx`・`IssueDetailParts.tsx` | SCRUM の issue で、題の上に `SchoolTrail`（Epic › PBI）を親のバッジの代わりに、題の下に `StoryLead`、BodySection に `shownBody`（ストーリーを除いた本文）、PBI も子（Task）を並べる（`hasChildList`、ChildIssuesSection の `listed`） | 同上 |
| `apps/api/src/test/openapi.test.ts` | `GET /bot/scrum/styles` の行 | 書き方の型の口の別名 |
| `bundle-budget.json` | `IssueList.js` の基準を +1.0 KiB、最初に読む JS に `current-sprint.js`（0.5 KiB、IssueList と IssueDetail で分け合う）を足す | 学校の一覧の木と、issue の画面の学校の部品の分 |
| `apps/web/src/islands/SprintManager.tsx` | `SchoolSprintPanel`・`SchoolSprintList`・`visibleGoal` の import、`SprintManagerContent` の `schoolTop`（SCRUM では学校のパネルを一番上に）、SCRUM の一覧を `SchoolSprintList`（終わった Sprint を畳む）で包む分岐、SCRUM では上流のベロシティと「is currently active」を出さない条件、目標を `visibleGoal` で出す | 学校の Sprint の画面。取り込みの仮の目標文（未確定）を出さないため |
| `bundle-budget.json` | `worker.js` の予算 | 学校の口の分だけ Worker が大きくなった |
| `README.md` | 先頭に Laminar の説明 | fork であることと追従の決まり |
| `apps/api/src/test/migrations.ts` | `0085_school_daily.sql` の import と配列への 1 行 | 試験の D1 に学校の表を作る |
| `apps/web/src/pages/projects/view.astro` | `SchoolOverview` の import と `<SchoolOverview client:load … />` の 1 行 | 学校のプロジェクトを開いて最初に今・予定・ひとを見せる（他のプロジェクトでは何も出さない） |
| `apps/web/src/layouts/Base.astro` | サイドバーの `Daily` の 1 行、アイコンの型に `'daily'`、マイクのアイコンの SVG | サイドバーにデイリーの入口を 1 つ足す |
| `bundle-budget.json` | 最初に読む JS・CSS の基準に `DailyScrum.js` と `daily.css` を足す | 上流の CI の容量検査は、基準に無いファイルを失敗にする。上流と合わせるときに衝突したら、上流側を取ってからこの行を足し直す |
| `apps/web/src/islands/ProjectNav.tsx` | `LIST_PATHS` に `/overview`、All Projects の Overview タブと見出しの行き先を `/` から `/overview` に（`ALL_PROJECTS_OVERVIEW`）、`/overview` で Overview タブを選んだ形にする | All Projects で Overview を開くと、プロジェクト一覧（選ぶ画面）ではなく、見える全プロジェクトの合算を見せる |
| `apps/web/src/layouts/Base.astro` | サイドバーの `All Projects` の行き先を `/issues` から `/overview` に | 同上（All Projects の入口を合算の Overview にする） |
| `bundle-budget.json` | 最初に読む JS の基準に `Ring.js`・`AllProjectsOverview.js`・`ProjectFlowCharts.js`・`Backlog.js` を足す | 新しいファイル（`ProjectFlowCharts` は `/overview` が最初に読むので別の塊になった）。上流と合わせて衝突したら上流側を取ってからこの行を足し直す |
| `apps/web/src/islands/ProjectFlowCharts.tsx` | `projectId` に `null` を許し、`null` なら `GET /api/flow-metrics`（見える全プロジェクト）を読む | 合算の Overview の Throughput・Cumulative flow |

上流に無いファイル（足しただけ）: `apps/api/src/school/**`、`apps/web/src/school/**`、`apps/web/src/pages/daily.astro`、`apps/web/src/pages/review.astro`、`apps/web/src/pages/overview.astro`、`apps/web/src/pages/backlog.astro`、`packages/db/migrations/0085_school_daily.sql`、`deploy/laminar/**`、この文書。

デイリーを今のボードから切り替える手順（教室のマイク・管理簿の中継）は [SCHOOL-DAILY.md](SCHOOL-DAILY.md)。

## 学校の画面の置き場所

- 学校の口の権限: `apps/api/src/school/access.ts`。学校の記録は SCRUM プロジェクトの物として、上流の `assertProjectAccess` で読む・書くを確かめる（scrum の操作の `run`、daily と review の router の middleware）。上流のファイルは書き換えていない。
- レビュー用の画面: `apps/web/src/school/review/`（`/review` は今日の Sprint、`/review?sprint=<番号>` はその回。Sprint の画面の学校の欄の「レビュー用」、All Projects の Overview の「Review」から開く）。最初の 1 画面にスライドの始めと同じ物を、押さずに出す: 達成率の円（`Ring.tsx`。完了 SP ÷ 予定 SP、見送りは予定にも完了にも数えない）・残りのバーンダウン（`school/scrum/Burndown.tsx` の `remaining`。まだ来ていない日は線を引かない）・ベロシティ（過去の Sprint と並べる）・PBI を完了・進行中・未着手に分け、PBI の下に今やっている Task（今）と次の Task（次、着手可能）。数字は `model.ts` の `reviewTotals`（ボードと同じ決め方）と flow の `days`・`velocity` で、別の計算はしない。下にデモゴール（PBI 本文の見出しから）・残ったタスク・スライド用のコピー。ふりかえり（良かったこと・次に変えること）は別の道具でやるので画面からは外した（記録と口は残す）。反省・残ったタスクの理由は `apps/api/src/school/review/`（表 `school_review_notes`、`GET /api/school/review/notes?sprint=N`、`POST /api/school/review/notes {ops:[{op:"note", sprint, field, text, revision?}]}`。field は `good`・`change`・`reason:<Task の ref>`）。

- Backlog（リファインメント）: `apps/web/src/school/backlog/`（画面は `/backlog`。Sprint の画面の学校の欄と All Projects の Overview から開く）。今の Sprint に入っていない、閉じていない PBI を優先の順に、SP・サイズと 1 画面で。行をドラッグ（pointer のイベントなのでマウス・指・ペン）するか、行にフォーカスして Alt+↑／Alt+↓ で並べ替える（↑／↓ は行の移動）。並びは学校の記録の `rank` に `{op:"rank"}` で書き、一度並べるとその workspace の並びは Laminar の物になり、毎朝の同期の `order` で元に戻らない（[SCHOOL-SCRUM.md](SCHOOL-SCRUM.md) の「PBI の並び」。戻し方もそこ）。上流の Issues の Backlog の並び（画面の中だけで保存しない）は使っていない。
- All Projects の Overview: `apps/web/src/school/overview/`（画面は `/overview`）。見える全プロジェクトの合算。SCRUM が見える人には今の Sprint の達成率の円・バーンダウン・次の Task、全プロジェクトの In Progress、プロジェクトごとの数、全体の Flow。数字はどれも見る人の見えるプロジェクトだけを返す口（`/api/projects`・`/api/issues`・`/api/flow-metrics`）から取り、学校の記録は SCRUM が見えるときだけ読む。

## Wiki の直し（上流のファイルを書き換えた所）

日本語で使いやすくするための直し。上流と合わせるときに衝突したら、上流側を取ってから「何を」どおりに足し直す。

| ファイル | 何を | なぜ |
|---|---|---|
| `apps/api/src/services/sql.ts` | 語の判定を Unicode にし、CJK の語を前方一致で送る。`searchTerms`・`HAS_CJK` を出す | 日本語だけの検索語が捨てられ 0 件になっていた |
| `apps/api/src/services/wiki.ts` | CJK を含む検索は `wiki_pages` の LIKE で探す（`buildSearchWikiSubstringQuery`）。絞り込みを `searchWikiFilterSql` に分けた。木と一覧を `sort_order` → 題名の順にする（`wikiSiblingOrder`）。`sort_order` の書き込み | 語の途中に当たる検索、子ページの並び |
| `apps/api/src/services/wiki-frontmatter.ts`・`apps/api/src/schemas/wiki.ts`・`packages/db/src/schema/wiki.ts` | frontmatter の `order`（整数）と列 `sort_order` | 子ページの並び |
| `apps/api/src/services/wiki-links.ts` | 題名で見つからない `[[x]]` をスラッグで解決する | 日本語の題名のページをスラッグで書ける |
| `apps/api/src/operations/wiki.ts` | 作成の説明に `order` を足す | 同上（エージェントに知らせる） |
| `apps/web/src/utils/markdown.ts` | 画面でも `[[slug]]` を解決する | 同上 |
| `apps/web/src/islands/WikiPage.tsx` | スラッグ欄が空で題名からも作れないときは、スラッグを送らずサーバーに任せる | 日本語の題名で作成できなかった |
| `apps/api/src/test/migrations.ts`・`apps/api/src/test/wiki-frontmatter.test.ts` | `0086_laminar_wiki_sort_order.sql` の import と、meta の `sortOrder` | 試験を合わせる |

足しただけ: `packages/db/migrations/0086_laminar_wiki_sort_order.sql`、`apps/api/src/test/laminar-wiki.test.ts`。

## 画面の文の日本語（上流のファイルを書き換えた所）

上流に i18n の仕組みは無い。画面の「文」（説明・空の画面・エラー・確認・入力の補助）だけを日本語にし、「名前」（画面・指標・状態の名前、表の見出し、短いボタン）は英語のまま残す。言語の切り替えは無い。

- 辞書は `apps/web/src/laminar/ja.ts` の 1 か所。鍵は上流の英語の文そのもので、上流のファイルでは文を書き換えず、表示する所で `ja()` に通すだけにする。
- 上流が英語の文を変えると、その文は英語のまま出る（壊れない）。`apps/web/src/laminar/ja.test.ts` が、辞書の鍵が上流のソースから消えたことを知らせる。上流と合わせるときに衝突したら、上流側を取ってから下の表の `ja()` を足し直す。

| ファイル | 何を |
|---|---|
| `apps/web/src/islands/MetricHelp.tsx` | `ja` の import、i の説明（定義と式）と見出しの下の文を `ja()` に通す |
| `apps/web/src/islands/GlossaryHelp.tsx` | `ja` の import、ナビとタブの i の説明を `ja()` に通す |
| `apps/web/src/islands/MetricsDashboard.tsx` | `ja` の import、4 枚の数の上の文と、畳んだ欄の説明を `ja()` に通す |
| `bundle-budget.json` | 最初に読む JS の基準に `ja.js` を足す |
| `apps/web/src/islands/ui/EmptyState.tsx`・`apps/web/src/islands/metrics/flow-charts.tsx`（`EmptyChartState`） | 空の画面の題と説明を `ja()` に通す（この 2 つを使う画面は個別に直さない） |
| `apps/web/src/islands/` の `ConnectorManager`・`SprintManager`・`TokenManager`・`MyIssues`・`ProjectLanding`・`GroupManager`・`MetricsDashboard`・`charts/CodeHeatmap`・`FeedbackInbox`・`IssueDetailParts`・`WikiPage`・`issue-list/BacklogView`・`issue-list/ListSection` | `ja` の import、空の画面の文を `ja("…")` で包む（複数行の JSX の文は 1 本の文字列にした） |
| `apps/web/src/islands/` の `ProjectList`・`ConnectorManager`・`IssueDetail`・`IssueDetailParts`・`IssueList`・`issue-list/useCreateIssueModal`・`issue-list/useIssueMutations`・`MyIssues`・`ResourceLimits`・`TokenManager`・`FeedbackInbox`・`FeedbackSourceDetail`・`FeedbackSourceSettings`・`NewSourceModal`・`WikiPage`・`GroupManager`・`EpicList`・`ProjectLanding`・`ShareView`・`OfflineBanner`・`SprintManager` | エラー・確認・通知の文を `ja("…")` で包む。値を差し込む文（`Failed to load …: ${error}` など）は `jaf("… {error}", { error })` にする（文をつなぎ合わせず、日本語の側で値の位置を決める） |
| `apps/web/src/islands/ui/Field.tsx` | 入力欄の補助文（`help`）を `ja()` に通す |
| `apps/web/src/islands/` の `ConnectAgentGuide`・`ConnectorManager`・`IssueDetail`・`charts/CodeHeatmap`・`SprintManager`・`issue-list/SprintBannerSection`・`TokenManager`・`AccessPending`・`ResourceLimits`・`GroupManager`・`ProjectLanding`・`IssueDetailParts`・`MetricsDashboard`・`FeedbackInbox`・`FeedbackSourceSettings`・`NewSourceModal`・`WikiPage`・`issue-list/HeaderRow`・`issue-list/SearchResultsSection` | 設定・入力の補助・説明の文を `ja()`／`jaf()` に通す。`<code>` や `<strong>` を含む文は `jax("… {code} …", { code: <code>…</code> })` で部品ごと差し込む |
| `apps/web/src/pages/help.astro`・`apps/web/src/pages/settings/{tokens,resources,groups}.astro` | `ja` の import、ページの説明文を `ja()` に通す（Astro はビルドの時に日本語になる） |
| `apps/web/vitest.config.ts` | `setupFiles` に `./src/laminar/test-setup.ts` を足す。上流の試験は英語の文を確かめるので、試験の中では `ja()` を素通しにする（訳は `ja.test.ts` で確かめる） |

足しただけ: `apps/web/src/laminar/ja.ts`・`apps/web/src/laminar/ja.test.ts`・`apps/web/src/laminar/test-setup.ts`。

## タブを移っても loading を出さない（上流のファイルを書き換えた所）

上のタブ（Overview・Issues・Wiki・Sprints・Epics・Metrics・Feedback）とサイドバーの移動は Astro の ClientRouter の遷移で、そのたびに各 island が作り直され「Loading…」を出してから API を取り直していた。前に見せた物を島の外（モジュール）に保ち、戻ってきたら最初の描画でそれを出し、いつもの取り直しの答えで差し替える。上流と合わせるときに衝突したら、上流側を取ってから「何を」どおりに足し直す。

| ファイル | 何を | なぜ |
|---|---|---|
| `apps/web/src/utils/api-client.ts` | 書き込み（GET 以外。何も保存しない Daily の AI の下書き `POST /api/school/daily/ai` は除く）が成功したら `forgetRememberedState()` と保った答えを捨てる。`/auth/me` は 5 分、`/api/workspaces/:slug` は 30 秒、前の答えを返す | 書いた直後の画面に古い物を出さない。名前と権限をタブ毎に取り直さない |
| `apps/web/src/layouts/Base.astro` | `AccountMenu` に `transition:persist="account-menu"`。ブランドの `<script>` に `astro:before-swap` で `freshRenderIslands` を呼ぶ 2 行 | 右上のアイコンが毎回くるくるしない。入ってくるページの島のビルド時の「Loading…」を消し、島を作り直しで描かせる（hydrate のずれを出さない） |
| `apps/web/src/pages/**/*.astro`（`<ProjectNav` がある 11 ページ） | `transition:persist="project-nav" transition:persist-props` | タブの帯を作り直さない。props が変わると Astro が島を hydrate し直し、Preact の木が重なって古い effect がタブ名を書き戻すので、props は写させない |
| `apps/web/src/islands/ProjectNav.tsx` | 選んだタブとプロジェクトを `astro:page-load` のたびに読み直す。タブ名（`pageLabel`）は `astro:before-swap` で入ってくるページの島の props から読む | 持ち越すようにしたので |
| `apps/web/src/lib/project-context.ts` | `settledProjectId()` を足す | 保った物を、URL の示すプロジェクトの物だけにする |
| `apps/web/src/islands/issue-list/useIssueLookups.ts`・`useIssueListData.ts`・`useIssueFetching.ts` | 一覧・プロジェクト・種類・状態・Sprint・Epic を `useRememberedState` に。SCRUM の「今の Sprint」を Sprint が分かった描画で解く | Issues に戻ったとき、最初の描画で一覧を出す |
| `apps/web/src/islands/ProjectLanding.tsx`・`SprintManager.tsx`・`EpicList.tsx`・`MetricsDashboard.tsx`・`FeedbackInbox.tsx`・`WikiPage.tsx`・`MyIssues.tsx`・`ProjectList.tsx` | 取った物を `useRememberedState` に。見せている物があるときは取り直しで「Loading…」に戻さない | 同上（各タブとサイドバー） |
| `bundle-budget.json` | 最初に読む JS の基準に `fresh-islands.js`（0.25 KiB）を足す | 新しいファイル。上流と合わせて衝突したら上流側を取ってからこの行を足し直す |

学校の島（`SchoolOverview`・`SchoolSprintPanel`・`DailyScrum`）も同じ形にした。足しただけ: `apps/web/src/lib/remembered-state.ts`、`apps/web/src/utils/fresh-islands.ts`、それぞれの試験、`apps/web/src/laminar/tab-revisit.test.tsx`。

## Epics をその場で開く（上流のファイルを書き換えた所）

/epics で Epic の行を押すとその場で開き、中の PBI が並ぶ。PBI を開くとストーリーと残りの本文（デモ手順）と子の Task、Task を開くと本文（完了条件）。手本は今のボードの PBI の画面（ideaboost-whiteboard の #pbi）。Epic の下の issue は本文ごと 1 度に読む（`excludeTypeIds=<epic>&includeBody=1`、プロジェクトで絞る）ので、開くたびには取りに行かない。開いた行は `useRememberedState`（`epics:open:<プロジェクト>`）でタブを移っても残る。行の右の `DEMO-2` のような番号が今までの詳細の画面へのリンク。上流と合わせるときに衝突したら、上流側を取ってから「何を」どおりに足し直す。

| ファイル | 何を | なぜ |
|---|---|---|
| `apps/web/src/islands/EpicList.tsx` | 見出しに `Expand all`／`Collapse all`、表に `SP` の列と列の幅（`table-fixed`）、`EpicRow` の題を `TitleCell`（開閉・状態の丸・番号のリンク）に、Children を進みのバーと done/all に（子を読む前はサーバーの rollup）、開いた Epic の下に `ChildRows` | Epic → PBI → Task を画面を移らずに見る |
| `bundle-budget.json` | `EpicList.js` の基準を 3.95 → 6.16 KiB、最初に読む JS に `story.js`（0.5 KiB、Epics と issue の画面で分け合う）を足す | 開閉の部品と本文の表示の分。上流と合わせて衝突したら上流側を取ってからこの行を足し直す |

足しただけ: `apps/web/src/laminar/epic-tree.tsx`・`epic-tree.test.tsx`。スマホの幅の一覧（カード）は前のまま。

## 上流の workflow を fork で止めている所

上流のリリース・配布・文書サイトの workflow は、fork では要らず、動くと失敗する（上流の環境や権限を前提にしている）。消さずに、job に `if: github.repository == 'TAJD/projektor'` を付けて動かなくしている。上流と合わせるときに衝突したら、上流側を取ってからこの条件を足し直す。

| ファイル | 止めている job |
|---|---|
| `.github/workflows/docs.yml` | `build`（`deploy` は `needs` で一緒に止まる） |
| `.github/workflows/release-prepare.yml` | `prepare` |
| `.github/workflows/release-tag.yml` | `tag`（元の条件に足した） |
| `.github/workflows/release.yml` | `ci`（`release` は `needs` で一緒に止まる） |

`ci.yml` は PR の検査としてそのまま使う。fork だけの workflow は `.github/workflows/deploy-laminar.yml`（足しただけ）。

## 上流の表に付けた trigger
`apps/api/src/school/scrum/events.ts` は、上流の `issues` と `custom_field_values` に AFTER trigger（`school_ev_*`）を付ける。書くのは `school_events` だけで、上流の表の値は変えない。SCRUM プロジェクトの issue だけが対象。上流の migration が `issues` を作り直して trigger が消えても、次の要求で付け直す（`CREATE TRIGGER IF NOT EXISTS`）。
