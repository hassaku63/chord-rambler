# 用語集

画面と文書で使う語の定義。語の範囲が教材によって違うものは、`docs/architecture/theory-conventions.md` に採った立場を書いている。

## 訳語の方針

- 英語の複合語を語ごとに直訳せず、日本語の楽典・和声の教材と辞典で定まった語を使う。triad quality は「三和音の質」ではなく「三和音の種類」（長・短・減・増）、interval quality は「音程の種類」（完全・長・短・増・減）、chord quality は「和音の種類」。
- 日本語と英語で取り違えやすい語は、下の「取り違えやすい語」に書く。
- 文書、Issue、PR で、英語を見失いやすい語を使うときは、最初に出たところで英語を括弧で添える（「同主短調（parallel minor）」）。添える英語は、表の「英語」の列に従う。
- 直訳で新しい訳語を作らない。新しい語が要るときは、先にこの用語集に足す。
- UI の操作と部品は、ふつうの UI の語（コピー、ショートカット、入力欄、メニュー、ボタン、無効、通知など）で書き、造語を作らない（#375）。画面に出す語は、下の「画面の語」に従う。区画の名前（しくみの欄、文脈の欄など）は「このプロダクトの語」に従う。
- 表の「英語」の列は、音楽の語では英語の音楽理論の語。定まった英語の語が見当たらないものは、コードと契約が使う英語を「（コードと契約の語）」と添えて書く。このプロダクトの語では、コードと契約が使う英語で、定まった音楽の語ではない。

### 取り違えやすい語

| 語 | 取り違え |
| --- | --- |
| 同主調と平行調 | 英語の parallel key は、主音が同じ長調と短調で、日本語では同主調（C major と C minor）。英語の relative key は、調号が同じ長調と短調で、日本語では平行調（C major と A minor）。「平行」を parallel の訳と思って取り違えない |
| 度数と度 | 度数は scale degree（主音から数えた音階上の位置。ローマ数字で書く）。度は音程の大きさ（interval number。3 度の 3）。度数を音程の大きさに使わない |
| 主音とトニック | どちらも英語は tonic。主音は音（`material.Scale.Tonic`）、トニックは機能（`reading.Tonic`） |
| 種類と種別 | 和音の種類（m7、sus4）と、読みの種別（ダイアトニック、借用和音など）は別のもの。コードはどちらも `kind` と呼ぶ（`notation` の `kind`、`reading.Kind`、契約 `kind`）。画面の `ROLE_GROUPS` の `kind` は、役割のまとまり（構造的・色合い）を指す |
| 解決 | 3 つを指す。和音の進み方（`reading.Resolution`）、その「期待どおり」の値の画面の語（`TERMS.resolution`）、構造的な役割の 1 つ（`progression.RoleResolve`、契約 `resolve`） |
| 形 | 和音から根音を除いたもの（`material.Shape`）、役割の条件の「3 度のある三和音か七の和音」（`reading.ConditionShape`、契約 `shape`）、セカンダリー・ドミナントの形（`relation.SecondaryDominantShape`） |
| 区間 | 曲の中の大きな部分（`progression.Section`）と、枠の定義の「1 つの和音が鳴る区間」（時間の幅） |
| モード | `docs/product/concept.md` では音楽の旋法（mode）、`docs/product/screen-promise.md` では画面の操作のモード。この用語集の音楽の語は「旋法」 |

### 英語との対の出どころ

