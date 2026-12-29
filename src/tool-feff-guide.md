---
title: FEFF10 の導入方法と XAFS の計算原理
description: Windows、macOS、Linux で FEFF10 を準備し、ブラウザから吸収スペクトルを計算する手順。XANES・EXAFS・散乱経路とフーリエ変換の読み方を解説します。
sidebar: false
aside: false
---

<script setup>
import {onMounted,onBeforeUnmount,ref} from 'vue'
const page=ref(null)
function reveal(){
 const el=document.getElementById(location.hash.slice(1))
 if(!el||!page.value?.contains(el))return
 if(el.tagName==='DETAILS')el.open=true
 requestAnimationFrame(()=>el.scrollIntoView({block:'start'}))
}
function expand(open){page.value.querySelectorAll('details').forEach(el=>{el.open=open})}
onMounted(()=>{reveal();window.addEventListener('hashchange',reveal)})
onBeforeUnmount(()=>window.removeEventListener('hashchange',reveal))
</script>

<div ref="page" class="feff-manual">

# FEFF10 の導入方法と XAFS の計算原理

**計算例の解析はブラウザだけで始められます。** [XAFS シミュレーション](/tools/feff) で bcc Fe、Fe₃GaTe₂、fcc GST225 を選び、散乱経路を切り替えてみてください。計算済みの結果 ZIP もそのまま開けます。

**任意の構造を新しく計算する方**は、ブラウザと同じ PC に FEFF10 と Python を用意します。計算はその PC の CPU で実行し、サイトには構造やスペクトルを送信しません。

<div class="routes">
<a href="/tools/feff">XAFS 計算画面へ →</a>
<a href="/tools/feff/feff-local.py" download="feff-local.py">起動用 Python ファイル ↓</a>
</div>

<div class="shortcuts">
<a href="#windows">Windows</a><a href="#macos">macOS</a><a href="#linux">Linux</a><a href="#connect">接続</a><a href="#offline">ZIP 方式</a><a href="#theory">原理</a>
</div>

<div class="toggles"><button @click="expand(true)">すべて開く</button><button @click="expand(false)">すべて閉じる</button></div>

## 1. 公式版の準備

