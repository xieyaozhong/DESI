(() => {
  "use strict";

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const TAU = Math.PI * 2;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const compactViewport = window.matchMedia("(max-width: 760px)");
  const animatedCrystalThemes = new Set(["wave", "orbit", "spiral", "modular", "fourier", "rose"]);

  const state = {
    paused: prefersReducedMotion.matches,
    elapsed: 0,
    lastFrame: performance.now(),
    visible: new Set(["top", "crystal-passage"]),
    scenes: new Map(),
    crystalDeck: [],
    crystalIndex: -1,
    crystalTopicDirty: true,
    lastCrystalFrame: -Infinity,
    raf: 0,
    renderTimer: 0,
  };

  const themes = [
    { id: "wave", number: "01", label: "波紋", code: "SUPERPOSITION", title: "相遇的波", formula: "H = ψ₁ + ψ₂", signal: "SIGNAL / INTERFERENCE", description: "兩個波源在水面相遇，亮暗之間留下相位的指紋。", color: [120, 255, 230], shape: "wave" },
    { id: "orbit", number: "02", label: "軌道", code: "HARMONIC ORBIT", title: "波成為軌道", formula: "x = sin(at + δ)", signal: "RATIO / 3 : 2", description: "兩個方向的週期相互牽引，時間沿著比例畫出封閉軌道。", color: [112, 202, 255], shape: "orbit" },
    { id: "spiral", number: "03", label: "成長", code: "EXPONENTIAL GROWTH", title: "會成長的螺旋", formula: "r = r₀eᵇᶿ", signal: "GROWTH / × 1.62", description: "每一次轉身都乘上同一個數，半徑便展開成不停止的螺旋。", color: [243, 216, 145], shape: "spiral" },
    { id: "fractal", number: "04", label: "無限", code: "INFINITE BOUNDARY", title: "一條規則的無限", formula: "zₙ₊₁ = zₙ² + c", signal: "ITERATION / ∞", description: "一行迭代公式反覆折疊平面，在水晶邊界裡生成無窮細節。", color: [166, 140, 255], shape: "fractal" },
    { id: "modular", number: "05", label: "模乘", code: "MODULAR CHORDS", title: "模乘的弦", formula: "j = mk mod N", signal: "MODULUS / 180", description: "一個乘數重新配對圓周上的點，直線便共同描出流動的包絡線。", color: [255, 143, 190], shape: "modular" },
    { id: "fourier", number: "06", label: "頻譜", code: "FOURIER EPICYCLES", title: "拆解一段波", formula: "f(t) = Σaₙeⁱⁿᵗ", signal: "HARMONICS / 08", description: "不同速度的旋轉向量首尾相接，把複雜輪廓拆回一組純粹週期。", color: [255, 191, 110], shape: "fourier" },
    { id: "lorenz", number: "07", label: "混沌", code: "CHAOTIC ATTRACTOR", title: "混沌的蝴蝶", formula: "x′ = σ(y − x)", signal: "LORENZ / ρ 28", description: "兩個幾乎相同的起點，在決定論的流場裡逐步分離成蝴蝶雙翼。", color: [95, 245, 175], shape: "lorenz" },
    { id: "cellular", number: "08", label: "胞格", code: "CELLULAR AUTOMATON", title: "一列生成世界", formula: "Rule 30", signal: "NEIGHBORS / 111 → 0", description: "每一格只查看左右鄰居，簡單的局部規則卻長出不可預測的整體。", color: [120, 170, 255], shape: "cellular" },
    { id: "ulam", number: "09", label: "質數", code: "PRIME SPIRAL", title: "質數的星圖", formula: "p ∈ ℙ", signal: "ULAM / 1 → 2025", description: "把自然數繞成方形螺旋，質數會在看似隨機的星點中排出斜線。", color: [242, 248, 181], shape: "ulam" },
    { id: "rose", number: "10", label: "對稱", code: "POLAR SYMMETRY", title: "極座標花園", formula: "r = cos(kθ)", signal: "PETALS / 07", description: "半徑隨角度規律震盪，一條線便在極座標平面開出對稱花瓣。", color: [224, 126, 255], shape: "rose" },
  ];

  const themeById = new Map(themes.map((theme) => [theme.id, theme]));

  const FACET_PRESETS = {
    wave: { left: .4, right: .57, bottom: .43, edge: .33, depthX: "12px", depthY: "20px", depthZ: "-36px", tilt: "rotateZ(-.5deg)", light: "132deg", planeA: "polygon(0 0, 57% 0, 27% 100%, 0 74%)", planeB: "polygon(66% 0, 100% 0, 100% 100%, 38% 100%)" },
    orbit: { left: .33, right: .63, bottom: .36, edge: .42, depthX: "18px", depthY: "15px", depthZ: "-34px", tilt: "rotateZ(1.3deg)", light: "118deg", planeA: "polygon(0 14%, 52% 0, 38% 100%, 0 82%)", planeB: "polygon(57% 0, 100% 16%, 100% 86%, 65% 100%)" },
    spiral: { left: .56, right: .35, bottom: .48, edge: .3, depthX: "10px", depthY: "25px", depthZ: "-40px", tilt: "rotateZ(-2deg)", light: "155deg", planeA: "polygon(0 0, 77% 0, 44% 57%, 17% 100%, 0 100%)", planeB: "polygon(68% 0, 100% 0, 100% 100%, 34% 100%, 54% 48%)" },
    fractal: { left: .46, right: .47, bottom: .58, edge: .52, depthX: "16px", depthY: "23px", depthZ: "-42px", tilt: "rotateZ(.5deg)", light: "142deg", planeA: "polygon(0 0, 48% 0, 27% 28%, 61% 52%, 20% 100%, 0 78%)", planeB: "polygon(68% 0, 100% 0, 100% 100%, 50% 100%, 72% 65%, 41% 43%)" },
    modular: { left: .31, right: .67, bottom: .32, edge: .48, depthX: "21px", depthY: "16px", depthZ: "-32px", tilt: "rotateZ(1.7deg)", light: "104deg", planeA: "polygon(0 0, 64% 0, 42% 100%, 0 100%)", planeB: "polygon(49% 0, 100% 0, 100% 82%, 78% 100%, 28% 100%)" },
    fourier: { left: .54, right: .39, bottom: .41, edge: .4, depthX: "9px", depthY: "20px", depthZ: "-38px", tilt: "rotateZ(-1.2deg)", light: "166deg", planeA: "polygon(0 0, 71% 0, 42% 100%, 0 86%)", planeB: "polygon(72% 0, 100% 0, 100% 100%, 58% 100%, 47% 54%)" },
    lorenz: { left: .61, right: .61, bottom: .29, edge: .56, depthX: "15px", depthY: "20px", depthZ: "-37px", tilt: "rotateZ(.2deg)", light: "138deg", planeA: "polygon(0 0, 50% 16%, 43% 100%, 0 86%)", planeB: "polygon(50% 16%, 100% 0, 100% 86%, 56% 100%)" },
    cellular: { left: .29, right: .49, bottom: .61, edge: .45, depthX: "18px", depthY: "25px", depthZ: "-34px", tilt: "rotateZ(.8deg)", light: "128deg", planeA: "polygon(0 0, 58% 0, 58% 28%, 31% 28%, 31% 74%, 0 74%)", planeB: "polygon(58% 0, 100% 0, 100% 100%, 69% 100%, 69% 51%, 43% 51%)" },
    ulam: { left: .44, right: .53, bottom: .37, edge: .62, depthX: "14px", depthY: "18px", depthZ: "-39px", tilt: "rotateZ(-.7deg)", light: "122deg", planeA: "polygon(0 0, 58% 0, 38% 48%, 0 100%)", planeB: "polygon(62% 0, 100% 0, 100% 100%, 58% 52%)" },
    rose: { left: .5, right: .43, bottom: .54, edge: .38, depthX: "11px", depthY: "23px", depthZ: "-40px", tilt: "rotateZ(-1.6deg)", light: "154deg", planeA: "polygon(0 0, 55% 0, 34% 47%, 52% 100%, 0 82%)", planeB: "polygon(48% 0, 100% 0, 100% 83%, 47% 100%, 64% 49%)" },
  };

  function injectEnhancementStyles() {
    const style = document.createElement("style");
    style.id = "desi-ten-worlds-styles";
    style.textContent = `
      :root { --extra-accent: 120, 255, 230; }
      .chapter-nav { max-width: min(70vw, 980px); overflow-x: auto; scrollbar-width: none; gap: clamp(.35rem, 1vw, 1rem); }
      .chapter-nav::-webkit-scrollbar { display: none; }
      .chapter-nav a { flex: 0 0 auto; white-space: nowrap; }
      .desi-world-divider { position: relative; padding: 5rem 0 1.5rem; text-align: center; }
      .desi-world-divider::before { content: ""; display: block; width: min(72vw, 760px); height: 1px; margin: 0 auto 2.5rem; background: linear-gradient(90deg, transparent, rgba(122,220,255,.55), transparent); }
      .desi-world-divider p { margin: 0; letter-spacing: .26em; font-size: .72rem; color: rgba(193,233,246,.66); }
      .desi-world-divider h2 { margin: .8rem auto 0; max-width: 780px; font-size: clamp(2rem, 5vw, 4.8rem); line-height: 1.08; font-weight: 430; }
      .desi-world-divider h2 em { color: #8fe9ff; font-style: normal; }
      .extra-lab .canvas-wrap { min-height: clamp(340px, 52vw, 620px); }
      .extra-lab canvas { width: 100%; height: 100%; display: block; }
      .lab-panel { position: relative; overflow: hidden; }
      .lab-crystal { position: absolute; z-index: 5; top: 3.4rem; right: 1.1rem; width: 58px; height: 76px; opacity: .76; pointer-events: none; filter: drop-shadow(0 0 16px rgba(var(--crystal-rgb), .45)); transform: rotate(7deg); transition: clip-path .65s ease, transform .65s ease; }
      .lab-crystal::before, .lab-crystal::after { content: ""; position: absolute; inset: 0; clip-path: var(--mini-shape); }
      .lab-crystal::before { background: linear-gradient(145deg, rgba(255,255,255,.42), rgba(var(--crystal-rgb),.17) 34%, rgba(3,17,28,.42) 72%, rgba(var(--crystal-rgb),.28)); border: 1px solid rgba(var(--crystal-rgb),.72); }
      .lab-crystal::after { inset: 8px 10px 15px 7px; background: linear-gradient(110deg, rgba(255,255,255,.38), transparent 38%, rgba(var(--crystal-rgb),.26)); opacity: .8; }
      .lab-crystal span { position: absolute; inset: 8% 14%; border-left: 1px solid rgba(255,255,255,.34); border-bottom: 1px solid rgba(var(--crystal-rgb),.36); transform: skewY(-18deg); }
      .shape-wave { --mini-shape: polygon(50% 0, 88% 22%, 100% 68%, 62% 100%, 15% 83%, 0 35%); }
      .shape-orbit { --mini-shape: polygon(50% 0, 82% 13%, 100% 50%, 82% 87%, 50% 100%, 18% 87%, 0 50%, 18% 13%); transform: rotate(16deg); }
      .shape-spiral { --mini-shape: polygon(46% 0, 86% 12%, 100% 44%, 81% 74%, 56% 100%, 20% 88%, 0 53%, 17% 17%); transform: rotate(-9deg); }
      .shape-fractal { --mini-shape: polygon(50% 0, 71% 21%, 100% 28%, 83% 55%, 94% 91%, 58% 83%, 34% 100%, 25% 67%, 0 50%, 23% 29%); }
      .shape-modular { --mini-shape: polygon(50% 0, 92% 19%, 83% 56%, 100% 86%, 58% 79%, 31% 100%, 21% 61%, 0 30%); transform: rotate(11deg); }
      .shape-fourier { --mini-shape: polygon(37% 0, 75% 8%, 100% 38%, 77% 61%, 79% 100%, 46% 81%, 12% 95%, 22% 55%, 0 26%); transform: rotate(-13deg); }
      .shape-lorenz { --mini-shape: polygon(50% 0, 68% 31%, 100% 18%, 82% 53%, 100% 88%, 60% 72%, 50% 100%, 40% 72%, 0 88%, 18% 53%, 0 18%, 32% 31%); }
      .shape-cellular { --mini-shape: polygon(21% 0, 79% 0, 79% 18%, 100% 18%, 100% 77%, 80% 77%, 80% 100%, 22% 100%, 22% 79%, 0 79%, 0 21%, 21% 21%); }
      .shape-ulam { --mini-shape: polygon(50% 0, 65% 24%, 100% 25%, 75% 50%, 100% 75%, 65% 76%, 50% 100%, 35% 76%, 0 75%, 25% 50%, 0 25%, 35% 24%); transform: rotate(9deg); }
      .shape-rose { --mini-shape: polygon(50% 0, 63% 27%, 91% 9%, 73% 38%, 100% 50%, 73% 62%, 91% 91%, 63% 73%, 50% 100%, 37% 73%, 9% 91%, 27% 62%, 0 50%, 27% 38%, 9% 9%, 37% 27%); }
      .crystal-prism { transition: transform .7s cubic-bezier(.2,.7,.2,1), filter .7s ease; }
      .crystal-prism .crystal-shard-body, .crystal-prism .crystal-shard-depth, .crystal-prism .crystal-topic-face { transition: clip-path .7s cubic-bezier(.2,.7,.2,1), border-radius .7s ease; }
      .crystal-prism[data-crystal-shape="wave"] .crystal-shard-body, .crystal-prism[data-crystal-shape="wave"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="wave"] .crystal-topic-face { clip-path: polygon(50% 0, 92% 17%, 100% 70%, 62% 100%, 13% 84%, 0 35%); }
      .crystal-prism[data-crystal-shape="orbit"] .crystal-shard-body, .crystal-prism[data-crystal-shape="orbit"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="orbit"] .crystal-topic-face { clip-path: polygon(50% 0, 82% 12%, 100% 50%, 82% 88%, 50% 100%, 18% 88%, 0 50%, 18% 12%); }
      .crystal-prism[data-crystal-shape="spiral"] .crystal-shard-body, .crystal-prism[data-crystal-shape="spiral"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="spiral"] .crystal-topic-face { clip-path: polygon(45% 0, 87% 9%, 100% 43%, 80% 72%, 57% 100%, 18% 88%, 0 54%, 15% 17%); }
      .crystal-prism[data-crystal-shape="fractal"] .crystal-shard-body, .crystal-prism[data-crystal-shape="fractal"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="fractal"] .crystal-topic-face { clip-path: polygon(50% 0, 70% 20%, 100% 28%, 83% 56%, 94% 92%, 58% 84%, 34% 100%, 24% 67%, 0 50%, 23% 29%); }
      .crystal-prism[data-crystal-shape="modular"] .crystal-shard-body, .crystal-prism[data-crystal-shape="modular"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="modular"] .crystal-topic-face { clip-path: polygon(50% 0, 92% 19%, 82% 56%, 100% 87%, 57% 79%, 31% 100%, 21% 61%, 0 30%); }
      .crystal-prism[data-crystal-shape="fourier"] .crystal-shard-body, .crystal-prism[data-crystal-shape="fourier"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="fourier"] .crystal-topic-face { clip-path: polygon(36% 0, 76% 8%, 100% 38%, 77% 61%, 80% 100%, 46% 81%, 12% 95%, 22% 55%, 0 26%); }
      .crystal-prism[data-crystal-shape="lorenz"] .crystal-shard-body, .crystal-prism[data-crystal-shape="lorenz"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="lorenz"] .crystal-topic-face { clip-path: polygon(50% 0, 68% 31%, 100% 18%, 82% 53%, 100% 88%, 60% 72%, 50% 100%, 40% 72%, 0 88%, 18% 53%, 0 18%, 32% 31%); }
      .crystal-prism[data-crystal-shape="cellular"] .crystal-shard-body, .crystal-prism[data-crystal-shape="cellular"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="cellular"] .crystal-topic-face { clip-path: polygon(20% 0, 80% 0, 80% 18%, 100% 18%, 100% 78%, 80% 78%, 80% 100%, 20% 100%, 20% 80%, 0 80%, 0 20%, 20% 20%); }
      .crystal-prism[data-crystal-shape="ulam"] .crystal-shard-body, .crystal-prism[data-crystal-shape="ulam"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="ulam"] .crystal-topic-face { clip-path: polygon(50% 0, 65% 24%, 100% 25%, 75% 50%, 100% 75%, 65% 76%, 50% 100%, 35% 76%, 0 75%, 25% 50%, 0 25%, 35% 24%); }
      .crystal-prism[data-crystal-shape="rose"] .crystal-shard-body, .crystal-prism[data-crystal-shape="rose"] .crystal-shard-depth, .crystal-prism[data-crystal-shape="rose"] .crystal-topic-face { clip-path: polygon(50% 0, 63% 27%, 91% 9%, 73% 38%, 100% 50%, 73% 62%, 91% 91%, 63% 73%, 50% 100%, 37% 73%, 9% 91%, 27% 62%, 0 50%, 27% 38%, 9% 9%, 37% 27%); }
      .crystal-prism[data-crystal-shape="orbit"], .crystal-prism[data-crystal-shape="ulam"] { transform: rotate(2deg) scale(.97); }
      .crystal-prism[data-crystal-shape="spiral"], .crystal-prism[data-crystal-shape="fourier"] { transform: rotate(-2.5deg) scale(.98); }
      .crystal-prism[data-crystal-shape="lorenz"] { transform: scale(1.03); }
      .crystal-prism[data-crystal-shape="cellular"] { transform: rotate(.5deg) scale(.94); }
      .crystal-theme-rail button { cursor: pointer; }
      .extra-readout { position: absolute; left: 1rem; bottom: 1rem; z-index: 4; display: flex; gap: .5rem; flex-wrap: wrap; pointer-events: none; }
      .extra-readout span { padding: .4rem .65rem; border: 1px solid rgba(140,220,245,.2); background: rgba(1,9,16,.66); backdrop-filter: blur(10px); font-size: .65rem; letter-spacing: .12em; color: rgba(205,240,250,.82); }
      .lesson-result { margin-top: 1rem; padding: .85rem 1rem; border-left: 2px solid rgba(var(--extra-accent),.72); background: rgba(var(--extra-accent),.055); color: rgba(221,244,250,.84); font-size: .88rem; line-height: 1.65; }
      .lesson-result strong { color: rgb(var(--extra-accent)); }
      @media (max-width: 980px) { .site-header { gap: .7rem; } .chapter-nav { max-width: 54vw; } .chapter-nav a { font-size: .68rem; } .chapter-nav a span { display: none; } .lab-crystal { width: 46px; height: 61px; right: .7rem; } }
      @media (max-width: 660px) { .chapter-nav { display: none; } .desi-world-divider { padding-top: 3rem; } .extra-lab .canvas-wrap { min-height: 330px; } }
    `;
    document.head.appendChild(style);
  }

  function chapterMarkup(theme, options) {
    const controls = options.controls.map((control) => `
      <label class="control" for="${control.id}">
        <span>${control.label} <small>${control.small}</small></span>
        <output id="${control.id}-out" for="${control.id}">${control.valueLabel}</output>
        <input id="${control.id}" type="range" min="${control.min}" max="${control.max}" step="${control.step || 1}" value="${control.value}" />
      </label>`).join("");
    return `
      <section id="${theme.id}" class="chapter section-shell ${Number(theme.number) % 2 === 0 ? "chapter-alt" : ""}" aria-labelledby="${theme.id}-title">
        <div class="chapter-index" aria-hidden="true"><span>${theme.number}</span><small>${theme.code}</small></div>
        <div class="chapter-grid">
          <div class="chapter-copy reveal">
            <p class="eyebrow"><span>${theme.number}</span> ${theme.title}</p>
            <h2 id="${theme.id}-title">${options.heading}</h2>
            <p class="chapter-intro">${options.intro}</p>
            <div class="formula formula-stacked" aria-label="${theme.title}公式">${options.formula}</div>
            <p class="challenge"><span>觀察任務</span>${options.challenge}</p>
            <p class="lesson-result" id="${theme.id}-result"><strong>目前觀察：</strong>${options.initialResult}</p>
          </div>
          <div class="lab-panel extra-lab reveal" style="--extra-accent:${theme.color.join(",")}">
            <div class="panel-head"><span>${theme.code}</span><span id="${theme.id}-telemetry">LIVE / ${theme.number}</span></div>
            <div class="canvas-wrap squareish"><canvas id="${theme.id}-canvas" role="img" aria-label="${options.aria}"></canvas><div class="extra-readout" id="${theme.id}-readout"></div></div>
            <div class="controls ${options.controls.length === 1 ? "controls-one" : options.controls.length === 2 ? "controls-two" : ""}" aria-label="${theme.title}參數">${controls}</div>
          </div>
        </div>
      </section>`;
  }

  function appendRemainingWorlds() {
    if ($("#modular")) return;
    const closing = $(".closing");
    if (!closing) return;
    const insertBefore = $("#system-note") || closing;
    const divider = document.createElement("div");
    divider.className = "desi-world-divider section-shell reveal";
    divider.innerHTML = `<p>ARCHIVE UNSEALED / SIX NEW FIELDS</p><h2>剩下的六枚水晶，<br /><em>現在也能被操作。</em></h2>`;
    insertBefore.before(divider);
    const specs = [
      { theme: themeById.get("modular"), heading: "圓周上的乘法，<br />會拉出看不見的曲線", intro: "把圓周分成 N 個點，再把第 k 點連到 mk mod N。線仍然是直的，群體卻會形成拋物線、心形與渦旋般的包絡。", formula: "<span>j = mk mod N</span><small>k = 0, 1, …, N − 1</small>", challenge: "把乘數從 2 慢慢調到 3，觀察心形如何轉成多瓣結構。", initialResult: "乘數 2 常形成心形包絡；增加乘數會提高纏繞與瓣數。", aria: "模乘圓周連線動畫，可調整圓周點數與乘數", controls: [{ id: "modular-points", label: "圓周點數", small: "POINTS N", min: 60, max: 360, step: 10, value: 180, valueLabel: "180" }, { id: "modular-multiplier", label: "乘數", small: "MULTIPLIER m", min: 100, max: 800, step: 5, value: 200, valueLabel: "2.00" }] },
      { theme: themeById.get("fourier"), heading: "複雜的輪廓，<br />其實是一群圓在合奏", intro: "傅立葉觀點把週期訊號拆成不同頻率的正弦波。旋轉向量依序首尾相接，最後一個端點便能重建波形。", formula: "<span>f(t) = Σ aₙe<sup>inωt</sup></span><small>幅度決定圓半徑，頻率決定轉速</small>", challenge: "把諧波數提高，觀察方波邊緣變得更陡，但仍保留細小振鈴。", initialResult: "諧波越多，重建輪廓越接近目標；不連續處會出現 Gibbs 振盪。", aria: "傅立葉旋轉向量與方波重建動畫", controls: [{ id: "fourier-harmonics", label: "奇次諧波", small: "HARMONICS", min: 1, max: 15, step: 1, value: 7, valueLabel: "7" }, { id: "fourier-speed", label: "演算速度", small: "SPEED", min: 20, max: 160, step: 5, value: 70, valueLabel: "0.70×" }] },
      { theme: themeById.get("lorenz"), heading: "規則完全確定，<br />未來仍然難以預測", intro: "Lorenz 方程沒有隨機數，卻對初始條件極度敏感。兩條只差一點點的軌跡，最後會在吸引子的雙翼間走向不同路徑。", formula: "<span>x′ = σ(y − x)</span><span>y′ = x(ρ − z) − y</span><span>z′ = xy − βz</span>", challenge: "把 ρ 調到 24 以下，再回到 28，觀察固定狀態如何轉成蝴蝶形混沌。", initialResult: "經典參數 σ=10、ρ=28、β=8/3 會形成雙翼吸引子。", aria: "Lorenz 混沌吸引子雙軌跡動畫", controls: [{ id: "lorenz-rho", label: "驅動強度", small: "RHO ρ", min: 100, max: 500, step: 1, value: 280, valueLabel: "28.0" }, { id: "lorenz-sigma", label: "對流速率", small: "SIGMA σ", min: 50, max: 180, step: 1, value: 100, valueLabel: "10.0" }] },
      { theme: themeById.get("cellular"), heading: "每格只看三個鄰居，<br />世界卻開始不可預測", intro: "一維細胞自動機從單列種子開始。每個新格只依照左、中、右三格決定亮暗，但數百列後會形成秩序、重複與混沌。", formula: "<span>sᵢ(t+1) = R(sᵢ₋₁,sᵢ,sᵢ₊₁)</span><small>八種鄰域狀態，由 0–255 的規則編碼</small>", challenge: "在 Rule 30、90、110 之間切換，找出混沌、碎形與可計算結構的差異。", initialResult: "Rule 30 偏向混沌；Rule 90 形成 Sierpiński 三角形；Rule 110 具有通用計算能力。", aria: "一維細胞自動機生成動畫", controls: [{ id: "cellular-rule", label: "規則編號", small: "RULE", min: 0, max: 255, step: 1, value: 30, valueLabel: "30" }, { id: "cellular-density", label: "初始密度", small: "SEED DENSITY", min: 0, max: 100, step: 1, value: 0, valueLabel: "單點" }] },
      { theme: themeById.get("ulam"), heading: "質數看似散落，<br />排成螺旋後卻出現斜線", intro: "把自然數沿方形螺旋排列，再只點亮質數。規律並不會直接告訴我們下一個質數在哪裡，卻會顯露二次多項式留下的長斜線。", formula: "<span>n = 1, 2, 3, …</span><span>點亮 n ∈ ℙ</span>", challenge: "提高數字上限，觀察短斜線是否逐漸連成更明顯的質數星帶。", initialResult: "斜線來自某些二次多項式在連續整數上產生較多質數。", aria: "Ulam 質數螺旋星圖", controls: [{ id: "ulam-limit", label: "數字上限", small: "LIMIT", min: 225, max: 6561, step: 112, value: 2025, valueLabel: "2025" }, { id: "ulam-size", label: "星點大小", small: "POINT SIZE", min: 50, max: 180, step: 5, value: 100, valueLabel: "1.00×" }] },
      { theme: themeById.get("rose"), heading: "半徑反覆呼吸，<br />一條線便開成花園", intro: "極座標曲線用角度決定方向、用函數值決定半徑。當半徑依正弦規律振盪，週期與正負號會共同決定花瓣數與旋轉方向。", formula: "<span>r(θ) = cos(kθ + φ)</span><small>k 為整數時形成封閉玫瑰線</small>", challenge: "比較奇數與偶數 k：奇數通常有 k 瓣，偶數通常有 2k 瓣。", initialResult: "k=7 形成七瓣玫瑰；相位 φ 會旋轉整朵花而不改變花瓣數。", aria: "可調花瓣數與相位的極座標玫瑰曲線", controls: [{ id: "rose-k", label: "頻率", small: "PETAL K", min: 1, max: 12, step: 1, value: 7, valueLabel: "7" }, { id: "rose-phase", label: "相位", small: "PHASE φ", min: 0, max: 360, step: 1, value: 0, valueLabel: "0°" }, { id: "rose-bloom", label: "呼吸幅度", small: "BLOOM", min: 70, max: 140, step: 1, value: 100, valueLabel: "1.00×" }] },
    ];
    specs.forEach((spec) => insertBefore.insertAdjacentHTML("beforebegin", chapterMarkup(spec.theme, spec)));
    const closingEm = $(".closing h2 em"); if (closingEm) closingEm.textContent = "出現的，是十個彼此不同的世界。";
    const footerNote = $("[data-footer-note]"); if (footerNote) footerNote.textContent = "十個主題皆以 HTML Canvas 即時生成 · 無外部影像素材";
  }

  function addNavigation() {
    const nav = $(".chapter-nav"); if (!nav) return;
    nav.dataset.navigationMode = "portfolio";
  }

  function addLabCrystals() {
    themes.forEach((theme) => { const panel = $(`#${theme.id} .lab-panel`); if (!panel || $(".lab-crystal", panel)) return; const crystal = document.createElement("div"); crystal.className = `lab-crystal shape-${theme.shape}`; crystal.style.setProperty("--crystal-rgb", theme.color.join(",")); crystal.setAttribute("aria-hidden", "true"); crystal.innerHTML = "<span></span>"; panel.appendChild(crystal); });
  }

  function safeContext(canvas, options = {}) { return canvas?.getContext("2d", { alpha: true, ...options }) || null; }
  function resizeCanvas(canvas, context, dprLimit = 2) { if (!canvas || !context) return { width: 1, height: 1, dpr: 1 }; const rect = canvas.getBoundingClientRect(); const width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 1)); const height = Math.max(1, Math.round(rect.height || canvas.clientHeight || 1)); const dpr = Math.min(window.devicePixelRatio || 1, dprLimit); const pixelWidth = Math.round(width * dpr); const pixelHeight = Math.round(height * dpr); if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; } context.setTransform(dpr, 0, 0, dpr, 0, 0); return { width, height, dpr }; }
  function requestRender(delay = 0) {
    if (document.hidden) return;
    if (delay > 0) {
      if (state.raf || state.renderTimer) return;
      state.renderTimer = setTimeout(() => {
        state.renderTimer = 0;
        requestRender();
      }, delay);
      return;
    }
    if (state.renderTimer) {
      clearTimeout(state.renderTimer);
      state.renderTimer = 0;
    }
    if (!state.raf) state.raf = requestAnimationFrame(animate);
  }
  function registerScene(id, draw, continuous = true) { const canvas = $(`#${id}-canvas`); const context = safeContext(canvas); if (!canvas || !context) return null; const scene = { id, canvas, context, draw, continuous, dirty: true, lastPaint: -Infinity, frameInterval: id === "ambient" ? 1000 / 30 : compactViewport.matches ? 1000 / 24 : 1000 / 30, metrics: { width: 1, height: 1, dpr: 1 }, data: {}, resize() { this.metrics = resizeCanvas(canvas, context, id === "fractal" ? 1.2 : compactViewport.matches ? 1 : 1.5); this.dirty = true; requestRender(); } }; scene.resize(); state.scenes.set(id, scene); if ("ResizeObserver" in window) new ResizeObserver(() => scene.resize()).observe(canvas); else window.addEventListener("resize", () => scene.resize(), { passive: true }); return scene; }
  function markDirty(id) { const scene = state.scenes.get(id); if (scene) scene.dirty = true; requestRender(); }
  function bindRange(id, formatter, onInput) { const input = $(`#${id}`); const output = $(`#${id}-out`); if (!input) return; const sync = () => { const value = Number(input.value); if (output) output.textContent = formatter(value); onInput?.(value); const sceneId = id.split("-").slice(0, -1).join("-") || id; markDirty(sceneId); }; input.addEventListener("input", sync, { passive: true }); sync(); }
  function drawGrid(context, width, height, spacing = 42, alpha = 0.08) { context.save(); context.strokeStyle = `rgba(126, 214, 242, ${alpha})`; context.lineWidth = 1; for (let x = 0; x <= width; x += spacing) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke(); } for (let y = 0; y <= height; y += spacing) { context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke(); } context.restore(); }
  function clearField(context, width, height, color = [80, 210, 245]) { context.clearRect(0, 0, width, height); const gradient = context.createRadialGradient(width * 0.52, height * 0.48, 0, width * 0.52, height * 0.48, Math.max(width, height) * 0.72); gradient.addColorStop(0, `rgba(${color.join(",")}, .09)`); gradient.addColorStop(0.45, "rgba(4, 28, 42, .24)"); gradient.addColorStop(1, "rgba(1, 7, 13, .9)"); context.fillStyle = gradient; context.fillRect(0, 0, width, height); }

  function setupMotionControl() {
    const button = $("#motion-toggle"); if (!button) return; const icon = $(".motion-icon", button); const label = $(".motion-label", button);
    const sync = () => { document.body.classList.toggle("motion-paused", state.paused); button.setAttribute("aria-pressed", String(state.paused)); if (icon) icon.textContent = state.paused ? "▶" : "Ⅱ"; if (label) label.textContent = state.paused ? "繼續動態" : "暫停動態"; state.scenes.forEach((scene) => (scene.dirty = true)); state.crystalTopicDirty = true; requestRender(); };
    button.addEventListener("click", () => { state.paused = !state.paused; sync(); });
    prefersReducedMotion.addEventListener?.("change", (event) => { if (event.matches) { state.paused = true; sync(); } }); sync();
  }

  function setupScrollAndReveal() {
    const progress = $("#scroll-progress"); const sections = $$("main section[id]"); const links = $$(".chapter-nav a"); let scheduled = false;
    const update = () => { const maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight); let active = "top"; const line = innerHeight * 0.45; for (const section of sections) { if (section.getBoundingClientRect().top <= line) active = section.id; else break; } const primaryLabs = new Set(["wave", "orbit", "spiral", "fractal"]); const deepLabs = new Set(["modular", "fourier", "lorenz", "cellular", "ulam", "rose"]); const target = active === "crystal-passage" ? "crystal-passage" : primaryLabs.has(active) ? "wave" : deepLabs.has(active) ? "modular" : active === "system-note" ? "system-note" : active; updateCrystalFromScroll(); /* layout reads above, style writes below */ links.forEach((link) => { const current = link.hash === `#${target}`; if (current === link.hasAttribute("aria-current")) return; if (current) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current"); }); if (progress) progress.style.transform = `scaleX(${clamp(scrollY / maxScroll, 0, 1).toFixed(4)})`; scheduled = false; };
    addEventListener("scroll", () => { if (!scheduled) { scheduled = true; requestAnimationFrame(update); } }, { passive: true });
    const observer = "IntersectionObserver" in window ? new IntersectionObserver((entries) => { entries.forEach((entry) => { if (entry.isIntersecting) { state.visible.add(entry.target.id); const scene = state.scenes.get(entry.target.id); if (scene) scene.dirty = true; if (entry.target.id === "crystal-passage") state.crystalTopicDirty = true; } else state.visible.delete(entry.target.id); }); requestRender(); }, { rootMargin: "-18% 0px -35% 0px", threshold: [0, .05, .25] }) : null;
    sections.forEach((section) => observer ? observer.observe(section) : state.visible.add(section.id));
    const revealObserver = "IntersectionObserver" in window ? new IntersectionObserver((entries, obs) => { entries.forEach((entry) => { if (!entry.isIntersecting) return; entry.target.classList.add("is-visible"); obs.unobserve(entry.target); }); }, { threshold: .07, rootMargin: "0px 0px -8% 0px" }) : null;
    $$(".reveal").forEach((item) => revealObserver ? revealObserver.observe(item) : item.classList.add("is-visible")); update();
  }

  function setupAmbientScene() {
    const canvas = $("#ambient-canvas"); const context = safeContext(canvas); if (!canvas || !context) return; let metrics = { width: 1, height: 1, dpr: 1 }; let particles = [];
    const reset = () => { metrics = resizeCanvas(canvas, context, 1.25); const count = clamp(Math.round((metrics.width * metrics.height) / 15000), 36, 110); particles = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), z: .2 + Math.random() * .8, speed: .012 + Math.random() * .045, drift: (Math.random() - .5) * .015, phase: Math.random() * TAU })); const scene = state.scenes.get("ambient"); if (scene) scene.dirty = true; requestRender(); };
    reset(); if ("ResizeObserver" in window) new ResizeObserver(reset).observe(canvas);
    // One pre-rendered glow sprite replaces a new radial gradient per particle
    // per frame; the layer sits at low opacity, so 20fps is plenty.
    const sprite = document.createElement("canvas"); sprite.width = sprite.height = 64;
    { const sc = sprite.getContext("2d"); const g = sc.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(205, 250, 255, 1)"); g.addColorStop(1, "rgba(70, 190, 230, 0)"); sc.fillStyle = g; sc.fillRect(0, 0, 64, 64); }
    let lastTime = 0;
    state.scenes.set("ambient", { id: "ambient", continuous: true, dirty: true, frameInterval: 1000 / 20, draw(time) { const delta = clamp(time - lastTime, 0, 100); lastTime = time; const { width, height } = metrics; context.clearRect(0, 0, width, height); const glow = context.createRadialGradient(width * .6, height * .42, 0, width * .6, height * .42, Math.max(width, height) * .7); glow.addColorStop(0, "rgba(40, 150, 190, .11)"); glow.addColorStop(1, "rgba(1, 7, 12, 0)"); context.fillStyle = glow; context.fillRect(0, 0, width, height); context.save(); context.globalCompositeOperation = "screen"; particles.forEach((particle) => { if (!state.paused) { particle.y += particle.speed * delta / 1000; particle.x += particle.drift * delta / 1000; particle.phase += delta * .001; } if (particle.y > 1.08 || particle.x < -.08 || particle.x > 1.08) { particle.y = -.05; particle.x = Math.random(); } const x = particle.x * width; const y = particle.y * height; const radius = (1 + particle.z * 2.4) * (1 + Math.sin(particle.phase) * .12) * 4; context.globalAlpha = .25 + particle.z * .42; context.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2); }); context.restore(); } });
  }

  function createDeck(force = false) { const key = "desi.crystal.deck.v4"; if (!force) { try { const stored = JSON.parse(sessionStorage.getItem(key) || "null"); if (stored?.length === 6 && stored.every((id) => themeById.has(id))) return stored.map((id) => themeById.get(id)); } catch {} } const ids = themes.map((theme) => theme.id); for (let i = ids.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } const selected = ids.slice(0, 6); try { sessionStorage.setItem(key, JSON.stringify(selected)); } catch {} return selected.map((id) => themeById.get(id)); }

  function applyCrystalFacetPreset(prism, shape) {
    if (!prism) return;
    const preset = FACET_PRESETS[shape] || FACET_PRESETS.wave;
    const values = {
      "--crystal-facet-left": preset.left,
      "--crystal-facet-right": preset.right,
      "--crystal-facet-bottom": preset.bottom,
      "--crystal-edge-alpha": preset.edge,
      "--crystal-depth-x": preset.depthX,
      "--crystal-depth-y": preset.depthY,
      "--crystal-depth-z": preset.depthZ,
      "--crystal-prism-tilt": preset.tilt,
      "--crystal-light-angle": preset.light,
      "--crystal-plane-a": preset.planeA,
      "--crystal-plane-b": preset.planeB,
    };
    Object.entries(values).forEach(([name, value]) => {
      prism.style.setProperty(name, String(value));
    });
  }

  function revealCrystalTopic(event) {
    const prism = $(".crystal-prism");
    const assembledShape = event.detail?.shape;
    if (!prism || (assembledShape && prism.dataset.crystalShape !== assembledShape)) return;
    prism.dataset.topicState = "revealed";
    if (state.paused || prefersReducedMotion.matches) return;
    prism.classList.remove("crystal-glint");
    requestAnimationFrame(() => prism.classList.add("crystal-glint"));
  }

  function setupCrystalPassage() {
    state.crystalDeck = createDeck(); const rail = $("#crystal-theme-rail"); const button = $("#crystal-reshuffle");
    $("#crystal-card-shell")?.addEventListener("crystal:assembled", revealCrystalTopic);
    if (rail) { rail.setAttribute("aria-hidden", "false"); rail.addEventListener("click", (event) => { const item = event.target.closest("[data-crystal-index]"); if (!item) return; setCrystalTheme(Number(item.dataset.crystalIndex), true); }); }
    button?.addEventListener("click", () => { state.crystalDeck = createDeck(true); state.crystalIndex = -1; setupCrystalPassageRail(); setCrystalTheme(0, false); const announcement = $("#crystal-draw-announcement"); if (announcement) announcement.textContent = `已重新抽取：${state.crystalDeck.map((theme) => theme.title).join("、")}`; });
    setupCrystalPassageRail(); setCrystalTheme(0, false);
    const canvas = $("#crystal-canvas"); const context = safeContext(canvas); if (canvas && context) { let metrics = resizeCanvas(canvas, context, 1.5); if ("ResizeObserver" in window) new ResizeObserver(() => { metrics = resizeCanvas(canvas, context, 1.5); const scene = state.scenes.get("crystal-field"); if (scene) scene.dirty = true; state.crystalTopicDirty = true; requestRender(); }).observe(canvas); state.scenes.set("crystal-field", { id: "crystal-field", continuous: true, dirty: true, draw(time) { if (!state.visible.has("crystal-passage")) return; drawCrystalField(context, metrics.width, metrics.height, time, state.crystalDeck[state.crystalIndex] || state.crystalDeck[0]); } }); }
  }
  function setupCrystalPassageRail() { const rail = $("#crystal-theme-rail"); if (!rail) return; rail.setAttribute("role", "group"); rail.setAttribute("aria-label", "已抽取的水晶主題"); rail.innerHTML = state.crystalDeck.map((theme, index) => `<button type="button" data-crystal-index="${index}" aria-label="查看${theme.title}" aria-pressed="false"><span>${theme.number}</span><small>${theme.label}</small></button>`).join(""); }
  function setCrystalTheme(index, fromClick) {
    if (!state.crystalDeck.length) return;
    index = clamp(index, 0, state.crystalDeck.length - 1);
    if (index === state.crystalIndex && !fromClick) return;
    state.crystalIndex = index;
    const theme = state.crystalDeck[index];
    const sequence = String(index + 1).padStart(2, "0");
    const fields = {
      "#crystal-number": `${sequence} / 06`,
      "#crystal-code": theme.code,
      "#crystal-title": theme.title,
      "#crystal-formula": theme.formula,
      "#crystal-signal": theme.signal,
      "#crystal-description": theme.description,
      "#crystal-face": `FACE ${sequence} / 06`,
      "#crystal-depth": `FACETS / 14 · ${(index / 5).toFixed(2)}`,
      "#crystal-phase": `SHAPE / ${theme.shape.toUpperCase()}`,
    };
    Object.entries(fields).forEach(([selector, value]) => {
      const node = $(selector);
      if (node) node.textContent = value;
    });

    const prism = $(".crystal-prism");
    const passage = $("#crystal-passage");
    if (prism) {
      prism.dataset.crystalShape = theme.shape;
      prism.dataset.topicState = "sealed";
      prism.style.setProperty("--crystal-rgb", theme.color.join(","));
      applyCrystalFacetPreset(prism, theme.shape);
    }
    if (passage) {
      passage.style.setProperty("--crystal-rgb", theme.color.join(","));
      if (document.body.classList.contains("is-crystal-archive")) {
        document.documentElement.style.setProperty("--scene-rgb", theme.color.join(","));
      }
    }

    $$("#crystal-theme-rail [data-crystal-index]").forEach((item, itemIndex) => {
      const active = itemIndex === index;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
      if (active) item.setAttribute("aria-current", "true");
      else item.removeAttribute("aria-current");
    });

    if (fromClick) {
      const announcement = $("#crystal-draw-announcement");
      if (announcement) announcement.textContent = `已切換到${theme.title}，公式 ${theme.formula}`;
    }
    state.crystalTopicDirty = true;
    requestRender();
  }
  function updateCrystalFromScroll() { const section = $("#crystal-passage"); if (!section || !state.crystalDeck.length) return; const rect = section.getBoundingClientRect(); const travel = Math.max(1, section.offsetHeight - innerHeight); const progress = clamp(-rect.top / travel, 0, .9999); setCrystalTheme(Math.min(5, Math.floor(progress * 6)), false); }
  function drawCrystalField(context, width, height, time, theme) { clearField(context, width, height, theme?.color || [100, 210, 245]); const color = theme?.color || [100, 210, 245]; context.save(); context.globalCompositeOperation = "screen"; for (let i = 0; i < 22; i += 1) { const phase = i * 2.399 + time * .00006; const orbit = Math.min(width, height) * (.16 + (i % 7) * .034); const x = width * .56 + Math.cos(phase * (1 + (i % 3) * .07)) * orbit * (1.5 + (i % 4) * .12); const y = height * .44 + Math.sin(phase * .83) * orbit; const size = 1.3 + (i % 5) * .8; context.fillStyle = `rgba(${color.join(",")}, ${.045 + (i % 4) * .02})`; context.beginPath(); context.moveTo(x, y - size * 3); context.lineTo(x + size * 1.8, y + size); context.lineTo(x, y + size * 3.4); context.lineTo(x - size * 1.2, y + size * .8); context.closePath(); context.fill(); } context.restore(); }

  function drawCrystalTopic(theme, time) {
    const canvas = $("#crystal-topic-canvas"); const context = safeContext(canvas); if (!canvas || !context || !theme) return; const { width, height } = resizeCanvas(canvas, context, 1.5); clearField(context, width, height, theme.color); context.save(); context.translate(width / 2, height / 2); context.strokeStyle = `rgba(${theme.color.join(",")}, .82)`; context.fillStyle = `rgba(${theme.color.join(",")}, .68)`; context.lineWidth = 1.2; context.globalCompositeOperation = "screen"; const radius = Math.min(width, height) * .32; const t = time * .001;
    if (theme.id === "wave") { for (let ring = 1; ring <= 11; ring += 1) { context.beginPath(); context.arc(-radius * .35, 0, (ring * radius / 11 + t * 10) % radius, 0, TAU); context.stroke(); context.beginPath(); context.arc(radius * .35, 0, (ring * radius / 11 + t * 10) % radius, 0, TAU); context.stroke(); } }
    else if (theme.id === "orbit") { context.beginPath(); for (let i = 0; i <= 500; i += 1) { const a = i / 500 * TAU; const x = Math.sin(3 * a + t * .15) * radius; const y = Math.sin(2 * a) * radius; i ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); }
    else if (theme.id === "spiral") { context.beginPath(); for (let i = 0; i < 500; i += 1) { const a = i / 500 * TAU * 6 + t * .15; const r = radius * .035 * Math.exp(.075 * a); const x = Math.cos(a) * r; const y = Math.sin(a) * r; i ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); }
    else if (theme.id === "fractal") { const random = mulberry32(0xD351); for (let i = 0; i < 2600; i += 1) { let x = 0, y = 0; const cx = -2 + random() * 3; const cy = -1.3 + random() * 2.6; let n = 0; while (x * x + y * y <= 4 && n < 28) { const nx = x * x - y * y + cx; y = 2 * x * y + cy; x = nx; n += 1; } if (n > 17) context.fillRect((cx + .5) * radius * .65, cy * radius * .7, 1.2, 1.2); } }
    else if (theme.id === "modular") { const points = 110; const m = 2 + Math.sin(t * .2) * .6; context.beginPath(); for (let k = 0; k < points; k += 1) { const a = k / points * TAU; const b = ((k * m) % points) / points * TAU; context.moveTo(Math.cos(a) * radius, Math.sin(a) * radius); context.lineTo(Math.cos(b) * radius, Math.sin(b) * radius); } context.globalAlpha = .24; context.stroke(); }
    else if (theme.id === "fourier") { let x = -radius * .6, y = 0; for (let n = 1; n <= 9; n += 2) { const r = radius * .52 * (4 / (Math.PI * n)); context.beginPath(); context.globalAlpha = .25; context.arc(x, y, r, 0, TAU); context.stroke(); x += Math.cos(n * t) * r; y += Math.sin(n * t) * r; } context.globalAlpha = 1; context.beginPath(); context.arc(x, y, 3, 0, TAU); context.fill(); }
    else if (theme.id === "lorenz") { const points = computeLorenz(10, 28, 8 / 3, 2500, .006); context.beginPath(); points.forEach((point, index) => { const x = point.x / 22 * radius; const y = (point.z - 25) / 28 * radius; index ? context.lineTo(x, y) : context.moveTo(x, y); }); context.stroke(); }
    else if (theme.id === "cellular") { const cols = 54; let row = new Uint8Array(cols); row[Math.floor(cols / 2)] = 1; const cell = radius * 2 / cols; for (let y = 0; y < 36; y += 1) { const next = new Uint8Array(cols); for (let x = 0; x < cols; x += 1) { if (row[x]) context.fillRect(-radius + x * cell, -radius * .7 + y * cell, cell * .85, cell * .85); const pattern = ((row[(x - 1 + cols) % cols] << 2) | (row[x] << 1) | row[(x + 1) % cols]); next[x] = (30 >> pattern) & 1; } row = next; } }
    else if (theme.id === "ulam") { const limit = 1089; const prime = sieve(limit); const coords = spiralCoordinates(limit); const scale = radius * 1.8 / Math.sqrt(limit); for (let n = 2; n <= limit; n += 1) { if (!prime[n]) continue; const point = coords[n]; context.fillRect(point.x * scale, point.y * scale, 1.6, 1.6); } }
    else if (theme.id === "rose") { context.beginPath(); for (let i = 0; i <= 1000; i += 1) { const a = i / 1000 * TAU; const r = radius * Math.cos(7 * a + t * .1); const x = Math.cos(a) * r; const y = Math.sin(a) * r; i ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); }
    context.restore();
  }

  function setupWave() {
    const scene = registerScene("wave", (scene, time) => {
      const { context, metrics, data } = scene;
      const { width, height } = metrics;
      clearField(context, width, height, [120, 255, 230]);
      const distance = Number($("#wave-distance")?.value || 116);
      const wavelength = Number($("#wave-length")?.value || 48);
      const phase = Number($("#wave-phase")?.value || 0) / 100 * Math.PI;
      const scale = Math.min(1, 520 / Math.max(width, height));
      const sampleW = Math.max(90, Math.round(width * scale));
      const sampleH = Math.max(70, Math.round(height * scale));
      if (!data.buffer || data.sampleW !== sampleW || data.sampleH !== sampleH) {
        data.sampleW = sampleW;
        data.sampleH = sampleH;
        data.buffer = document.createElement("canvas");
        data.buffer.width = sampleW;
        data.buffer.height = sampleH;
        data.bufferContext = data.buffer.getContext("2d");
        data.image = data.bufferContext.createImageData(sampleW, sampleH);
      }
      const image = data.image;
      const src1 = { x: sampleW / 2 - distance * scale / 2, y: sampleH / 2 };
      const src2 = { x: sampleW / 2 + distance * scale / 2, y: sampleH / 2 };
      const k = TAU / (wavelength * scale);
      const omega = time * .002;
      for (let y = 0; y < sampleH; y += 1) {
        for (let x = 0; x < sampleW; x += 1) {
          const d1 = Math.hypot(x - src1.x, y - src1.y);
          const d2 = Math.hypot(x - src2.x, y - src2.y);
          const value = (Math.sin(k * d1 - omega) + Math.sin(k * d2 - omega + phase)) * .5;
          const intensity = Math.round((value * .5 + .5) * 255);
          const pixel = (y * sampleW + x) * 4;
          image.data[pixel] = 12 + intensity * .22;
          image.data[pixel + 1] = 68 + intensity * .65;
          image.data[pixel + 2] = 92 + intensity * .72;
          image.data[pixel + 3] = 215;
        }
      }
      data.bufferContext.putImageData(image, 0, 0);
      context.imageSmoothingEnabled = true;
      context.globalAlpha = .9;
      context.drawImage(data.buffer, 0, 0, width, height);
      context.globalAlpha = 1;
      [width / 2 - distance / 2, width / 2 + distance / 2].forEach((x, index) => {
        context.fillStyle = index ? "rgba(255,218,151,.95)" : "rgba(130,255,233,.95)";
        context.beginPath();
        context.arc(x, height / 2, 4.5, 0, TAU);
        context.fill();
      });
    }, true);
    if (!scene) return;
    bindRange("wave-distance", String, () => markDirty("wave"));
    bindRange("wave-length", String, () => markDirty("wave"));
    bindRange("wave-phase", (v) => `${(v / 100).toFixed(2)}π`, () => markDirty("wave"));
  }

  function setupOrbit() {
    const scene = registerScene("orbit", (scene, time) => { const { context, metrics } = scene; const { width, height } = metrics; clearField(context, width, height, [112, 202, 255]); drawGrid(context, width, height, 44, .05); const a = Number($("#orbit-a")?.value || 3); const b = Number($("#orbit-b")?.value || 2); const phase = Number($("#orbit-phase")?.value || 90) * Math.PI / 180; const radius = Math.min(width, height) * .36; context.save(); context.translate(width / 2, height / 2); context.strokeStyle = "rgba(113, 214, 255, .92)"; context.shadowColor = "rgba(90, 205, 255, .75)"; context.shadowBlur = 14; context.lineWidth = 1.8; context.beginPath(); for (let i = 0; i <= 1800; i += 1) { const t = i / 1800 * TAU; const x = Math.sin(a * t + phase + time * .00008) * radius; const y = Math.sin(b * t) * radius; i ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); const markerT = time * .00055; const mx = Math.sin(a * markerT + phase) * radius; const my = Math.sin(b * markerT) * radius; context.fillStyle = "rgba(228, 255, 255, .95)"; context.beginPath(); context.arc(mx, my, 4, 0, TAU); context.fill(); context.restore(); const ratio = $("#orbit-ratio"); if (ratio) ratio.textContent = `RATIO / ${a}:${b}`; }, true);
    if (!scene) return; bindRange("orbit-a", String, () => markDirty("orbit")); bindRange("orbit-b", String, () => markDirty("orbit")); bindRange("orbit-phase", (v) => `${v}°`, () => markDirty("orbit")); $$('[data-orbit]').forEach((button) => button.addEventListener("click", () => { const [a, b] = button.dataset.orbit.split(",").map(Number); $("#orbit-a").value = a; $("#orbit-b").value = b; $("#orbit-a").dispatchEvent(new Event("input")); $("#orbit-b").dispatchEvent(new Event("input")); }));
  }

  function setupSpiral() {
    const scene = registerScene("spiral", (scene, time) => { const { context, metrics } = scene; const { width, height } = metrics; clearField(context, width, height, [243, 216, 145]); drawGrid(context, width, height, 48, .035); const growth = Number($("#spiral-growth")?.value || 128) / 100; const turns = Number($("#spiral-turns")?.value || 6); const b = growth === 1 ? 0 : 2 * Math.log(growth) / Math.PI; const maxAngle = turns * TAU; const startRadius = Math.min(width, height) * .012; const targetRadius = Math.min(width, height) * .42; const scale = b === 0 ? 1 : targetRadius / (startRadius * Math.exp(b * maxAngle)); context.save(); context.translate(width / 2, height / 2); context.rotate(time * .00004); context.strokeStyle = "rgba(246, 217, 143, .94)"; context.shadowColor = "rgba(246, 199, 90, .62)"; context.shadowBlur = 13; context.lineWidth = 2; context.beginPath(); for (let i = 0; i <= 2200; i += 1) { const angle = i / 2200 * maxAngle; const radius = b === 0 ? targetRadius * .65 : startRadius * Math.exp(b * angle) * scale; const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius; i ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); for (let quarter = 0; quarter <= turns * 4; quarter += 1) { const angle = quarter * Math.PI / 2; const radius = b === 0 ? targetRadius * .65 : startRadius * Math.exp(b * angle) * scale; context.fillStyle = `rgba(255, 241, 185, ${.28 + quarter / (turns * 4) * .65})`; context.beginPath(); context.arc(Math.cos(angle) * radius, Math.sin(angle) * radius, 2.3, 0, TAU); context.fill(); } context.restore(); }, true);
    if (!scene) return; bindRange("spiral-growth", (v) => `${(v / 100).toFixed(2)}×`, () => markDirty("spiral")); bindRange("spiral-turns", String, () => markDirty("spiral")); $("#golden-spiral")?.addEventListener("click", () => { $("#spiral-growth").value = 162; $("#spiral-growth").dispatchEvent(new Event("input")); });
  }

  // Shared by the main thread (fallback) and the worker (via toString()).
  function renderMandelbrot({ centerX, centerY, zoom, iterations, width, height }) {
    const stops = [[0, 3, 9, 16], [.3, 8, 34, 50], [.55, 24, 104, 122], [.74, 78, 196, 204], [.88, 176, 240, 230], [1, 246, 238, 214]];
    const lut = new Uint8ClampedArray(1024 * 3);
    for (let i = 0; i < 1024; i += 1) {
      const t = i / 1023;
      let k = 0;
      while (k < stops.length - 2 && t > stops[k + 1][0]) k += 1;
      const [t0, r0, g0, b0] = stops[k];
      const [t1, r1, g1, b1] = stops[k + 1];
      const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
      const e = f * f * (3 - 2 * f);
      lut[i * 3] = r0 + (r1 - r0) * e;
      lut[i * 3 + 1] = g0 + (g1 - g0) * e;
      lut[i * 3 + 2] = b0 + (b1 - b0) * e;
    }
    const pixels = new Uint8ClampedArray(width * height * 4);
    const smoothValues = new Float32Array(width * height);
    const spanY = 2.7 / zoom;
    const spanX = spanY * (width / height);
    let minimum = iterations;
    for (let py = 0; py < height; py += 1) {
      const cy = centerY + (py / height - .5) * spanY;
      for (let px = 0; px < width; px += 1) {
        const cx = centerX + (px / width - .5) * spanX;
        let x = 0, y = 0, x2 = 0, y2 = 0, n = 0;
        while (x2 + y2 <= 4 && n < iterations) { y = 2 * x * y + cy; x = x2 - y2 + cx; x2 = x * x; y2 = y * y; n += 1; }
        let smooth = -1;
        if (n < iterations) {
          smooth = Math.max(0, n + 1 - Math.log2(Math.log2(Math.max(2.0001, x2 + y2))));
          if (smooth < minimum) minimum = smooth;
        }
        smoothValues[py * width + px] = smooth;
      }
    }
    // Normalise against the earliest escape in this frame so deep zooms, where
    // every point escapes late, keep the same contrast as the overview.
    const range = Math.max(1, iterations - minimum);
    for (let i = 0; i < smoothValues.length; i += 1) {
      const index = i * 4;
      const smooth = smoothValues[i];
      if (smooth < 0) {
        pixels[index] = 1; pixels[index + 1] = 4; pixels[index + 2] = 9;
      } else {
        const t = Math.pow(Math.min(1, (smooth - minimum) / range), .5);
        const c = Math.round(t * 1023) * 3;
        pixels[index] = lut[c]; pixels[index + 1] = lut[c + 1]; pixels[index + 2] = lut[c + 2];
      }
      pixels[index + 3] = 255;
    }
    return pixels;
  }
  function createFractalWorker() {
    if (!("Worker" in window) || !("Blob" in window)) return null;
    try {
      const source = `const renderMandelbrot = ${renderMandelbrot.toString()};
self.onmessage = ({ data }) => { const pixels = renderMandelbrot(data); self.postMessage({ id: data.id, key: data.key, width: data.width, height: data.height, pixels: pixels.buffer }, [pixels.buffer]); };`;
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      const worker = new Worker(url);
      worker.addEventListener("error", () => worker.terminate(), { once: true });
      return worker;
    } catch {
      return null;
    }
  }
  function setupFractal() {
    // Escape-time iteration runs in a worker so deep zooms never freeze
    // scrolling or input; the last finished image is reused for resizes.
    let fractalWorker = createFractalWorker();
    fractalWorker?.addEventListener("error", () => {
      // e.g. a CSP that forbids blob: workers — fall back to the main thread.
      fractalWorker = null;
      fractalPendingKey = "";
      markDirty("fractal");
    }, { once: true });
    const fractalBuffer = document.createElement("canvas");
    const fractalBufferContext = fractalBuffer.getContext("2d");
    let fractalJob = 0;
    let fractalShownKey = "";
    let fractalPendingKey = "";
    const paintFractal = (scene) => {
      const { context, metrics } = scene;
      context.clearRect(0, 0, metrics.width, metrics.height);
      if (!fractalBuffer.width) return;
      context.imageSmoothingEnabled = true;
      context.drawImage(fractalBuffer, 0, 0, metrics.width, metrics.height);
    };
    const acceptFractalImage = (scene, key, width, height, pixels) => {
      if (fractalBuffer.width !== width || fractalBuffer.height !== height) {
        fractalBuffer.width = width;
        fractalBuffer.height = height;
      }
      fractalBufferContext.putImageData(new ImageData(pixels, width, height), 0, 0);
      fractalShownKey = key;
      paintFractal(scene);
      const status = $("#fractal-status");
      if (status) status.textContent = "FIELD READY";
    };
    const scene = registerScene("fractal", (scene) => {
      const { metrics, data } = scene;
      const { width, height } = metrics;
      const iterations = Number($("#fractal-iterations")?.value || 90);
      const centerX = data.centerX ?? -0.75;
      const centerY = data.centerY ?? 0;
      const zoom = data.zoom ?? 1;
      const sampleW = Math.min(620, Math.max(220, Math.round(width * .72)));
      const sampleH = Math.max(170, Math.round(sampleW * height / width));
      const key = [sampleW, sampleH, centerX, centerY, zoom, iterations].join("|");
      const coords = $("#fractal-coords");
      if (coords) coords.textContent = `X ${centerX.toFixed(4)} / Y ${centerY.toFixed(4)} / Z ${zoom.toFixed(2)}`;
      paintFractal(scene);
      if (key === fractalShownKey || key === fractalPendingKey) return;
      const job = { centerX, centerY, zoom, iterations, width: sampleW, height: sampleH };
      if (fractalWorker) {
        fractalPendingKey = key;
        fractalJob += 1;
        const status = $("#fractal-status");
        if (status) status.textContent = "RENDERING…";
        fractalWorker.postMessage({ id: fractalJob, key, ...job });
        fractalWorker.onmessage = ({ data: result }) => {
          if (result.id !== fractalJob) return;
          fractalPendingKey = "";
          acceptFractalImage(scene, result.key, result.width, result.height, new Uint8ClampedArray(result.pixels));
        };
      } else {
        acceptFractalImage(scene, key, sampleW, sampleH, renderMandelbrot(job));
      }
    }, false);
    if (!scene) return; scene.data = { centerX: -0.75, centerY: 0, zoom: 1 }; bindRange("fractal-iterations", String, () => markDirty("fractal")); const canvas = scene.canvas; const zoomAt = (xRatio, yRatio, factor) => { const aspect = scene.metrics.width / scene.metrics.height; const spanY = 2.7 / scene.data.zoom; const spanX = spanY * aspect; scene.data.centerX += (xRatio - .5) * spanX; scene.data.centerY += (yRatio - .5) * spanY; scene.data.zoom *= factor; scene.dirty = true; }; canvas.addEventListener("click", (event) => { const rect = canvas.getBoundingClientRect(); zoomAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, 2); }); const actions = { "zoom-in": () => { scene.data.zoom *= 1.6; scene.dirty = true; }, "zoom-out": () => { scene.data.zoom /= 1.6; scene.dirty = true; }, reset: () => { Object.assign(scene.data, { centerX: -0.75, centerY: 0, zoom: 1 }); scene.dirty = true; }, cardioid: () => { Object.assign(scene.data, { centerX: -0.28, centerY: 0, zoom: 2.6 }); scene.dirty = true; }, seahorse: () => { Object.assign(scene.data, { centerX: -0.743643, centerY: 0.131825, zoom: 90 }); scene.dirty = true; } }; $$('[data-fractal]').forEach((button) => button.addEventListener("click", () => actions[button.dataset.fractal]?.())); canvas.addEventListener("keydown", (event) => { const step = .18 / scene.data.zoom; if (event.key === "ArrowLeft") scene.data.centerX -= step; else if (event.key === "ArrowRight") scene.data.centerX += step; else if (event.key === "ArrowUp") scene.data.centerY -= step; else if (event.key === "ArrowDown") scene.data.centerY += step; else if (["+", "="].includes(event.key)) scene.data.zoom *= 1.5; else if (event.key === "-") scene.data.zoom /= 1.5; else if (event.key === "Home") Object.assign(scene.data, { centerX: -0.75, centerY: 0, zoom: 1 }); else return; event.preventDefault(); scene.dirty = true; requestRender(); });
  }

  function setupModular() {
    const scene = registerScene("modular", (scene, time) => { const { context, metrics } = scene; const { width, height } = metrics; const points = Number($("#modular-points")?.value || 180); const baseMultiplier = Number($("#modular-multiplier")?.value || 200) / 100; const multiplier = baseMultiplier + (state.paused ? 0 : Math.sin(time * .00035) * .12); clearField(context, width, height, [255, 143, 190]); const radius = Math.min(width, height) * .4; context.save(); context.translate(width / 2, height / 2); context.strokeStyle = "rgba(255, 143, 190, .18)"; context.lineWidth = .75; context.beginPath(); for (let k = 0; k < points; k += 1) { const a = k / points * TAU - Math.PI / 2; const b = ((k * multiplier) % points) / points * TAU - Math.PI / 2; context.moveTo(Math.cos(a) * radius, Math.sin(a) * radius); context.lineTo(Math.cos(b) * radius, Math.sin(b) * radius); } context.stroke(); context.strokeStyle = "rgba(255, 215, 235, .52)"; context.beginPath(); context.arc(0, 0, radius, 0, TAU); context.stroke(); context.restore(); $("#modular-telemetry").textContent = `m ${multiplier.toFixed(2)} / N ${points}`; $("#modular-readout").innerHTML = `<span>CHORDS / ${points}</span><span>m / ${multiplier.toFixed(2)}</span>`; const result = $("#modular-result"); if (result) result.innerHTML = `<strong>目前觀察：</strong>${baseMultiplier < 2.5 ? "接近乘數 2，包絡線呈現心形結構。" : baseMultiplier < 4 ? "乘數提高，圓周連線形成多瓣與交錯包絡。" : "高乘數讓連線密度增加，局部圖形開始重複與折返。"}`; }, true);
    if (!scene) return; bindRange("modular-points", String, () => markDirty("modular")); bindRange("modular-multiplier", (v) => (v / 100).toFixed(2), () => markDirty("modular"));
  }

  function setupFourier() {
    const trace = []; const scene = registerScene("fourier", (scene, time) => { const { context, metrics } = scene; const { width, height } = metrics; const count = Number($("#fourier-harmonics")?.value || 7); const speed = Number($("#fourier-speed")?.value || 70) / 100; clearField(context, width, height, [255, 191, 110]); drawGrid(context, width, height, 48, .04); const baseX = width * .28; const baseY = height * .5; const amplitude = Math.min(width, height) * .23; let x = baseX, y = baseY; const phase = time * .0011 * speed; context.save(); for (let i = 0; i < count; i += 1) { const n = i * 2 + 1; const radius = amplitude * 4 / (Math.PI * n); context.strokeStyle = `rgba(255, 199, 120, ${.18 + .34 / (i + 1)})`; context.lineWidth = 1; context.beginPath(); context.arc(x, y, radius, 0, TAU); context.stroke(); const nx = x + Math.cos(n * phase) * radius; const ny = y + Math.sin(n * phase) * radius; context.strokeStyle = "rgba(255,235,194,.72)"; context.beginPath(); context.moveTo(x, y); context.lineTo(nx, ny); context.stroke(); x = nx; y = ny; } trace.unshift(y); if (trace.length > Math.max(140, width * .55)) trace.pop(); const graphX = width * .54; context.strokeStyle = "rgba(255, 220, 151, .9)"; context.lineWidth = 1.8; context.beginPath(); trace.forEach((value, index) => { const px = graphX + index; index ? context.lineTo(px, value) : context.moveTo(px, value); }); context.stroke(); context.strokeStyle = "rgba(255,245,215,.42)"; context.beginPath(); context.moveTo(x, y); context.lineTo(graphX, y); context.stroke(); context.fillStyle = "rgba(255,248,226,.95)"; context.beginPath(); context.arc(x, y, 3.7, 0, TAU); context.fill(); context.restore(); $("#fourier-telemetry").textContent = `HARMONICS / ${count}`; $("#fourier-readout").innerHTML = `<span>ODD TERMS / ${count}</span><span>SPEED / ${speed.toFixed(2)}×</span>`; }, true);
    if (!scene) return; bindRange("fourier-harmonics", String, () => { trace.length = 0; markDirty("fourier"); }); bindRange("fourier-speed", (v) => `${(v / 100).toFixed(2)}×`, () => markDirty("fourier"));
  }

  function computeLorenz(sigma, rho, beta, count, dt, start = { x: .1, y: 0, z: 0 }) { const points = []; let { x, y, z } = start; for (let i = 0; i < count + 700; i += 1) { const dx = sigma * (y - x); const dy = x * (rho - z) - y; const dz = x * y - beta * z; x += dx * dt; y += dy * dt; z += dz * dt; if (i > 700) points.push({ x, y, z }); } return points; }
  function setupLorenz() {
    const scene = registerScene("lorenz", (scene, time) => { const { context, metrics, data } = scene; const { width, height } = metrics; const rho = Number($("#lorenz-rho")?.value || 280) / 10; const sigma = Number($("#lorenz-sigma")?.value || 100) / 10; if (data.rho !== rho || data.sigma !== sigma || !data.pointsA) { data.rho = rho; data.sigma = sigma; data.pointsA = computeLorenz(sigma, rho, 8 / 3, 5200, .0055, { x: .1, y: 0, z: 0 }); data.pointsB = computeLorenz(sigma, rho, 8 / 3, 5200, .0055, { x: .1001, y: 0, z: 0 }); } clearField(context, width, height, [95, 245, 175]); const radius = Math.min(width, height) * .36; const visibleCount = Math.min(data.pointsA.length, 850 + Math.floor((time * .08) % 3500)); const start = Math.max(0, visibleCount - 1700); const drawPath = (points, color, offset = 0) => { context.save(); context.translate(width / 2, height * .54); context.rotate(Math.sin(time * .00009) * .07); context.strokeStyle = color; context.lineWidth = 1.1; context.beginPath(); for (let i = start; i < visibleCount; i += 1) { const point = points[(i + offset) % points.length]; const px = point.x / 22 * radius; const py = (point.z - 25) / 27 * radius; i === start ? context.moveTo(px, py) : context.lineTo(px, py); } context.stroke(); context.restore(); }; drawPath(data.pointsA, "rgba(101,255,187,.74)"); drawPath(data.pointsB, "rgba(145,213,255,.38)", 3); const divergenceIndex = Math.min(visibleCount - 1, 2500); const a = data.pointsA[divergenceIndex]; const b = data.pointsB[divergenceIndex]; const divergence = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); $("#lorenz-telemetry").textContent = `ρ ${rho.toFixed(1)} / σ ${sigma.toFixed(1)}`; $("#lorenz-readout").innerHTML = `<span>DIVERGENCE / ${divergence.toFixed(3)}</span><span>β / 2.667</span>`; const result = $("#lorenz-result"); if (result) result.innerHTML = `<strong>目前觀察：</strong>${rho < 24.7 ? "軌跡較容易收斂到穩定狀態，雙翼混沌尚未充分形成。" : "軌跡在雙翼間不規則切換；極小初始差異逐步被放大。"}`; }, true);
    if (!scene) return; bindRange("lorenz-rho", (v) => (v / 10).toFixed(1), () => markDirty("lorenz")); bindRange("lorenz-sigma", (v) => (v / 10).toFixed(1), () => markDirty("lorenz"));
  }

  function mulberry32(seed) { return () => { let t = seed += 0x6d2b79f5; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function setupCellular() {
    const scene = registerScene("cellular", (scene) => { const { context, metrics } = scene; const { width, height } = metrics; const rule = Number($("#cellular-rule")?.value || 30); const density = Number($("#cellular-density")?.value || 0) / 100; clearField(context, width, height, [120, 170, 255]); const cols = clamp(Math.floor(width / 5), 64, 180); const rows = clamp(Math.floor(height / 5), 55, 150); const cellW = width / cols; const cellH = height / rows; let row = new Uint8Array(cols); if (density <= .01) row[Math.floor(cols / 2)] = 1; else { const seeded = mulberry32(Math.round(density * 100000) + rule * 37); for (let i = 0; i < cols; i += 1) row[i] = seeded() < density ? 1 : 0; } context.fillStyle = "rgba(130, 190, 255, .82)"; for (let y = 0; y < rows; y += 1) { const next = new Uint8Array(cols); for (let x = 0; x < cols; x += 1) { if (row[x]) context.fillRect(x * cellW, y * cellH, Math.max(1, cellW - .45), Math.max(1, cellH - .45)); const left = row[(x - 1 + cols) % cols]; const center = row[x]; const right = row[(x + 1) % cols]; const pattern = (left << 2) | (center << 1) | right; next[x] = (rule >> pattern) & 1; } row = next; } $("#cellular-telemetry").textContent = `RULE / ${rule}`; $("#cellular-readout").innerHTML = `<span>BINARY / ${rule.toString(2).padStart(8, "0")}</span><span>ROWS / ${rows}</span>`; const descriptions = rule === 30 ? "Rule 30 產生左右不對稱的混沌紋理。" : rule === 90 ? "Rule 90 由 XOR 關係生成 Sierpiński 三角形。" : rule === 110 ? "Rule 110 同時具有規則背景與移動結構，可支援通用計算。" : "不同八位元規則會落在均勻、週期、混沌或複雜四類行為之間。"; $("#cellular-result").innerHTML = `<strong>目前觀察：</strong>${descriptions}`; }, false);
    if (!scene) return; bindRange("cellular-rule", String, () => markDirty("cellular")); bindRange("cellular-density", (v) => v === 0 ? "單點" : `${v}%`, () => markDirty("cellular"));
  }

  function sieve(limit) { const prime = new Uint8Array(limit + 1); prime.fill(1, 2); for (let p = 2; p * p <= limit; p += 1) { if (!prime[p]) continue; for (let multiple = p * p; multiple <= limit; multiple += p) prime[multiple] = 0; } return prime; }
  function spiralCoordinates(limit) { const coords = Array(limit + 1); let x = 0, y = 0, dx = 1, dy = 0, segmentLength = 1, segmentPassed = 0, turns = 0; for (let n = 1; n <= limit; n += 1) { coords[n] = { x, y }; x += dx; y += dy; segmentPassed += 1; if (segmentPassed === segmentLength) { segmentPassed = 0; [dx, dy] = [-dy, dx]; turns += 1; if (turns % 2 === 0) segmentLength += 1; } } return coords; }
  function setupUlam() {
    const scene = registerScene("ulam", (scene) => { const { context, metrics } = scene; const { width, height } = metrics; const requested = Number($("#ulam-limit")?.value || 2025); const side = Math.max(15, Math.floor(Math.sqrt(requested)) | 1); const limit = side * side; const sizeScale = Number($("#ulam-size")?.value || 100) / 100; const prime = sieve(limit); const coords = spiralCoordinates(limit); clearField(context, width, height, [242, 248, 181]); const scale = Math.min(width, height) * .78 / side; context.save(); context.translate(width / 2, height / 2); context.fillStyle = "rgba(245, 252, 190, .88)"; context.shadowColor = "rgba(240, 250, 160, .42)"; context.shadowBlur = Math.max(1, scale * .7); let count = 0; for (let n = 2; n <= limit; n += 1) { if (!prime[n]) continue; const point = coords[n]; const size = clamp(scale * .55 * sizeScale, .8, 5); context.fillRect(point.x * scale - size / 2, -point.y * scale - size / 2, size, size); count += 1; } context.restore(); $("#ulam-telemetry").textContent = `LIMIT / ${limit}`; $("#ulam-readout").innerHTML = `<span>PRIMES / ${count}</span><span>DENSITY / ${(count / limit * 100).toFixed(1)}%</span>`; $("#ulam-result").innerHTML = `<strong>目前觀察：</strong>在 1 到 ${limit} 中共有 ${count} 個質數；星點密度下降，但斜向排列仍會局部出現。`; }, false);
    if (!scene) return; bindRange("ulam-limit", String, () => markDirty("ulam")); bindRange("ulam-size", (v) => `${(v / 100).toFixed(2)}×`, () => markDirty("ulam"));
  }

  function setupRose() {
    const scene = registerScene("rose", (scene, time) => { const { context, metrics } = scene; const { width, height } = metrics; const k = Number($("#rose-k")?.value || 7); const phase = Number($("#rose-phase")?.value || 0) * Math.PI / 180; const bloom = Number($("#rose-bloom")?.value || 100) / 100; clearField(context, width, height, [224, 126, 255]); drawGrid(context, width, height, 54, .035); const radius = Math.min(width, height) * .37 * bloom; context.save(); context.translate(width / 2, height / 2); context.rotate(state.paused ? 0 : Math.sin(time * .00018) * .045); context.strokeStyle = "rgba(229, 142, 255, .92)"; context.shadowColor = "rgba(210, 90, 255, .58)"; context.shadowBlur = 16; context.lineWidth = 1.8; context.beginPath(); for (let i = 0; i <= 2600; i += 1) { const angle = i / 2600 * TAU; const r = radius * Math.cos(k * angle + phase); const x = Math.cos(angle) * r; const y = Math.sin(angle) * r; i ? context.lineTo(x, y) : context.moveTo(x, y); } context.stroke(); context.restore(); const petals = k % 2 === 0 ? k * 2 : k; $("#rose-telemetry").textContent = `PETALS / ${petals}`; $("#rose-readout").innerHTML = `<span>k / ${k}</span><span>φ / ${Math.round(phase * 180 / Math.PI)}°</span>`; $("#rose-result").innerHTML = `<strong>目前觀察：</strong>k=${k} 為${k % 2 ? "奇數" : "偶數"}，因此形成 ${petals} 片花瓣；相位只會旋轉花形。`; }, true);
    if (!scene) return; bindRange("rose-k", String, () => markDirty("rose")); bindRange("rose-phase", (v) => `${v}°`, () => markDirty("rose")); bindRange("rose-bloom", (v) => `${(v / 100).toFixed(2)}×`, () => markDirty("rose"));
  }

  function setupGlobalActions() {
    const defaults = { "wave-distance": 116, "wave-length": 48, "wave-phase": 0, "orbit-a": 3, "orbit-b": 2, "orbit-phase": 90, "spiral-growth": 128, "spiral-turns": 6, "fractal-iterations": 90, "modular-points": 180, "modular-multiplier": 200, "fourier-harmonics": 7, "fourier-speed": 70, "lorenz-rho": 280, "lorenz-sigma": 100, "cellular-rule": 30, "cellular-density": 0, "ulam-limit": 2025, "ulam-size": 100, "rose-k": 7, "rose-phase": 0, "rose-bloom": 100 };
    const applyValues = (values) => { Object.entries(values).forEach(([id, value]) => { const input = $(`#${id}`); if (!input) return; input.value = value; input.dispatchEvent(new Event("input")); }); const fractal = state.scenes.get("fractal"); if (fractal) Object.assign(fractal.data, { centerX: -0.75, centerY: 0, zoom: 1 }); state.scenes.forEach((scene) => (scene.dirty = true)); };
    $("#randomize-all")?.addEventListener("click", () => { applyValues({ "wave-distance": 60 + Math.round(Math.random() * 150), "wave-length": 22 + Math.round(Math.random() * 64), "wave-phase": Math.round(Math.random() * 200), "orbit-a": 1 + Math.round(Math.random() * 7), "orbit-b": 1 + Math.round(Math.random() * 7), "orbit-phase": Math.round(Math.random() * 360), "spiral-growth": 100 + Math.round(Math.random() * 100), "spiral-turns": 3 + Math.round(Math.random() * 6), "fractal-iterations": 50 + Math.round(Math.random() * 12) * 10, "modular-points": 80 + Math.round(Math.random() * 24) * 10, "modular-multiplier": 120 + Math.round(Math.random() * 650), "fourier-harmonics": 2 + Math.round(Math.random() * 13), "fourier-speed": 30 + Math.round(Math.random() * 120), "lorenz-rho": 180 + Math.round(Math.random() * 250), "lorenz-sigma": 60 + Math.round(Math.random() * 100), "cellular-rule": Math.round(Math.random() * 255), "cellular-density": Math.random() > .5 ? 0 : 10 + Math.round(Math.random() * 60), "ulam-limit": 337 + Math.round(Math.random() * 48) * 112, "ulam-size": 70 + Math.round(Math.random() * 90), "rose-k": 2 + Math.round(Math.random() * 10), "rose-phase": Math.round(Math.random() * 360), "rose-bloom": 80 + Math.round(Math.random() * 50) }); state.crystalDeck = createDeck(true); state.crystalIndex = -1; setupCrystalPassageRail(); setCrystalTheme(0, false); });
    $("#restart-all")?.addEventListener("click", () => { applyValues(defaults); scrollTo({ top: 0, behavior: state.paused ? "auto" : "smooth" }); });
    $$('[data-share-copy]').forEach((button) => button.addEventListener("click", async () => { const status = $("#share-status"); try { await navigator.clipboard.writeText(location.href); if (status) status.textContent = "探索網址已複製。"; } catch { if (status) status.textContent = "無法自動複製，請從瀏覽器網址列複製。"; } }));
  }

  function sceneIsVisible(scene, key) {
    if (key === "ambient") return true;
    if (key === "crystal-field") return state.visible.has("crystal-passage");
    return state.visible.has(scene.id);
  }

  function animate(now) {
    state.raf = 0;
    const delta = Math.min(50, Math.max(0, now - state.lastFrame));
    state.lastFrame = now;
    if (!state.paused) state.elapsed += delta;

    state.scenes.forEach((scene, key) => {
      const visible = sceneIsVisible(scene, key);
      if (!visible) return;
      const frameInterval = scene.frameInterval || (compactViewport.matches ? 1000 / 24 : 1000 / 30);
      const lastPaint = Number.isFinite(scene.lastPaint) ? scene.lastPaint : -Infinity;
      const frameDue = now - lastPaint >= frameInterval;
      if ((scene.continuous && !state.paused && frameDue) || scene.dirty) {
        if (scene.id === "ambient" || scene.id === "crystal-field") scene.draw(state.elapsed, delta);
        else scene.draw(scene, state.elapsed, delta);
        scene.dirty = false;
        scene.lastPaint = now;
      }
    });

    const topicTheme = state.crystalDeck[state.crystalIndex] || state.crystalDeck[0];
    const topicVisible = state.visible.has("crystal-passage");
    const topicAnimated = animatedCrystalThemes.has(topicTheme?.id);
    const topicInterval = compactViewport.matches ? 1000 / 24 : 1000 / 30;
    const topicDue = now - state.lastCrystalFrame >= topicInterval;
    if (
      topicTheme &&
      topicVisible &&
      (state.crystalTopicDirty || (!state.paused && topicAnimated && topicDue))
    ) {
      drawCrystalTopic(topicTheme, state.elapsed);
      state.crystalTopicDirty = false;
      state.lastCrystalFrame = now;
    }

    const dirtyVisibleScene = [...state.scenes].some(([key, scene]) => scene.dirty && sceneIsVisible(scene, key));
    const continuousScenes = !state.paused ? [...state.scenes].filter(([key, scene]) => scene.continuous && sceneIsVisible(scene, key)) : [];
    const continuousTopic = !state.paused && topicVisible && topicAnimated;
    if (dirtyVisibleScene || (topicVisible && state.crystalTopicDirty)) {
      requestRender();
    } else if (continuousScenes.length || continuousTopic) {
      const nextSceneDelay = continuousScenes.reduce((delay, [, scene]) => {
        const interval = scene.frameInterval || (compactViewport.matches ? 1000 / 24 : 1000 / 30);
        return Math.min(delay, Math.max(4, interval - (now - (scene.lastPaint ?? now))));
      }, Infinity);
      const nextTopicDelay = continuousTopic ? Math.max(4, topicInterval - (now - state.lastCrystalFrame)) : Infinity;
      requestRender(Math.min(nextSceneDelay, nextTopicDelay));
    }
  }

  function init() {
    injectEnhancementStyles();
    appendRemainingWorlds();
    addNavigation();
    addLabCrystals();
    setupMotionControl();
    setupAmbientScene();
    setupCrystalPassage();
    setupWave();
    setupOrbit();
    setupSpiral();
    setupFractal();
    setupModular();
    setupFourier();
    setupLorenz();
    setupCellular();
    setupUlam();
    setupRose();
    setupGlobalActions();
    setupScrollAndReveal();
    document.addEventListener("input", requestRender, { passive: true });
    document.addEventListener("click", requestRender, { passive: true });
    addEventListener("resize", requestRender, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      state.lastFrame = performance.now();
      state.scenes.forEach((scene) => (scene.dirty = true));
      state.crystalTopicDirty = true;
      requestRender();
    });
    requestRender();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true }); else init();
})();
