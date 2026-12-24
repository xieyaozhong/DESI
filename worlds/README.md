# 十個獨立網站

從 [DESI](https://xieyaozhong.github.io/DESI/) 的十個數學世界各自長出來的網站。每一個都是完整的單頁網站，有自己的網址、字體、配色和互動方式，彼此不共用程式碼。

| 網站 | 路徑 | 取自 | 風格 | 立體的那一刻 |
| --- | --- | --- | --- | --- |
| 疊印 | `overprint/` | 相遇的波 | 兩色孔版印刷，紙張會立起來變成水面 | 印好的紙自己折成紙飛機，飛一圈再晾回繩上 |
| 雙音儀 | `two-tones/` | 波成為軌道 | 工業設計商品頁，一台會發聲的立體儀器 | 整台儀器一層層拆開，鏡頭鑽進映像管 |
| 貝殼方程式 | `shells/` | 會成長的螺旋 | 時尚大片，一條公式連續變形成六種貝殼 | 216 種貝殼排成方塊，鏡頭從中間穿過去 |
| 無盡蒔繪 | `lacquer/` | 一條規則的無限 | 黑漆、金粉、螺鈿，捲動放大到 10²⁷ 倍 | 金粉落下來排成圖案，點一下會被吹散 |
| 第九節數學課 | `chalkboard/` | 模乘的弦 | 黑板與粉筆，線會離開黑板 | 你畫的東西離開黑板，變成立體轉一圈 |
| 傅立葉茶行 | `fourier-tea/` | 拆解一段波 | 手搖飲料店，甜度是正弦波的份數 | 三千顆珍珠跟著波形跳 |
| 夢蝶卷 | `butterfly-scroll/` | 混沌的蝴蝶 | 由右往左展開的水墨手卷 | 幾百隻小蝶合成一隻大蝶，點一下又散開 |
| 三十號城 | `rule-city/` | 一列生成世界 | 28 色像素立體城市，從黃昏走到天亮 | 低飛穿過街道和高架橋，貼著大樓爬升 |
| 無聊的會議 | `boring-meeting/` | 質數的星圖 | 紅黑白瑞士海報，質數站成一座城 | 波紋把質數推高，散會時全部離場 |
| 玫瑰窗 | `rose-window/` | 極座標花園 | 教堂、彩繪玻璃與會移動的陽光 | 玻璃碎成四百多片，在空中拼成下一扇窗 |

## 結構

- `index.html`：內容、樣式和程式都在同一個檔案，沒有建置步驟，直接開本機伺服器就能看。
- `fonts/`：只留下該頁用到的字，所以改了文字要重新產生（見下）。
- `three-r170.min.js`：需要的網站各自帶一份。疊印、無盡蒔繪、無聊的會議、玫瑰窗直接用 WebGL2，沒有用到它。
- `cover.jpg`：分享連結時的預覽圖，1200 × 630。

頁面不會向其他主機要任何東西。只有畫面上看得到的場景會更新；畫面跟不上時會自動降低解析度（三十號城本來就只畫低解析度的像素，不用再降）；系統設定「減少動態效果」時，場景只在捲動或操作時重畫。

```bash
python3 -m http.server 4173        # 開 http://127.0.0.1:4173/worlds/overprint/
node --test tests/worlds.test.mjs  # 檢查十個網站的語法、資源和文字
```

## 改了文字之後

字體是子集，新出現的字不重新產生就會換成系統字體：

```bash
pip install fonttools brotli
python3 worlds/build-fonts.py overprint   # 不加名稱就是全部
```

## 授權

字體都採 SIL Open Font License 1.1，授權全文見 <https://openfontlicense.org>：Dela Gothic One、Noto Sans TC、Noto Serif TC、Chocolate Classical Sans、Hanken Grotesk、昭源宋體（Chiron Sung HK）、Bodoni Moda、Zen Antique、Cactus Classical Serif、芫荽（Iansui）、昭源環方（Chiron GoRound TC）、jf open 粉圓（Huninn）、Yuji Boku、霞鶩文楷（LXGW WenKai TC）、Cubic 11、Archivo、Shippori Mincho B1、Grenze Gotisch。three.js 採 MIT License。