- 辞典が日本語と英語の対を書いているもの（コトバンク。2026-11-19 に取得）:
  - 平行調 relative key: ブリタニカ国際大百科事典 小項目事典（「同じ調号をもつ長調と短調をいう。ハ長調とイ短調はその例」）。https://kotobank.jp/word/平行調
  - 導音 leading note, leading tone: ヤマハミュージックメディア 音楽用語ダス。https://kotobank.jp/word/導音
  - 三全音 tritone: 日本大百科全書（ニッポニカ）。https://kotobank.jp/word/三全音
  - 変格終止 plagal cadence: ブリタニカ国際大百科事典 小項目事典。https://kotobank.jp/word/変格終止
  - 三和音 triad、転回形 inversion、属七の和音 dominant seventh chord、和声的短音階 harmonic minor scale、教会旋法 church mode: 音楽用語ダス。https://kotobank.jp/word/三和音 、https://kotobank.jp/word/転回形 、https://kotobank.jp/word/属七の和音 、https://kotobank.jp/word/和声的短音階 、https://kotobank.jp/word/教会旋法 。三和音に長三和音・短三和音・増三和音・減三和音の別があることは、同じ「三和音」の項の精選版 日本国語大辞典
  - 同主調（日本語の意味だけ。「ハ長調とハ短調（同主調）」）: 音楽用語ダス「近親調」。https://kotobank.jp/word/近親調
- 英語の語を、`docs/architecture/theory-conventions.md` が挙げる出どころで確かめたもの。日本語との対は、定義が一致することによる:
  - authentic cadence、half cadence、plagal cadence、deceptive cadence: Hutchinson（4 の「定義」）
  - mode mixture、parallel minor、borrowed chord: Hutchinson（3）
  - Modal Interchange（parallel を「同じ主音（pitch axis）の」の意味で使う）、chord tone、inversion: Berklee の用語集（3）
  - chord quality: Hutchinson（2 の「判定の手順」）
  - irregular resolution: Hutchinson（2 の「変則的な解決」）
  - sus（suspended）: Hutchinson（6）
  - chord symbol: Hutchinson（6 の「数字の規則」）
  - 和音の種類を `kind` と呼ぶこと: MusicXML 4.0（6）
- ほかの対は、出どころを確かめていない。同主調 parallel key の対を書いた辞典は見つけていない（英語の parallel の意味は、上の Berklee と Hutchinson）。

## 音楽の語