1. [FEFF10 公式サイト](https://times-software.github.io/feff10/) の **FEFF10 Registration Page** から登録し、配布用パスワードを取得します。[公式リリース](https://github.com/times-software/feff10/releases/latest) の **Assets** で OS に合うファイルを選んでください。以下は v10.0.0 の手順です。
2. [Python 公式配布](https://www.python.org/downloads/) などから Python 3.9 以上のサポート中の版を用意します。既存の Python 環境も使えます。追加の Python パッケージは不要です。
3. 上のボタンから `feff-local.py` を保存します。以下では、ダウンロードフォルダーに保存したものとします。保存先が違う場合はそのフォルダーで実行してください。

公式配布に含まれる JFEFF のインストーラーと GUI には Java が必要です。このサイトはインストールされた逐次版の FEFF10 モジュールを直接呼び出します。詳細は [公式インストール説明書（PDF）](https://github.com/times-software/feff10/releases/download/v10.0.0/jfeff_feff10_installation_instructions.pdf) を参照してください。

<details id="windows">
<summary>Windows　PowerShell で起動する</summary>

1. [Java](https://www.java.com/ja/download/) を確認し、公式 Assets の `jfeffv9.7.1_feffv10.0.0_win_install.exe` を実行します。
2. インストール先の `JFEFF_FEFF10\feff10\bin` に `rdinp.exe`、`pot.exe`、`fms.exe`、`ff2x.exe` などがあることを確認します。`MPI` フォルダーは選びません。
3. **エクスプローラー**で `feff-local.py` を保存したフォルダーを開きます。上部のアドレスバーをクリックし、`powershell` と入力して Enter を押します。
4. **開いた PowerShell** に次の1行を貼り付け、Enter を押します。

```powershell
py -3 .\feff-local.py --check
```

5. **OK: 18 modules** と表示されたら、同じ PowerShell に次の1行を貼り付け、Enter を押します。

```powershell
py -3 .\feff-local.py
```

**Local key** が表示されたら PowerShell を開いたまま、[接続手順の3番](#connect)に進みます。

`py` が見つからない場合は、`python` が使える環境で上の2行の `py -3` を `python` に置き換えます。Anaconda・Miniconda をお使いの方は、Anaconda Prompt で Python 環境を有効にし、`feff-local.py` の保存先に移動して実行してください。

既定の参照先は `C:\Program Files (x86)\JFEFF_FEFF10\feff10\bin` です。別の場所にインストールした場合のみ、次の例のパスを実際の場所に置き換え、PowerShell で実行してください。

```powershell
$env:FEFF10_BIN = "D:\JFEFF_FEFF10\feff10\bin"
```

設定後、同じ PowerShell で手順4から再開してください。

</details>

<details id="macos">
<summary>macOS　Intel Mac と Apple シリコン</summary>

1. 公式説明書は配布版のインストールに [JDK 8 の macOS x64 版](https://www.oracle.com/java/technologies/javase/javase-jdk8-downloads.html) を指定しています。Apple シリコンでは Intel 用プログラムの実行に [Rosetta](https://support.apple.com/ja-jp/102527) が必要な場合があります。利用中の macOS での対応を確認してください。
2. Assets の `jfeffv9.7.1_feffv10.0.0_osx_install.tgz` を保存し、ターミナルで展開します。すでに展開済みの場合はスキップしてください。

```bash
cd "$HOME/Downloads"
tar -xzf jfeffv9.7.1_feffv10.0.0_osx_install.tgz
find . -name jfeff_installer.sh -print
```

3. 表示された `jfeff_installer.sh` があるフォルダーでターミナルを開き、`./jfeff_installer.sh` を実行します。OS が実行を制限する場合は、配布元と対応状況を確認してください。
4. **ターミナル**（⌘＋スペースで「ターミナル」を検索）に次のコマンドを1行ずつ入力し、その都度 Return を押します。最初の行で `feff-local.py` の保存先に移動します。

```bash
cd "$HOME/Downloads"
python3 --version
python3 feff-local.py --check
```

FEFF10 のモジュールが見つからない場合だけ、Finder でインストールしたアプリの「パッケージの内容を表示」を選び、`Contents/Resources/JFEFF/feff10/mac` に `rdinp` があることを確認します。例としてアプリを「アプリケーション」に置いた場合、以下のように明示できます。アプリ名と場所は実際のものに合わせます。

```bash
export FEFF10_BIN="/Applications/jfeff10.app/Contents/Resources/JFEFF/feff10/mac"
python3 feff-local.py --check
```

**OK: 18 modules** と表示されたら、同じ端末で `python3 feff-local.py` を実行し、端末を開いたままにします。

[接続テストへ](#connect)

</details>

<details id="linux">
<summary>Linux　端末で配布版を導入する</summary>

1. [Java](https://www.java.com/en/download/) と Python 3 を確認します。Assets の `jfeff_feff10.0.0_linux_install.tgz` を保存し、端末で展開します。

```bash
cd "$HOME/Downloads"
java -version
python3 --version
tar -xzf jfeff_feff10.0.0_linux_install.tgz
find . -name jfeff_installer.run -print
```

2. 表示された `jfeff_installer.run` のあるフォルダーで端末を開き、`./jfeff_installer.run` を実行します。インストーラーの案内に従います。
3. **端末**に次のコマンドを1行ずつ入力し、その都度 Enter を押します。1行目は `feff-local.py` の保存先、2行目は FEFF10 のモジュールの場所に合わせてください。

```bash
cd "$HOME/Downloads"
export FEFF10_BIN="$HOME/JFEFF_FEFF10/feff10/linux"
python3 feff-local.py --check
```

**OK: 18 modules** と表示されたら、同じ端末で `python3 feff-local.py` を実行し、端末を開いたままにします。

各ファイルがあるのに起動できない場合は、実行権限、CPU アーキテクチャ、共有ライブラリのエラーを確認します。手元のブラウザと別の計算機で実行する場合は [ZIP 方式](#offline) を使います。

[接続テストへ](#connect)

</details>

## 2. 接続と動作確認

<details id="connect" open>
<summary>ブラウザから接続し、最初の計算を試す</summary>

**端末に `Local key:` が表示されている方は、手順3へ進んでください。**

1. **PC の端末で確認**　[Windows](#windows)・[macOS](#macos)・[Linux](#linux) の手順で `feff-local.py` の保存先を開き、次の「確認」欄のコマンドを入力します。`--check` も含めて1行すべてを入力して Enter を押します。

| 入力する場所 | 確認 | 起動 |
| --- | --- | --- |
| Windows の PowerShell | `py -3 .\feff-local.py --check` | `py -3 .\feff-local.py` |
| macOS のターミナル・Linux の端末 | `python3 feff-local.py --check` | `python3 feff-local.py` |

2. **同じ端末で起動**　`OK: 18 modules` が表示されたら、必要なファイルが揃っています。「起動」欄のコマンドを入力して Enter を押します。
3. **ブラウザで接続**　端末を開いたまま、`Local key:` の右側の文字列だけをコピーします。[計算画面](/tools/feff) の「この PC の FEFF10 で新規計算」を開き、**「接続キー」欄**に貼り付けて「接続テスト」を押します。FEFF の登録パスワードは入力しません。

   接続先は同じ PC の `127.0.0.1:18745` です。[ブラウザのローカルネットワーク許可](https://developer.chrome.com/blog/local-network-access) が求められる場合があります。接続テストでは構造を送らず、計算も開始しません。

4. **接続成功** を確認し、bcc Fe の Fe K 端で「FEFF10 計算開始」を押します。短い動作確認には下表の条件を使えます。

| 項目 | 動作確認用 | 収録した bcc Fe |
| --- | ---: | ---: |
| クラスター半径 | 5 Å | 8 Å |
| SCF 半径 | 2.6 Å | 4.5 Å |
| FMS 半径 | 3.5 Å | 7 Å |
| 最大半経路長 | 3.5 Å | 6 Å |
| 最大波数 | 8 Å⁻¹ | 16 Å⁻¹ |

   計算中は右側（スマートフォンでは操作欄の下）に、吸収サイト、処理中の工程、経過時間が表示されます。各バーは18個のモジュールの処理順を示します。特に `pot`（SCF）や `fms`（全多重散乱）では、同じ工程が数分続くことがあります。最新版の `feff-local.py` では、ログに出力された SCF の反復回数と電荷差、FMS のエネルギー点も確認できます。

5. 動作確認用では最近接 Fe が **8原子、約 2.4795 Å**、散乱経路は **2本**です。4図と「計算ログと収束状況」を確認して、結果 ZIP を保存します。動作確認用の狭い範囲では遠方の散乱経路が欠けます。物性の議論には半径と波数範囲の収束を検証してください。
6. 終了時は端末で `Ctrl+C` を押します。次に起動すると新しいキーが発行されます。

</details>

<details id="offline">
<summary>接続なしで計算する、別の PC に結果を渡す</summary>

「入力 ZIP」を保存し、`feff-local.py` と同じフォルダーに置きます。計算する PC には上記の FEFF10 と Python が必要です。接続キーの入力やサーバー起動は不要です。インストール先を変更した場合は上の環境変数を同じ端末で設定してください。

**Windows**

```powershell
py -3 .\feff-local.py .\feff-input.zip
```

**macOS・Linux**

```bash
python3 feff-local.py feff-input.zip
```

生成された `feff-input.result.zip` を「CIF・POSCAR・XYZ・結果 ZIP を開く」で選択します。受け取った人は FEFF10 がなくても再解析できます。結果 ZIP には原子座標や入力ファイル名も含まれるため、共有前に内容を確認してください。

</details>

<details id="trouble">
<summary>接続や計算が止まったとき</summary>

- **missing or not executable** が出る場合は `rdinp` などを含むディレクトリを指定します。`--bin "実際のフォルダー"` を使うと、その実行時だけ参照先を変更できます。FEFF8L はこの手順では使えません。
- **接続できない場合**は、起動ファイルを最新版に更新し、同じ PC の端末で起動中か、キーが最新かを確認します。既に起動している場合は二重起動を避けてください。管理ポリシーでローカル接続を許可できなければ ZIP 方式が使えます。
- **SCF が収束しない場合**は吸収原子の近傍、原子間距離、元素、半径を確認します。部分占有は元素と空孔を明示した配置に展開します。未収束の結果は採用しません。
- **時間がかかる場合**はまず1サイトで試してください。収録時の実測は6ジョブ並列で、1点の EXAFS が約1～4分、XANES が約4～15分でした。起動用 Python はサイトごとに順次計算します。FMS 半径が増えると行列の次元が大きくなり、時間とメモリ使用量も増えます。

</details>

## 3. スペクトルの読み方

<details id="theory">
<summary>XAFS 全域と XANES　吸収端近傍で何が起きるか</summary>

X線で内殻電子が励起されると、生じた光電子の波が周囲の原子で散乱されます。吸収原子に戻る波と出ていく波の干渉が吸収係数 $\mu(E)$ に微細構造を生みます。吸収端付近の XANES と、高エネルギー側で振動が続く EXAFS を合わせて XAFS と呼びます。

FEFF10 では自己無撞着計算（SCF）でポテンシャルを決め、吸収端付近では全多重散乱（FMS）を使います。散乱を繰り返す効果を行列計算で取り込むため、局所対称性や結合角にも敏感です。化学シフトを比較するときは共通の基準で絶対エネルギー軸を校正してください。物質ごとにフェルミ準位を原点とした図は形状の比較に適しています。

全域図では XANES と経路展開の結果を別々に表示します。重複するエネルギー域で両曲線がずれる場合は、計算半径、展開範囲、遷移の設定などを確認します。

</details>

<details id="paths">
<summary>EXAFS　単一散乱と多重散乱を分ける</summary>

吸収端の基準を $E_0$ とし、自由電子近似で光電子の波数を $k=\sqrt{2m_e(E-E_0)}/\hbar$ とします。単一散乱の代表的な近似式は次のとおりです。

$$
\chi(k)\simeq\sum_j
\frac{N_j S_0^2 F_j(k)}{kR_j^2}
e^{-2R_j/\lambda(k)}
e^{-2k^2\sigma_j^2}
\sin[2kR_j+\phi_j(k)].
$$

$N_j$ は等価な経路の数、$R_j$ は経路長の半分、$F_j$ と $\phi_j$ は散乱振幅と位相、$\lambda$ は平均自由行程です。$\sigma_j^2$ は距離の分散を表し、大きいほど高波数側が減衰します。$S_0^2$ は多電子効果による振幅減衰因子です。

実際の画面では FEFF の各経路の振幅・位相を用いて多重散乱も合成します。bcc Fe で「単一散乱」を保持し、「FEFF 準拠」に戻すと多重散乱による差を調べられます。上段の吸収スペクトルを更新する場合には FEFF10 を再実行します。

</details>

<details id="ft">
<summary>フーリエ変換　ピーク位置と原子間距離の違い</summary>

指定した波数範囲で $k^n\chi(k)$ に窓関数を掛け、$e^{-2ikR}$ を用いて変換します。位相シフトを補正していないため、グラフのピーク位置は原子間距離からずれます。

bcc Fe の収録例で全採用経路、重み 2、3～15 Å⁻¹、Hann 窓を選ぶと、最近接距離は約 2.48 Å、FT の最大ピークは約 2.24 Å です。Fe₃GaTe₂ では2種類の Fe サイトを 4 対 2 で平均します。fcc GST225 の Ge 3サイトは配置の一部を抽出した例です。異なる時刻やサイトを平均する場合は、複素位相の情報を失わないよう $\chi(k)$ を平均した後に変換します。

</details>

[FEFF10 ユーザーガイド](https://times-software.github.io/feff10/assets/doc/feff10_users_guide.pdf) ・ [Kas らの原著論文](https://arxiv.org/abs/2106.13334) ・ [XAFS の原理を詳しく読む](https://notes.bussei.jp/exp/sr-xafs)

<div class="routes"><a href="/tools/feff">XAFS 計算画面へ →</a></div>

</div>

<style scoped>
.feff-manual{overflow-wrap:anywhere}
.feff-manual .routes,.feff-manual .shortcuts,.feff-manual .toggles{display:flex;gap:8px 16px;flex-wrap:wrap;margin:18px 0}
.feff-manual .routes a{font-weight:600;text-decoration:none;padding:9px 16px;background:var(--vp-c-brand-3);color:white;border-radius:22px;font-size:14px}
.feff-manual .routes a+a{background:var(--vp-c-brand-soft);color:var(--vp-c-brand-1)}
.feff-manual .shortcuts a{font-size:14px}
.feff-manual .toggles{justify-content:flex-end;font-size:13px;margin-block:8px}
.feff-manual .toggles button{color:var(--vp-c-brand-1);font-weight:600}
.feff-manual details{margin:10px 0;padding:0 18px;border:1px solid var(--vp-c-divider);border-radius:12px;scroll-margin-top:126px}
.feff-manual details[open]{padding-bottom:12px}
.feff-manual summary{padding:16px 0;cursor:pointer;font-weight:650;line-height:1.6}
.feff-manual details[open] summary{color:var(--vp-c-brand-1)}
.feff-manual details p,.feff-manual details li{font-size:15px}
.feff-manual h2{margin-top:24px}
@media(max-width:600px){.feff-manual details{padding-inline:12px}.feff-manual .routes a{font-size:13px}}
</style>
