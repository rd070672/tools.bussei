# Tools

公開先 https://tools.bussei.jp/

リポジトリ rd070672/tools.bussei

## 磁性薄膜の計算

- [反磁場係数](https://tools.bussei.jp/tools/demag) では直方体・楕円体の全長と飽和磁化を入力します。SIの体積平均です。
- [マイクロ磁気シミュレーション](https://tools.bussei.jp/tools/micromagnetics) では形状と材料定数を決めて「計算開始」を押します。計算後に時刻を選んで磁化分布を保存できます。条件を変更する前に必要な結果を保存してください。
- 計算は `.vitepress/theme/tools/magnetics.mjs`、ワーカーは `magnet.worker.mjs`、解説は `src/tool-demag.md` と `src/tool-micromagnetics.md` にあります。`node --test tests/magnetics.test.mjs` で既知解、体積平均、時間刻み依存を検証します。

## 結晶化速度の解析

[結晶化速度の解析](https://tools.bussei.jp/tools/kinetics) で昇温測定（Kissinger）または等温測定（JMAK）を選び、2列の測定値を入力します。単位と除外点を確認してから、回帰結果と残差をCSVで保存します。

解説は `src/tool-kinetics.md`、画面と計算は `.vitepress/theme/tools/Kinetics.vue` と `kinetics.mjs` にあります。変更後は `node --test tests/kinetics.test.mjs` で既知の活性化エネルギーとAvrami指数を再現できるか確認します。

ローカルフォルダ tools-bussei

## ツールの追加

- src/tool-ID.md と .vitepress/theme/tools/ の Vue コンポーネントおよび計算モジュールを追加し、menu.mjs の該当分野に名前、要約と /tools/ID を登録します。旧パスを維持し、/ と /tools/ のどちらからも一覧を利用できます。
- 原理、単位、適用条件、出典を明記し、.vitepress/theme/connections.json に Notes の対応ページを登録します。公開データとライセンスは src/public/tools/ にあります。
- tests/ に既知解、単位換算、境界条件を追加し、`.\test` で確認してください。`.\up --check` は変更の一覧だけを表示します。`.\up` はローカルテストを行わず送信します。GitHub Actions では公開前にテストを実行します。

## AI との連携

二元系状態図、表皮深さ、混合エンタルピーの各ページから、AI の計算状態図、軟磁性薄帯、非晶質合金のデータに移動できます。リンクは .vitepress/theme/connections.json で管理します。件数は一覧データから自動的に集計します。操作のヒントは ToolGuide.vue に追加してください。

## 分野と表示順の変更

一覧とヘッダーの「分野別ツール」は、`menu.mjs` の `groups` と各 `items` の記載順に並びます。磁性・電磁気、X線分光・光電子分光、結晶構造・回折、薄膜・界面、元素・組成・熱力学、材料シミュレーションの6分野です。各ツールの末尾では、同じ分野の他のツールを先に表示します。

並べ替えるときは項目の `link` を維持し、`tests/material-tools.test.mjs` の「Tools の順序と分野」も更新してください。

## 計算例・演習の修正

例えば [FMR](src/tool-fmr.md) の場合、`<Fmr>` と `</Fmr>` の間で原理や演習の Markdown を編集します。入力条件と単位、読み取る値、比較用の基準値を併記してください。線幅の傾き 0.5 mT/GHz と磁気回転比 28 GHz/T なら、ダンピング定数の基準値は 0.007 です。

画面と計算処理は `.vitepress/theme/tools/Fmr.vue` とその参照先、一覧の表示名と検索用の要約は `.vitepress/theme/tools/menu.mjs` で管理します。計算を変更する場合は対応するテストも更新します。ポータルには先頭3分野の各先頭ツールが表示されます。

`npm.cmd run docs:dev` で実際の入力・表示を確認後に Ctrl+C で停止し、`.\up` を実行します。親フォルダでは `.\bussei\up-all --check` と `.\bussei\up-all` で5サイトをまとめて確認・送信できます。

背景と共有画像は `src/public/images/top26.png` です。未配置の間は従来の背景が表示されます。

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

## 原子配置・逆格子・層状物質

- /tools/trajectory では、3例のほか固定直方体セルのXYZまたはLAMMPS dumpを読み込めます。座標はブラウザ内で処理します。解析と入出力は .vitepress/theme/tools/trajectory.mjs にまとめています。
- /tools/brillouin の代表経路は brillouin.mjs の lattices に定義しています。多面体の計算は polytope.mjs を共用します。
- /tools/layered は JARVIS-DFT と MC2D の二次元材料を出典別に切り替えます。MC2D の構造最適化済み単層は `python scripts/mc2d.py` で更新できます。異なる出典間で ID や化学式を統合しないでください。JARVIS-DFT は次の手順で更新します。リポジトリ直下で `python scripts/layered.py` を実行すると、出典・ハッシュを固定した公開版から抽出し直します。版を変えるときはライセンス、出典、欠測件数と tests/structure.test.mjs も確認してください。
- /tools/micromagnetics は1層で長辺32・64セルのプリセットを備え、細かいメッシュではゼロ埋めFFTで反磁場を計算します。回帰試験は `node --test tests/structure.test.mjs tests/magnetics.test.mjs` で実行できます。

## 凝固と磁化の計算例

- `/tools/phase-field` では合金を選んで計算開始を押し、表示ステップを変えると3枚の図が連動します。各図のPNGと、表示中の数値分布および時系列のCSVを保存できます。PNGの保存時には数値の対応範囲も記録してください。
- 定数と時間積分は `.vitepress/theme/tools/solidification.mjs`、バックグラウンド計算は `solidification.worker.mjs`、表示は `PhaseField.vue` にあります。プリセットの追加時は引用表の濃度基準、物性値と教材用の設定値を明記し、保存則を `node --test tests/solidification.test.mjs` で確認してください。
- `/tools/micromagnetics` の初期値はパーマロイ相当の楕円、初期磁化は3次元のランダム配向です。同じ乱数種で初期磁化を再現できます。形状・外場を固定した渦との比較や従来の円盤例も選べます。

## 不規則合金の原子配置とSQS探索

- `/tools/sqs` で結晶格子・繰り返し数・組成比を指定します。探索後に初期配置または最良配置を選び、POSCAR とペア統計 CSV を保存できます。ATAT 用の rndstr.in は母格子と実際の組成のみを含みます。
- `.vitepress/theme/tools/sqs.mjs` の presets に例、lattices に分率座標、configuration に格子ベクトルを定義しています。新しい格子では各サイトの殻の距離と配位数が等しいことを確認してください。表示は Sqs.vue、探索は sqs.worker.mjs で行います。
- `node --test tests/sqs.test.mjs` で既知の配位数、B2 の規則度、ペア数の差分更新、再現性、構造の再読込を確認します。

ツールの出典は各 tool-*.md の説明内で、文献・表の名称とリンクを記載します。外部資料が2件までは操作案内の直下に表示し、3件以上は本文の番号と末尾の一覧を自動生成します。自サイトや CC ライセンスへのリンクは番号の対象外です。

SQS の「スーパーセルの作成と保存」では、表示中の配置または別の CIF・POSCAR を読み込み、3方向の倍率と出力形式を指定します。単位胞の反復と CIF・POSCAR の入出力は、結晶構造ビューアの `src/public/tools/crystal/` の実装を共有します。倍率を上げても探索対象の原子数は増えません。探索時に大きなセルを使う場合は結晶構造の反復数を変えてください。