| 語 | 英語 | 意味 |
| --- | --- | --- |
| 主音 | tonic | 調の中心になる音 |
| 調 | key | 主音と旋法の組（C major など） |
| 長調 | major key（旋法は Ionian） | 長音階の調。旋法としてはイオニアン。読みは長調だけを扱う |
| 同主調 | parallel key | 主音が同じ長調と短調（C major と C minor） |
| 同主短調 | parallel minor | 同じ主音の短調（C major に対する C minor） |
| 平行調 | relative key | 調号が同じ長調と短調（C major と A minor）。読みは使わない。英語の parallel key（同主調）と取り違えない |
| 旋法 | mode | 音階の種類（長調、自然短音階、ミクソリディアン、ドリアンなど） |
| 教会旋法 | church modes（Ionian、Dorian、Phrygian、Lydian、Mixolydian、Aeolian、Locrian） | 7 つの旋法。イオニアン（長調）、ドリアン、フリジアン、リディアン、ミクソリディアン、エオリアン（自然短音階）、ロクリアン。借用和音の借り先を言うときに使う |
| 自然短音階 | natural minor scale（旋法は Aeolian） | 旋法としてはエオリアン。借用和音の借り先がこれを含むとき、「同主短調から」と言う |
| 和声的短音階 | harmonic minor scale | 自然短音階の 7 度を半音上げた音階。エンジンは持たないので、借り先にならない。長調の vii°7（C で Bdim7）は借用和音でなく、7 度を下げた導音の和音として読む（`docs/architecture/theory-conventions.md` の 1） |
| 同主旋法 | parallel modes | 主音が同じ旋法。借り先は、和音を綴りで含む同主旋法の集合 |
| 調の外の音 | notes outside the key（契約は outOfKey） | 構成音のうち、綴りが調の音階にない音。テンションを含み、バスは見ない。根拠は計算 |
| 幹音 | natural note（letter） | 変化記号の付かない音名（C D E F G A B） |
| 綴り | spelling | 音名を幹音と変化（♯・♭・𝄪・𝄫）で書いたもの。高さが同じでも、綴りの違う音（C♯ と D♭）は別の音名。調や旋法に含まれるかは綴りで比べる |
| 異名同音 | enharmonic | 綴りが違い、高さが同じ音（C♯ と D♭）。音高クラスに移すと同じになる |
| 音高クラス | pitch class | 綴りとオクターブを持たない音の高さ（0〜11。C = 0） |
| 音程 | interval | 2 つの音の隔たり。度と種類の組で書く（長 3 度） |
| 音程の種類 | interval quality | 完全（perfect）・長（major）・短（minor）・増（augmented）・減（diminished）の 5 つ。契約は P・M・m・A・d と略す |
| 半音 | semitone、half step | いちばん狭い音程。短 2 度（E と F）か増 1 度（C と C♯） |
| 根音 | root | 和音の 1 度にあたる構成音。和音は、根音と、根音からの音程で書く |
| 構成音 | members（コードと契約の語） | 和音を作る音。根音と、根音からの音程の音で、テンションを含む。構成音でないバス（C/D の D）は含まない |
| 和音の音 | chord tones | テンションの注意で見る、根音と 3 度・5 度・7 度の構成音 |
| 三和音 | triad | 根音に 3 度と 5 度の音を重ねた和音 |
| 三和音の種類 | triad quality | 3 度と 5 度で決まる、長・短・減・増の 4 つ |
| 七の和音 | seventh chord | 三和音に、根音から 7 度の音を重ねた和音 |
| 主和音 | tonic chord | 主音を根音とする三和音。ローマ数字の I |
| 属七の和音（属七） | dominant seventh chord | 長三和音に短 7 度を重ねた和音（C で G7）。エンジンは度数によらず形で決める（`docs/architecture/domain-model.md` の「テンションの扱い」） |
| 和音の種類（コードタイプ） | chord quality、chord type | 和音名で根音のあとに書く部分が表すもの（m、7、maj7、sus4 など）。語彙と表示の形は `docs/architecture/theory-conventions.md` の 6。読みの種別とは別のもの |
| 和音名 | chord symbol | 根音と種類で書いた和音の名前（Dm7）。調によらない |
| ローマ数字 | Roman numeral | 和音を、主音から見た度数と種類で書いたもの（ii7、V7/V）。転回形は書かない。書き方は `docs/architecture/theory-conventions.md` の 6。タイルでは、マウスを載せるとこのことを言う（#394） |
| 度数 | scale degree | 主音から数えた音階上の位置。ローマ数字で書く（ii7）。音程の大きさには使わない |
| 度 | interval number | 音程の大きさを数える語（3 度、長 3 度）。文書でまとめて指すときは「音程の数」 |
| ダイアトニック | diatonic | 和音を作る音（根音と 2〜7 度の構成音）と 7 度のバスが、綴りで調の音階の音だけでできていること。テンションとほかのバスは見ない。例外は長調の vii°7 で、下げた 7 度を調の外の音のまま、ダイアトニックと読む（`docs/architecture/theory-conventions.md` の 1） |
| 機能 | harmonic function | 調の中での和音の働き。トニック（T）、サブドミナント（S）、ドミナント（D）の 3 つ |
| トニック | tonic | 落ち着く働き。I と、その仲間の iii・vi |
| サブドミナント | subdominant | トニックとドミナントのあいだで、動き出す働き。IV と ii |
| ドミナント | dominant | トニックへ向かう緊張を作る働き。V と vii° |
| トニックの仲間 | — | I と 2 つの音を共有する iii と vi |
| 導音 | leading tone、leading note | 主音の半音下の音。主音へ進もうとする |
| 三全音 | tritone | 全音 3 つ分の音程。属七の 3 度と 7 度が作る |
| 借用和音 | borrowed chord。この使い方は modal interchange（Berklee）、mode mixture（Hutchinson） | 同じ主音の別の旋法にある和音を、今の調で使うこと。セカンダリー・ドミナントは含めない |
| 借り先 | the parallel modes a borrowed chord is borrowed from（契約の説明の語） | 借用和音を含む同主旋法の集合。自然短音階を含むなら「同主短調から」と言う |
| セカンダリー・ドミナント | secondary dominant | 主和音以外の調の和音に対して、ドミナントの形をした和音（V7/V など） |
| 向かう先 | target（コードと契約の語） | セカンダリー・ドミナントが向かう和音の度数（2〜6。V7/V の /V） |
| 解決 | resolution | 緊張のある和音が、期待される和音へ進むこと。期待と違う先へ進むことを「変則」と呼ぶ |
| 期待どおり（の解決） | expected resolution | 解決の値の 1 つ。次の和音が期待した先であること（`docs/architecture/theory-conventions.md` の 2） |
| 変則 | irregular resolution | 解決の値の 1 つ。次の和音が期待した先でないこと |
| 根音の動き | root motion | 前の和音の根音から次の和音の根音への、上向きの音程（C から F は完全 4 度上） |
| 共通音 | common tones | 前の和音と次の和音の両方で鳴る音 |
| フレーズ | phrase | 進行のひと区切り。既定では 4 小節ごと |
| 終止 | cadence | フレーズの終わりの和音の動き。正格終止、半終止、変格終止、偽終止 |
| 正格終止 | authentic cadence | V → I で終わる終止 |
| 半終止 | half cadence | V で終わる終止 |
| 変格終止 | plagal cadence | IV → I で終わる終止 |
| 偽終止 | deceptive cadence | V から I 以外へ進んで終わる終止 |
| テンション | tension | 七の和音の上に重ねる 9 度・11 度・13 度の音 |
| 定番の進行 | stock chord progression（Open Music Theory 第 1 版の語。schemata とも呼ぶ） | 名前の付いた、繰り返して使われる和音の並び（50s doo-wop、Pachelbel など）。名前は、並びが一致したときだけ付ける（`docs/architecture/theory-conventions.md` の 9） |
| テンションの注意 | tension caution（契約は tensionCautions） | 和音の音の半音上にあるテンションは、重ねると濁りやすい、という注意。禁止はしない（`docs/architecture/theory-conventions.md` の 5） |
| sus | suspended（sus4、sus2） | 3 度を 4 度（sus4）か 2 度（sus2）に置き換えた和音 |
| add9 | add9 | 三和音に 9 度を足した和音。7 度を含まない。短三和音に足したものは m(add9) |
| 3 度のある三和音か七の和音 | — | 長・短・減・増の三和音で、2 度・4 度・6 度の構成音を持たない和音。7 度はあってもなくてもよい。役割の判定は、この形の和音でだけ機能を数える（`docs/architecture/theory-conventions.md` の 7） |
| 6 の和音 | sixth chord（MusicXML の `major-sixth`、`minor-sixth`） | 長三和音か短三和音に長 6 度を足した和音（C6、Cm6）。ローマ数字の `I6` も 6 の和音で、転回形ではない（`docs/architecture/theory-conventions.md` の 6） |
| バス | bass | 和音のいちばん低い音。指定がなければ根音。指定のバスは根音からの音程で持ち、構成音でなくてもよい（C/D） |
| 分数コード | slash chord | バスの音を指定して書いた和音（C/E、F/G） |
| 転回形 | inversion | 分数コードのうち、バスが和音の音であるもの（C/E） |
| 声部 | voice | 和音を鳴らすときの、一つひとつの音の線 |

