# Tools

公開先 https://tools.bussei.jp/

リポジトリ rd070672/tools.bussei

ローカルフォルダ tools-bussei

## ツールの追加

- src/tool-ID.md と .vitepress/theme/tools/ の Vue コンポーネントおよび計算モジュールを追加し、menu.mjs の該当分野に名前、要約と /tools/ID を登録します。旧パスを維持し、/ と /tools/ のどちらからも一覧を利用できます。
- 原理、単位、適用条件、出典を明記し、.vitepress/theme/connections.json に Notes の対応ページを登録します。公開データとライセンスは src/public/tools/ にあります。
- tests/ に既知解、単位換算、境界条件を追加し、`node --test tests/*.test.mjs` で確認してください。`.\up` はテスト後に送信します。

## ビルドと公開

Node.js 24 と npm を使用します。PowerShell で以下を実行します。

    npm.cmd ci
    npm.cmd run docs:dev
    npm.cmd run docs:build
    npm.cmd run docs:preview

開発サーバーの停止は Ctrl+C です。公開前に git status で対象を確認し、リポジトリ直下で .\up を実行します。main への通常の push で GitHub Actions が起動します。Actions の Deploy と公開 URL を確認してください。失敗時にはログから原因を確認し、修正して再送します。GitHub Pages の Source は GitHub Actions、Custom domain は tools.bussei.jp です。

## 共通設定

.vitepress/theme の Bussei.vue と brand.css が共通部分、accent.css がサイト固有色、connections.json が関連リンクです。公開時に .vitepress/digest.mjs がポータル用の新着・主要項目を生成します。
計測・広告を追加する前に既存のタグと GTM の配信設定を確認してください。認証情報や個人用の記録はコミットしないでください。
