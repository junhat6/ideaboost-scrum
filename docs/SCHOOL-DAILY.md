# デイリーを今のボードと Laminar の両方で使う

教室のマイクと管理簿の中継は、今のボードの物はそのまま動かし、Laminar 向けをもう 1 つずつ足して並べて動かす（2026-12-14 オーナー「Laminar でも管理簿へ入れる・教室のマイクを使いたい」）。載せ替えが済むまで今のボードも使うので、付け替えはしない。

1. 教室のマイク
   - Access: 今のボードと同じ service token（`ideaboost-classroom-mic`）の再利用できるポリシーを、Laminar の Access アプリ `ideaboost-scrum` にも付ける。その client ID を `wrangler secret put SCHOOL_MIC_CLIENT_ID --name ideaboost-scrum` で入れる（値は画面・ログに出さない）。
   - nix-server: `ideaboost-classroom-mic.service` はそのまま。Laminar 向けに `laminar-classroom-mic.service`（同じ `classroom-mic.mjs`、同じ env に `IDEABOOST_ORIGIN=https://laminar.junhat6.com` と `PAUSE_MEETING_LOGGER=0` を上書き）を足す。録音（meeting-logger）は止めない。PipeWire は同じマイクを複数で読める。
   - 進行役の画面が「始める」を押したときだけ、その画面のボードの側のマイクが聞き取る。デイリーの画面の時計の横の点が「聞き取り中」になれば使えている。
2. 管理簿の中継
   - Access: `laminar.junhat6.com/relay/daily-sheet` だけを通す Bypass のアプリ `laminar-daily-sheet-relay`（合言葉 `DAILY_SHEET_RELAY_SECRET` で守る。ほかのパスは今までどおり）。
   - mini: `com.junhat6.ideaboost-daily-sheet` はそのまま。Laminar 向けに `com.junhat6.laminar-daily-sheet`（同じ `relay.mjs`、`DAILY_SHEET_CONFIG=~/.config/ideaboost-daily-sheet/laminar.json`。中身は `relayUrl` だけが違う）を足す。合言葉は同じ。
   - `printf 1 | wrangler secret put DAILY_SHEET_ON --name ideaboost-scrum` で、終わった画面に「管理簿へ入れる」を出す。
3. 止め方: Laminar 向けの 2 つを `systemctl --user disable --now laminar-classroom-mic` と `launchctl bootout gui/$(id -u)/com.junhat6.laminar-daily-sheet` で止め、`wrangler secret delete DAILY_SHEET_ON --name ideaboost-scrum` でボタンを消す。今のボードの側には何も残らない。