## このプロダクトの語

| 語 | 英語 | 意味 |
| --- | --- | --- |
| 進行 | progression | 枠を並べたもの |
| 枠 | slot | 1 つの和音が鳴る区間。和音、長さ（拍）、役割を持つ |
| 和音なし、まだ選んでいない | no chord、unchosen | 和音を持たない枠の 2 つの中身。和音なしは鳴らさない枠、まだ選んでいないは和音をまだ決めていない枠 |
| 区間 | section | フレーズをまとめた、曲の中の大きな部分（A メロ、サビなど） |
| 役割 | role | 枠が進行の中で果たす働き。構造的な役割と、色合いの役割がある |
| 構造的な役割 | structural roles | 機能とフレーズの位置から決まる役割。安定、つなぎ、準備、高まり、解決、締め |
| 色合いの役割 | colour roles | 印象で決める役割。広がり、浮遊、切なさ、余韻 |
| 役割に合うか | role fit | 枠の読みが、置いた構造的な役割に合うかの判定。合う、合わない、決められない の 3 つ（`docs/architecture/theory-conventions.md` の 7） |
| 当たらなかった条件 | unmet conditions | 「合わない」ときに、構造的な役割の合う条件のうち満たさなかったもの（`docs/architecture/theory-conventions.md` の 7） |
| 候補 | candidate | ある枠に置ける和音の提案。理由を伴う |
| 変形 | variation | 同じ根音のまま、6 度・7 度・3 度の置き換え（sus）・テンションを変えた和音。長・短の入れ替えや、減・増への変更は含めない（C から Csus4 は変形、C から Cm は変形でない） |
| 読み | reading | 和音を調と前後の和音の中に置いて付ける名前（機能、借用、終止など） |
| 主な読み | main reading | 画面に出す読み。別の読みは、開いて見る |
| 種別 | kind（of a reading） | 読みが和音に付ける名前の分け方。ダイアトニック、借用和音、セカンダリー・ドミナント、事実だけの 4 つ。和音の種類（m7、sus4）とは別のもの |
| 事実だけ | facts-only | 種別の 1 つ。名前を付けず、位置と構成音の事実だけを述べる（C で B♯ の長三和音） |
| 札 | label | 読みや問い合わせが返す事実の 1 項目。根拠の種類を持つ（和音名、ローマ数字、読み、解決、終止など） |
| 根拠の種類 | basis | 説明の項目が何に基づくか。定義、計算、流儀、慣習、連想の 5 つ |
| 定義 | definition | 根拠の種類の 1 つ。音の素材が定めること（和音の構成音、和音名） |
| 計算 | computation | 根拠の種類の 1 つ。流儀によらず計算できる事実（調の外の音、主音から見た位置） |
| 流儀 | school | 読みが従う、特定の教え方の規則の組 |
| 慣習 | convention | よく使われる進行や、移り変わりの好み |
| 移り変わりの好み | preference | 機能から機能への動きが、どれだけ使われるか。段階は「よく使われる」「より少ない」「出どころに言明なし」。様式の範囲（いまはクラシック）と一緒に言う（`docs/architecture/domain-model.md` の 5） |
| 連想 | association | 印象と和声の手段との結びつき |
| 体験 A | — | グラフ型。末尾に枠を足して、候補から和音を選ぶ |
| 体験 B | — | 計画型。役割つきの枠を先に並べて、埋める |
| キャンバス | canvas | 旧画面の区画。進行を、和音のノードと、それをつなぐ線で見せる |
| 帯 | strip | 画面の区画。枠を時間の順に並べ、小節とフレーズの区切りを見せ、進行を鳴らす |
| 文脈の欄 | context panel | 画面の区画。選んでいるもの（枝、本線のノード、枠）の理由と、それに対してできることを出す |
| 探索のタブ | explore tab | 体験 A を行うタブ。計画のタブと、同じ進行を扱う |
| 計画のタブ | plan tab | 体験 B を行うタブ。探索のタブと、同じ進行を扱う |
| ノード | node | キャンバスの上の和音の印 |
| 本線 | main line | キャンバスの上で、確定した枠のノードを順につないだもの。進行と同じ並び |
| 枝 | branch | 末尾の次の候補から、意図の違う席ごとに選んだ代表（流儀の 8）。画面では、探索のタブで本線の末尾から伸びる候補のノード |
| 探索の足跡 | footprint | 1 歩前の分岐で、確定しなかった枝。薄く残し、選び直せる |
| コードの列 | chord row | スケッチ帳の区画。スケッチの枠を、タイルで時間の順に並べる |
| タイル | tile | コードの列の、枠 1 つの印 |
| パレット | palette | スケッチ帳の区画。調の中の三和音 7 つと、調の外の代表を、パッドで並べる |
| パッド | pad | パレットの、候補 1 つの印。押すと聴く |
| しくみの欄 | chord detail | スケッチ帳の区画。選んだ枠か聴いた候補の、構成音、しくみの文、響きの印象、変形を出す |
| 始め方 | starter | 新しいスケッチの始め方。型、おまかせ、まっさらの 3 つ |

