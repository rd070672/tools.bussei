# Tools

公開先 https://tools.bussei.jp/

## XAFS シミュレーション（FEFF10）

- [FEFF10](/tools/feff) は計算済みのスペクトルと各散乱経路を端末で解析します。新規計算は FEFF10 の逐次実行版と Python 3.9 以降を使います。画面は `.vitepress/theme/tools/feff/`、実行ファイルは `src/public/tools/feff/feff-local.py` です。
- 計算例は `node scripts/feff-examples.mjs` で `.cache/feff-examples/` に入力を生成します。fe.zip、fgt.zip、gst.zip をそれぞれ `python src/public/tools/feff/feff-local.py .cache/feff-examples/fe.zip` のように実行してください。既存の結果 ZIP は別の場所に保存してから実行します。
- `node scripts/feff-examples.mjs --collect` で入力条件・SCF 収束を照合して結果を配置し、`node --test tests/feff.test.mjs` で全サイトの経路和を確認します。FEFF の振幅フィルターを通過した経路は chi.dat のヘッダーに記録されています。

## 有限要素法（FEM）

- `/tools/fem` は三角形一次要素による平面応力の引張、等方硬化塑性、開口型き裂の直線進展、定常・非定常伝熱、静電場・静磁場を扱います。結果を保存すると、節点と要素の CSV、分布・断面の PNG、条件の JSON、増分計算では全ステップの履歴も取得できます。
- 解説は `src/tool-fem.md`、画面・ワーカー・計算は `.vitepress/theme/tools/fem/` にあります。`node --test tests/fem.test.mjs` で一様引張、塑性履歴、き裂の進展判定、伝熱・電磁場の既知解を確認します。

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

Node.js 24 と npm を使用します。初回は PowerShell で `npm.cmd ci` を実行します。編集中の確認には `npm.cmd run docs:dev` を使います。

ツールや記事を変更した後の動作確認には、次の共通コマンドを使います。

    npm.cmd run check:build
    npm.cmd run check:preview

確認用サイトは毎回 `.cache/preview/` に作り直します。前回のファイルは自動で消えるので、保存したい画像や検証データはこのフォルダの外に置いてください。ビルドは一度に1つずつ実行し、完了後にプレビューを開きます。サーバーの停止は Ctrl+C です。

公開用の `npm.cmd run docs:build` と `npm.cmd run docs:preview` は従来どおり `.vitepress/dist/` を使います。公開前に git status で対象を確認し、リポジトリ直下で .\up を実行します。main への通常の push で GitHub Actions が起動します。Actions の Deploy と公開 URL を確認してください。失敗時にはログから原因を確認し、修正して再送します。GitHub Pages の Source は GitHub Actions、Custom domain は tools.bussei.jp です。

## 共通設定

.vitepress/theme の Bussei.vue と brand.css が共通部分、accent.css がサイト固有色、connections.json が関連リンクです。公開時に .vitepress/digest.mjs がポータル用の新着・主要項目を生成します。
計測・広告を追加する前に既存のタグと GTM の配信設定を確認してください。認証情報や個人用の記録はコミットしないでください。

## 原子配置・逆格子

- /tools/md はブラウザ内で古典分子動力学を計算します。計算とプリセットは .vitepress/theme/tools/md/ にあります。旧 /tools/trajectory は軌跡解析に転送します。固定直方体セルのXYZ・LAMMPS dumpの解析は .vitepress/theme/tools/trajectory.mjs で行います。
- /tools/brillouin の代表経路は brillouin.mjs の lattices に定義しています。多面体の計算は polytope.mjs を共用します。
- /tools/micromagnetics は1層で長辺32・64セルのプリセットを備え、細かいメッシュではゼロ埋めFFTで反磁場を計算します。回帰試験は `node --test tests/structure.test.mjs tests/magnetics.test.mjs` で実行できます。

## 凝固と磁化の計算例

- `/tools/phase-field` では合金を選んで計算開始を押し、表示ステップを変えると3枚の図が連動します。各図のPNGと、表示中の数値分布および時系列のCSVを保存できます。PNGの保存時には数値の対応範囲も記録してください。
- 定数と時間積分は `.vitepress/theme/tools/solidification.mjs`、バックグラウンド計算は `solidification.worker.mjs`、表示は `PhaseField.vue` にあります。プリセットの追加時は引用表の濃度基準、物性値と教材用の設定値を明記し、保存則を `node --test tests/solidification.test.mjs` で確認してください。
- `/tools/micromagnetics` の初期値はパーマロイ相当の楕円、初期磁化は3次元のランダム配向です。同じシード値で初期磁化を再現できます。形状・外場を固定した渦との比較や従来の円盤例も選べます。

## 二元合金の原子配置と短範囲規則度

- `/tools/alloy-order` で二元素と B の at.%、格子と反復数を指定します。5配置から選ぶか、目標 α を指定して1配置を探し、表示中の結果を CIF・POSCAR で保存できます。
- `.vitepress/theme/tools/binary-sqs.mjs` に初期条件と第1近接の探索を定義しています。格子やペア数の計算は sqs.mjs、表示は Sqs.vue、ワーカーは sqs.worker.mjs です。
- `node --test tests/sqs.test.mjs` で配位数・既知の α・組成の保存・再現性を確認します。

ツールの出典は各 tool-*.md の説明内で、文献・表の名称とリンクを記載します。外部資料が2件までは操作案内の直下に表示し、3件以上は本文の番号と末尾の一覧を自動生成します。自サイトや CC ライセンスへのリンクは番号の対象外です。

SQS の「スーパーセルの作成と保存」では、表示中の配置または別の CIF・POSCAR を読み込み、3方向の倍率と出力形式を指定します。単位胞の反復と CIF・POSCAR の入出力は、結晶構造ビューアの `src/public/tools/crystal/` の実装を共有します。倍率を上げても探索対象の原子数は増えません。探索時に大きなセルを使う場合は結晶構造の反復数を変えてください。

## JARVIS 計算構造

src/public/tools/crystal/jarvis.json は K. Choudhary, JARVIS-DFT 3D v11（https://doi.org/10.6084/m9.figshare.6815699.v11 、CC BY 4.0）から抽出した計算セルの格子と分率座標です。AI リポジトリで `python scripts/extend_properties.py CACHE --tools ../tools-bussei` を実行して更新します。表示とファイル出力には P1 の全座標を使用します。結晶構造、粉末 XRD、電子回折・TEM で ?jid=JVASP-54 のように指定できます。
