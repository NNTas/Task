# DayStack

Windows向け開発版（Next.js Pages Router + Tauri 2）。開発の正本は `local-tauri` ブランチです。

## 起動

通常権限のPowerShellで実行してください。

```powershell
git switch local-tauri
git pull --ff-only origin local-tauri
npm ci
npm run tauri dev
```

初回のセットアップには Node.js、Git、Rust、Windows用C++ビルドツールが必要です。
開発中のNext.jsはポート3001を使用します。別の `npm run dev` を同時に起動しないでください。
終了時はウィンドウを閉じ、起動したPowerShellで開発コマンドが終了したことを確認してください。残っていれば Ctrl+C を押してください。

## 開発中の自動更新

`npm run tauri dev` で起動している間だけ、30秒ごとに `origin/local-tauri` を確認します。

- 対象は NNTas/Task の local-tauri、変更されていない作業ツリー、fast-forwardできる履歴のみです。
- ページ、UI、ライブラリ、スタイル等の許可されたフロントエンドファイルのみ自動反映します。
- 依存関係、Rust、起動スクリプト、設定ファイルを含む更新は手動で取り込みます。
- ローカル編集や未追跡ファイル、履歴の分岐があれば停止せず更新だけを保留します。
- 変更は上書き・強制リセットせず、Gitのfast-forward mergeで取り込みます。
- 更新の反映にはNext.jsのFast Refreshを使用します。変更によっては画面の再読み込みやタイマー状態のリセットが起きます。
- 自動更新は任意で、`$env:TODO_AUTO_UPDATE = "0"` を起動前に設定するとそのPowerShellで無効にできます。再有効化は `Remove-Item Env:TODO_AUTO_UPDATE`。
- ログは起動したPowerShellに表示されます。自動起動や常駐サービスの登録は行いません。

手動更新が必要な場合はアプリと開発コマンドを終了し、`git pull --ff-only origin local-tauri` を実行してください。依存関係が変更された場合は `npm ci` を実行し、再起動します。

## 構成

- `pages/index.tsx`: タスク、タイマー、カレンダー、監視モードの状態管理と画面
- `components/task-card.tsx`: タスクカード
- `lib/todo-utils.ts`: タスク型、並び替え、日時表示の共通処理
- `lib/desktop-window.ts`: TauriウィンドウAPIの接続
- `scripts/dev-server.mjs`: 開発サーバー起動・更新チェック
- `scripts/dev-sync.mjs`: Git更新条件とfast-forward処理
- `src-tauri/`: デスクトップアプリ設定・Rustコード

タスクと設定の保存方式は従来どおりブラウザ/WebViewのlocalStorageです。

## 自動更新のテスト

```powershell
npm run test:sync
```

## タイマーの別窓

タスクバーの「タイマー」またはフリータイマーの「別窓に移動」で、独立したTauriウィンドウを開けます。タイマーの状態・計時はメイン画面で一元管理し、別窓からの操作はイベントで転送します。別窓を閉じるか「元に戻す」を押すとメイン画面のタイマーに戻ります。メイン画面を終了すると別窓も終了します。現在はWindowsアプリで利用できます。

## デイスケジュール

「スケジュール設定」で複数の24時間スケジュールを保存できます。時間帯は分単位で指定し、日付をまたぐ予定は同一日の0時前後に分けて描画します（曜日ごとの前日予定引継ぎは今後の条件拡張）。空白時間も許容します。重複は保存不可です。曜日が一致するものをリスト上から優先し、未指定のものを予備として使用します。「スケジュール表示」で手動切替も可能です。保存は従来のタスクとは別のlocalStorageキーに行います。別窓はメイン画面の保存済み設定と同期し、Windowsのウィンドウ全体の透明度を20〜100%で変更できます。

スケジュールロジックのテスト（Node.js 22.6以降）： `node --experimental-strip-types --test tests/day-schedule.test.mjs`