キャンバスから探索の足跡までは、旧画面（`/?workbench`）の語。

## 画面の語

スケッチ帳の画面に出す語。API の文と文書は「文書の語」で書く。ただし画面の文書（`docs/product/screen-promise.md`、`docs/architecture/screen.md`）は、画面の語を使ってよい。意味が空の行は、文書の語と同じ意味。学ぶ語（トニック、ドミナント、解決、変則、終止の名前など）は言い換えず、画面にもそのまま出す。

| 画面の語 | 文書の語 | 意味 |
| --- | --- | --- |
| コード | 和音 | |
| コード名 | 和音名 | |
| キー | 調 | |
| ダイアトニック | ダイアトニック | パレットの見出し（#375） |
| ダイアトニックでない | ダイアトニックでない和音 | 借用和音、セカンダリー・ドミナント、事実だけの和音。パレットの見出し（#375） |
| ダイアトニックでない音 | 調の外の音 | しくみの欄の行（#375） |
| 借用元 | 借り先 | しくみの欄の行（#375） |
| スケッチ | 進行 | スケッチ帳に残す 1 つの進行 |
| スケッチ帳 | — | スケッチを新しい順に並べたもの。ブラウザに残す |
| 聴く | — | 前の和音と、押した候補を続けて鳴らす。進行は変えない |
| 足す | — | 末尾に枠を足して、和音を入れる |
| 替える | — | 選んだ枠の和音を、別の和音にする |
| 解説 | しくみの文（理論上の説明） | しくみの欄の見出し。そこに出る文は、候補や枠の和音が、そこで何をしているかを言う。API の mechanism（#375） |
| 響きの印象 | 印象の文（期待する印象） | しくみの欄の小見出し。出どころのある連想の項目から作った文を、しくみの文と分けて出す。API の impression（#390） |
| 共通音 | 共通音 | 構成音のうち、前のコードでも鳴る高さのクラスの音。しくみの欄で下線を引く（#375） |
| N.C. | 和音なし | 鳴らさない小節。タイル、狭い幅で上に残る列、コピーした文字で使う。読み上げは「N.C.（休み）」（#375） |
| コードタイプを変える | 変形 | 根音はそのままで、和音の種類（コードタイプ）を変える（#375） |
| 代表 | 枝の代表 | 足すとき、エンジンが機能（トニック・サブドミナント・ドミナント）ごとに 1 つ選んだ次の和音。「T の代表」のように機能の印を添えて出す。ホバーと読み上げで「エンジンがトニックの中から選んだ 1 つ」のように意味を言う（#375） |
| 例 | 型 | 始め方に並ぶ、画面が持つ進行の例。名前を付けない。見出しは「例から始める」（#375） |
| おまかせ | — | 次の候補をたどって作る進行。1 番目は I、最後は終止の付く候補 |
| くり返す | — | 進行を、止めるまで続けて鳴らす |
