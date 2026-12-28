// dots アプリ（第2回: 登録フォーム・保存・一覧）

const STORAGE_KEY = "dots-data";
const LINKS_STORAGE_KEY = "dots-links";
const REJECTED_STORAGE_KEY = "dots-rejected";
const REUNION_STORAGE_KEY = "dots-reunion-shown";
const CLOSENESS_STORAGE_KEY = "dots-closeness";
const PINS_STORAGE_KEY = "dots-pins";
const PLOTS_STORAGE_KEY = "dots-plots";
const MAX_PLOT_CANDIDATES = 3;
const AXIS_BIAS_HIGH = 65;
const AXIS_BIAS_LOW = 35;

// 配置計算（力学シミュレーション）のパラメータ設定
const LAYOUT_CONFIG = {
  // 反復回数・収束設定
  iterations: 300,
  step: 0.25,
  damping: 0.82,
  maxVelocity: 18,
  // 初期螺旋配置（件数と順序から決定的に決める）
  initialRadiusStep: 42,
  initialAngleStep: 2.399963229728653, // 黄金角 (rad)
  // 重なり防止の最小距離
  minDistance: 84,
  separationPasses: 8,
  // すべての点同士に働く斥力（近いほど強い）
  repulsionStrength: 28000,
  repulsionMaxForce: 40,
  // 確定した線がある点同士の最も強い引力（目標距離は一番短く）
  confirmedLinkDistance: 92,
  confirmedLinkStrength: 0.18,
  // キーワードを2つ以上共有する点同士の強い引力（目標距離 短め）
  strongLinkDistance: 120,
  strongLinkStrength: 0.08,
  // キーワードを1つだけ共有する点同士の弱い引力（目標距離 長め）
  weakLinkDistance: 210,
  weakLinkStrength: 0.025,
  // 軸を共有し値が近い点同士のさらに弱い引力
  axisCloseThreshold: 30,
  axisLinkDistance: 250,
  axisLinkStrength: 0.01,
  // 全体が散らばりすぎないよう中心へ弱く引く力
  centerGravity: 0.008,
};

const SVG_NS = "http://www.w3.org/2000/svg";
const DOT_RADIUS = 10;
const VIEW_PADDING = 90;
const MIN_VIEW_WIDTH = 160;
const MAX_VIEW_WIDTH = 6000;
const DRAG_THRESHOLD_PX = 4;
const DROP_NEAR_DISTANCE = 110;

const AXES = [
  { name: "抽象・知性 ↔ 身体・素材", left: "抽象・知性", right: "身体・素材" },
  { name: "普段の武器が通用する ↔ 通用しない", left: "普段の武器が通用する", right: "通用しない" },
  { name: "一人 ↔ 他者と一緒", left: "一人", right: "他者と一緒" },
  { name: "受け取る ↔ つくる", left: "受け取る", right: "つくる" },
  { name: "ルールが明示 ↔ ルールが不明", left: "ルールが明示", right: "ルールが不明" },
  { name: "日常の場所 ↔ 未知の場所", left: "日常の場所", right: "未知の場所" },
  { name: "結果が読める ↔ 読めない", left: "結果が読める", right: "読めない" },
];

const REFLECTION_LABELS = {
  unexpected: "予想外だったこと",
  sensory: "感覚で覚えたこと",
  structure: "既存のテーマと似ていた構造",
};

let dots = [];
let links = [];
let rejectedPairs = [];
let reunionShownIds = [];
let closenessPairs = [];
let pins = [];
let plots = [];
let linkCandidates = [];
let selectedKeywords = [];
let selectedDotId = null;
let selectedLinkId = null;
let highlightedCandidateKey = null;
let highlightedPlotId = null;
let activeReunionMessage = "";
let spaceNoticeTimer = null;
let dotPositions = new Map();
let ghostPositions = new Map();
let viewBox = { x: -300, y: -220, w: 600, h: 440 };

// 今日の日付をローカルタイムの YYYY-MM-DD で返す
function getTodayString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// localStorage から Dot の配列を読み込む
function loadDots() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("dots-data の読み込みに失敗しました:", err);
    return [];
  }
}

// localStorage に Dot の配列を保存する
function saveDots(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// 汎用 JSON 配列読み込みヘルパー
function loadJsonArray(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error(`${key} の読み込みに失敗しました:`, err);
    return [];
  }
}

// 確定した線（dots-links）の読み書き
function loadLinks() {
  return loadJsonArray(LINKS_STORAGE_KEY);
}

function saveLinks(data) {
  localStorage.setItem(LINKS_STORAGE_KEY, JSON.stringify(data));
}

// 却下ペア（dots-rejected）の読み書き
function loadRejectedPairs() {
  return loadJsonArray(REJECTED_STORAGE_KEY);
}

function saveRejectedPairs(data) {
  localStorage.setItem(REJECTED_STORAGE_KEY, JSON.stringify(data));
}

// 再会通知済みの点ID（dots-reunion-shown）の読み書き
function loadReunionShownIds() {
  return loadJsonArray(REUNION_STORAGE_KEY);
}

function saveReunionShownIds(data) {
  localStorage.setItem(REUNION_STORAGE_KEY, JSON.stringify(data));
}

// 感覚的な近さのペア（dots-closeness）の読み書き
function loadClosenessPairs() {
  return loadJsonArray(CLOSENESS_STORAGE_KEY);
}

function saveClosenessPairs(data) {
  localStorage.setItem(CLOSENESS_STORAGE_KEY, JSON.stringify(data));
}

// ピン留め（dots-pins）の読み書き
function loadPins() {
  return loadJsonArray(PINS_STORAGE_KEY);
}

function savePins(data) {
  localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(data));
}

// 次に打つ点の候補（dots-plots）の読み書き
function loadPlots() {
  return loadJsonArray(PLOTS_STORAGE_KEY);
}

function savePlots(data) {
  localStorage.setItem(PLOTS_STORAGE_KEY, JSON.stringify(data));
}

// 候補の重複判定用署名（キーワードの組み合わせ + 軸の内容）
function makePlotSignature(keywords, axes) {
  const kwPart = [...(keywords || [])].sort((a, b) => a.localeCompare(b, "ja")).join("|");
  const axesPart = Object.entries(axes || {})
    .sort((a, b) => a[0].localeCompare(b[0], "ja"))
    .map(([name, val]) => `${name}=${Number(val)}`)
    .join("|");
  return `kw:${kwPart}::axes:${axesPart}`;
}

// 現在表示中（active）の候補だけを返す
function getActivePlots(plotsData) {
  return (plotsData || []).filter((p) => p && p.status === "active");
}

// 次に打つ点の候補を決定的に生成する（最大3件、乱数なし）
function generatePlotCandidates(dotsData, linksData, existingPlots) {
  if (!Array.isArray(dotsData) || dotsData.length < 2) {
    return [];
  }

  // 表示中（active）と却下済み（dismissed）の署名を除外する
  const excludedSignatures = new Set();
  for (const p of existingPlots || []) {
    if (p && (p.status === "active" || p.status === "dismissed")) {
      excludedSignatures.add(makePlotSignature(p.keywords, p.axes));
    }
  }

  // 既存の全ドットに存在するキーワード2語ペアの集合
  const existingKwPairs = new Set();
  for (const dot of dotsData) {
    const kws = Array.isArray(dot.keywords) ? dot.keywords : [];
    for (let i = 0; i < kws.length; i++) {
      for (let j = i + 1; j < kws.length; j++) {
        if (kws[i] !== kws[j]) {
          existingKwPairs.add(makePairKey(kws[i], kws[j]));
        }
      }
    }
  }

  const confirmedPairKeys = new Set(
    (linksData || []).map((l) => makePairKey(l.dotAId, l.dotBId))
  );

  // 決定的な順序（日付昇順 → ID昇順）
  const sortedDots = [...dotsData].sort((a, b) => {
    const dateCompare = (a.date || "").localeCompare(b.date || "");
    if (dateCompare !== 0) return dateCompare;
    return (a.id || "").localeCompare(b.id || "");
  });

  const seenInRun = new Set();
  const combinationPool = [];

  // a. 組み合わせ型: 確定線がなく、キーワードを2つ以上共有していない2点から1語ずつ取る
  for (let i = 0; i < sortedDots.length; i++) {
    for (let j = i + 1; j < sortedDots.length; j++) {
      const dotA = sortedDots[i];
      const dotB = sortedDots[j];
      const pairKey = makePairKey(dotA.id, dotB.id);
      if (confirmedPairKeys.has(pairKey)) continue;
      if (getSharedKeywords(dotA, dotB).length >= 2) continue;

      const kwsA = [...(dotA.keywords || [])].sort((a, b) => a.localeCompare(b, "ja"));
      const kwsB = [...(dotB.keywords || [])].sort((a, b) => a.localeCompare(b, "ja"));

      for (const kwA of kwsA) {
        for (const kwB of kwsB) {
          if (kwA === kwB) continue;
          const kwPairKey = makePairKey(kwA, kwB);
          if (existingKwPairs.has(kwPairKey)) continue;

          const keywords = [kwA, kwB];
          const axes = {};
          const sig = makePlotSignature(keywords, axes);
          if (excludedSignatures.has(sig) || seenInRun.has(sig)) continue;

          seenInRun.add(sig);
          combinationPool.push({
            type: "combination",
            keywords,
            axes,
            reason: `『${dotA.title}』の『${kwA}』×『${dotB.title}』の『${kwB}』`,
            sourceDotIds: [dotA.id, dotB.id],
          });
        }
      }
    }
  }

  // b. 反転型: 軸を持つ点が2つ以上で平均が65以上または35以下のときに反対側の値を提案する
  const inversionPool = [];
  for (const axis of AXES) {
    const axisDots = sortedDots.filter(
      (dot) => dot.axes && Object.prototype.hasOwnProperty.call(dot.axes, axis.name)
    );
    if (axisDots.length < 2) continue;

    let sum = 0;
    for (const dot of axisDots) {
      sum += Number(dot.axes[axis.name]);
    }
    const avg = sum / axisDots.length;
    if (avg < AXIS_BIAS_HIGH && avg > AXIS_BIAS_LOW) continue;

    const invertedValue = Math.round(100 - avg);
    const axes = { [axis.name]: invertedValue };

    // 対象点のキーワードを使用回数順→名前順で決定的に並べる
    const kwCounts = new Map();
    for (const dot of axisDots) {
      for (const kw of dot.keywords || []) {
        kwCounts.set(kw, (kwCounts.get(kw) || 0) + 1);
      }
    }
    const sortedKws = Array.from(kwCounts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0], "ja");
      })
      .map(([kw]) => kw);

    if (sortedKws.length < 2) continue;

    let picked = false;
    for (let i = 0; i < sortedKws.length && !picked; i++) {
      for (let j = i + 1; j < sortedKws.length && !picked; j++) {
        const keywords = [sortedKws[i], sortedKws[j]];
        const sig = makePlotSignature(keywords, axes);
        if (excludedSignatures.has(sig) || seenInRun.has(sig)) continue;

        seenInRun.add(sig);
        inversionPool.push({
          type: "inversion",
          keywords,
          axes,
          reason: `軸『${axis.name}』は片側に偏っています。反対側ではどうか`,
          sourceDotIds: axisDots.map((d) => d.id),
        });
        picked = true;
      }
    }
  }

  // 組み合わせ型と反転型をバランスよく最大3件選ぶ
  const selected = [];
  let cIdx = 0;
  let iIdx = 0;
  while (selected.length < MAX_PLOT_CANDIDATES) {
    let added = false;
    if (cIdx < combinationPool.length && selected.length < MAX_PLOT_CANDIDATES) {
      selected.push(combinationPool[cIdx++]);
      added = true;
    }
    if (iIdx < inversionPool.length && selected.length < MAX_PLOT_CANDIDATES) {
      selected.push(inversionPool[iIdx++]);
      added = true;
    }
    if (!added) break;
  }

  const nowIso = new Date().toISOString();
  return selected.map((item) => ({
    id: generateId(),
    type: item.type,
    keywords: item.keywords,
    axes: item.axes,
    reason: item.reason,
    sourceDotIds: item.sourceDotIds,
    status: "active",
    createdAt: nowIso,
  }));
}

// ゴースト点の位置を計算する（実在の点の現在位置を一切動かさない）
function computeGhostPositions(activePlots, realDots, realPositions) {
  const positions = new Map();
  if (!Array.isArray(activePlots) || activePlots.length === 0) {
    return positions;
  }

  // 実在の点は固定ノードとして扱う
  const fixedNodes = [];
  for (const dot of realDots || []) {
    const pos = realPositions.get(dot.id);
    if (!pos) continue;
    fixedNodes.push({ dot, x: pos.x, y: pos.y });
  }

  // ゴーストノードの初期位置を出典点の重心付近（決定的オフセット付き）に置く
  const ghostNodes = activePlots.map((plot, index) => {
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (const srcId of plot.sourceDotIds || []) {
      const pos = realPositions.get(srcId);
      if (pos) {
        sumX += pos.x;
        sumY += pos.y;
        count += 1;
      }
    }
    const baseAngle = index * LAYOUT_CONFIG.initialAngleStep;
    const baseX = count > 0 ? sumX / count : 0;
    const baseY = count > 0 ? sumY / count : 0;
    return {
      plot,
      x: baseX + Math.cos(baseAngle) * 56,
      y: baseY + Math.sin(baseAngle) * 56,
      vx: 0,
      vy: 0,
    };
  });

  const gCount = ghostNodes.length;
  const fCount = fixedNodes.length;

  for (let iter = 0; iter < LAYOUT_CONFIG.iterations; iter++) {
    for (let gi = 0; gi < gCount; gi++) {
      const gn = ghostNodes[gi];
      let fx = -gn.x * LAYOUT_CONFIG.centerGravity;
      let fy = -gn.y * LAYOUT_CONFIG.centerGravity;

      // 実在の点（固定）との力
      for (let fi = 0; fi < fCount; fi++) {
        const fn = fixedNodes[fi];
        let dx = fn.x - gn.x;
        let dy = fn.y - gn.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 0.0001) {
          const a = gi * 1.618 + fi + 0.5;
          dx = Math.cos(a) * 0.01;
          dy = Math.sin(a) * 0.01;
          distSq = dx * dx + dy * dy;
        }
        const dist = Math.sqrt(distSq);
        const ux = dx / dist;
        const uy = dy / dist;

        // 斥力
        const rep = Math.min(
          LAYOUT_CONFIG.repulsionStrength / distSq,
          LAYOUT_CONFIG.repulsionMaxForce
        );
        fx -= ux * rep;
        fy -= uy * rep;

        // 仮キーワードによる引力
        const sharedKw = countSharedKeywords(gn.plot, fn.dot);
        if (sharedKw >= 2) {
          const pull = (dist - LAYOUT_CONFIG.strongLinkDistance) * LAYOUT_CONFIG.strongLinkStrength;
          fx += ux * pull;
          fy += uy * pull;
        } else if (sharedKw === 1) {
          const pull = (dist - LAYOUT_CONFIG.weakLinkDistance) * LAYOUT_CONFIG.weakLinkStrength;
          fx += ux * pull;
          fy += uy * pull;
        }

        // 仮軸による弱い引力
        const closeAxes = countCloseSharedAxes(gn.plot, fn.dot);
        if (closeAxes > 0) {
          const strength =
            LAYOUT_CONFIG.axisLinkStrength * (1 + Math.min(closeAxes - 1, 2) * 0.25);
          const pull = (dist - LAYOUT_CONFIG.axisLinkDistance) * strength;
          fx += ux * pull;
          fy += uy * pull;
        }
      }

      // 他のゴースト点同士の斥力
      for (let gj = 0; gj < gCount; gj++) {
        if (gi === gj) continue;
        const other = ghostNodes[gj];
        let dx = other.x - gn.x;
        let dy = other.y - gn.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 0.0001) {
          const a = gi * 2.1 + gj;
          dx = Math.cos(a) * 0.01;
          dy = Math.sin(a) * 0.01;
          distSq = dx * dx + dy * dy;
        }
        const dist = Math.sqrt(distSq);
        const rep = Math.min(
          LAYOUT_CONFIG.repulsionStrength / distSq,
          LAYOUT_CONFIG.repulsionMaxForce
        );
        fx -= (dx / dist) * rep;
        fy -= (dy / dist) * rep;
      }

      gn.vx = (gn.vx + fx * LAYOUT_CONFIG.step) * LAYOUT_CONFIG.damping;
      gn.vy = (gn.vy + fy * LAYOUT_CONFIG.step) * LAYOUT_CONFIG.damping;
      const speed = Math.sqrt(gn.vx * gn.vx + gn.vy * gn.vy);
      if (speed > LAYOUT_CONFIG.maxVelocity) {
        const s = LAYOUT_CONFIG.maxVelocity / speed;
        gn.vx *= s;
        gn.vy *= s;
      }
      gn.x += gn.vx;
      gn.y += gn.vy;
    }

    // 実在の点（固定）との最小距離を保つ（ゴースト側だけ動かす）
    for (let gi = 0; gi < gCount; gi++) {
      const gn = ghostNodes[gi];
      for (let fi = 0; fi < fCount; fi++) {
        const fn = fixedNodes[fi];
        let dx = gn.x - fn.x;
        let dy = gn.y - fn.y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < LAYOUT_CONFIG.minDistance) {
          if (dist < 0.0001) {
            const a = gi * 1.618 + fi + 0.7;
            dx = Math.cos(a);
            dy = Math.sin(a);
            dist = 1;
          }
          const push = LAYOUT_CONFIG.minDistance - dist;
          gn.x += (dx / dist) * push;
          gn.y += (dy / dist) * push;
        }
      }
    }

    // ゴースト同士の最小距離を保つ
    for (let i = 0; i < gCount; i++) {
      for (let j = i + 1; j < gCount; j++) {
        let dx = ghostNodes[j].x - ghostNodes[i].x;
        let dy = ghostNodes[j].y - ghostNodes[i].y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < LAYOUT_CONFIG.minDistance) {
          if (dist < 0.0001) {
            const a = i * 1.618 + j + 0.3;
            dx = Math.cos(a);
            dy = Math.sin(a);
            dist = 1;
          }
          const push = (LAYOUT_CONFIG.minDistance - dist) * 0.5;
          ghostNodes[i].x -= (dx / dist) * push;
          ghostNodes[i].y -= (dy / dist) * push;
          ghostNodes[j].x += (dx / dist) * push;
          ghostNodes[j].y += (dy / dist) * push;
        }
      }
    }
  }

  for (const gn of ghostNodes) {
    positions.set(gn.plot.id, { x: gn.x, y: gn.y });
  }
  return positions;
}

// ドラッグで離した位置から最も近い別の点を探す（近さの記録用）
function findNearestDot(draggedId, dropPos, maxDistance) {
  let nearestId = null;
  let nearestDist = maxDistance;
  for (const dot of dots) {
    if (dot.id === draggedId) continue;
    const pos = dotPositions.get(dot.id);
    if (!pos) continue;
    const dist = Math.hypot(pos.x - dropPos.x, pos.y - dropPos.y);
    if (dist <= nearestDist) {
      nearestDist = dist;
      nearestId = dot.id;
    }
  }
  return nearestId;
}

// 感覚的な近さペアを追加する（重複しない）
function addClosenessPair(idA, idB) {
  const key = makePairKey(idA, idB);
  if (closenessPairs.some((p) => makePairKey(p.dotAId, p.dotBId) === key)) {
    return false;
  }
  const [dotAId, dotBId] = idA < idB ? [idA, idB] : [idB, idA];
  closenessPairs.push({ dotAId, dotBId });
  saveClosenessPairs(closenessPairs);
  return true;
}

// 2つの点IDから順序に依存しないペアキーを作る
function makePairKey(idA, idB) {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

// 2つの Dot が共有するキーワード一覧を返す
function getSharedKeywords(dotA, dotB) {
  const kwA = Array.isArray(dotA.keywords) ? dotA.keywords : [];
  const kwB = Array.isArray(dotB.keywords) ? dotB.keywords : [];
  if (kwA.length === 0 || kwB.length === 0) return [];
  const setB = new Set(kwB);
  const shared = [];
  for (const kw of kwA) {
    if (setB.has(kw) && !shared.includes(kw)) {
      shared.push(kw);
    }
  }
  return shared;
}

// 線の候補をデータから計算し直す（キーワード2つ以上共有、実線・却下済みは除外）
function computeLinkCandidates(dotsData, linksData, rejectedData) {
  const confirmedKeys = new Set(linksData.map((l) => makePairKey(l.dotAId, l.dotBId)));
  const rejectedKeys = new Set(rejectedData.map((r) => makePairKey(r.dotAId, r.dotBId)));

  const sortedDots = [...dotsData].sort((a, b) => {
    const dateCompare = (a.date || "").localeCompare(b.date || "");
    if (dateCompare !== 0) return dateCompare;
    return (a.id || "").localeCompare(b.id || "");
  });

  const candidates = [];
  for (let i = 0; i < sortedDots.length; i++) {
    for (let j = i + 1; j < sortedDots.length; j++) {
      const dotA = sortedDots[i];
      const dotB = sortedDots[j];
      const pairKey = makePairKey(dotA.id, dotB.id);
      if (confirmedKeys.has(pairKey) || rejectedKeys.has(pairKey)) continue;

      const sharedKeywords = getSharedKeywords(dotA, dotB);
      if (sharedKeywords.length >= 2) {
        candidates.push({
          key: pairKey,
          dotAId: dotA.id, // 日付（同日ならid）が古い方
          dotBId: dotB.id, // 新しい方
          sharedKeywords,
        });
      }
    }
  }
  return candidates;
}

// 再会の判定: 線が1本もなく未通知の古い点に初めて候補が付いたとき、1件だけ通知する
function detectReunion(candidates, dotsData, linksData, shownIds) {
  const linkedDotIds = new Set();
  for (const link of linksData) {
    linkedDotIds.add(link.dotAId);
    linkedDotIds.add(link.dotBId);
  }
  const shownSet = new Set(shownIds);
  const dotMap = new Map(dotsData.map((d) => [d.id, d]));

  for (const candidate of candidates) {
    const oldDot = dotMap.get(candidate.dotAId);
    const newDot = dotMap.get(candidate.dotBId);
    if (!oldDot || !newDot) continue;
    if (linkedDotIds.has(oldDot.id)) continue;
    if (shownSet.has(oldDot.id)) continue;

    return {
      oldDot,
      newDot,
      sharedKeywords: candidate.sharedKeywords,
    };
  }
  return null;
}

// 過去の Dot からキーワード使用回数を集計し、多い順で返す
function getSortedKeywordCounts() {
  const counts = new Map();
  for (const dot of dots) {
    if (!Array.isArray(dot.keywords)) continue;
    for (const kw of dot.keywords) {
      counts.set(kw, (counts.get(kw) || 0) + 1);
    }
  }
  return Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0], "ja");
  });
}

// 部分一致する既存キーワードのうち、使用回数が最も多いものを探す
function findPartialMatchCandidate(inputWord) {
  const sorted = getSortedKeywordCounts();
  // 完全一致する既存キーワードがある場合は確認不要
  if (sorted.some(([existing]) => existing === inputWord)) {
    return null;
  }
  const match = sorted.find(
    ([existing]) => existing.includes(inputWord) || inputWord.includes(existing)
  );
  return match ? match[0] : null;
}

// 新しいキーワードを自由入力から追加する（部分一致時の確認を含む）
function addCustomKeyword(rawValue) {
  const trimmed = rawValue.trim();
  if (!trimmed) return false;

  let keywordToAdd = trimmed;
  const candidate = findPartialMatchCandidate(trimmed);
  if (candidate) {
    const useExisting = confirm(`既存のキーワード『${candidate}』に寄せますか？`);
    if (useExisting) {
      keywordToAdd = candidate;
    }
  }

  if (!selectedKeywords.includes(keywordToAdd)) {
    selectedKeywords.push(keywordToAdd);
  }
  return true;
}

// 選択中キーワードの追加／解除をトグルする
function toggleSelectedKeyword(keyword) {
  const index = selectedKeywords.indexOf(keyword);
  if (index >= 0) {
    selectedKeywords.splice(index, 1);
  } else {
    selectedKeywords.push(keyword);
  }
}

// 軸の値が左右どちら寄りかを文字列で返す
function formatAxisLean(axisName, value) {
  const axis = AXES.find((a) => a.name === axisName);
  const num = Number(value);
  if (!axis) return String(value);
  if (num < 50) return `${axis.left}寄り (${num})`;
  if (num > 50) return `${axis.right}寄り (${num})`;
  return `中間 (${num})`;
}

// 軸チェックボックス・スライダー群の初期描画
function renderAxesInputs(container) {
  container.innerHTML = "";
  AXES.forEach((axis, index) => {
    const row = document.createElement("div");
    row.className = "axis-row is-disabled";

    const label = document.createElement("label");
    label.className = "axis-check";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = `axis-check-${index}`;
    checkbox.dataset.axisName = axis.name;

    const titleSpan = document.createElement("span");
    titleSpan.textContent = axis.name;

    label.appendChild(checkbox);
    label.appendChild(titleSpan);

    const sliderWrap = document.createElement("div");
    sliderWrap.className = "axis-slider-wrap";

    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.value = "50";
    slider.disabled = true;
    slider.className = "axis-slider";
    slider.id = `axis-slider-${index}`;
    slider.setAttribute("aria-label", axis.name);

    const valueLabel = document.createElement("span");
    valueLabel.className = "axis-value";
    valueLabel.id = `axis-value-${index}`;
    valueLabel.textContent = "50";

    checkbox.addEventListener("change", () => {
      slider.disabled = !checkbox.checked;
      row.classList.toggle("is-disabled", !checkbox.checked);
    });

    slider.addEventListener("input", () => {
      valueLabel.textContent = slider.value;
    });

    sliderWrap.appendChild(slider);
    sliderWrap.appendChild(valueLabel);

    const endpoints = document.createElement("div");
    endpoints.className = "axis-endpoints";
    const leftSpan = document.createElement("span");
    leftSpan.textContent = axis.left;
    const rightSpan = document.createElement("span");
    rightSpan.textContent = axis.right;
    endpoints.appendChild(leftSpan);
    endpoints.appendChild(rightSpan);

    row.appendChild(label);
    row.appendChild(sliderWrap);
    row.appendChild(endpoints);
    container.appendChild(row);
  });
}

// 選択中キーワードチップと過去キーワード一覧を描画する
function renderKeywords(selectedContainer, poolContainer) {
  selectedContainer.innerHTML = "";
  for (const kw of selectedKeywords) {
    const chip = document.createElement("span");
    chip.className = "chip chip--selected";

    const text = document.createElement("span");
    text.textContent = kw;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `${kw} を外す`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      toggleSelectedKeyword(kw);
      renderKeywords(selectedContainer, poolContainer);
    });

    chip.appendChild(text);
    chip.appendChild(removeBtn);
    selectedContainer.appendChild(chip);
  }

  poolContainer.innerHTML = "";
  const sorted = getSortedKeywordCounts();
  if (sorted.length === 0) {
    const empty = document.createElement("p");
    empty.className = "keyword-pool-empty";
    empty.textContent = "まだ登録済みのキーワードはありません";
    poolContainer.appendChild(empty);
    return;
  }

  for (const [kw, count] of sorted) {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "keyword-pill";
    if (selectedKeywords.includes(kw)) {
      pill.classList.add("is-selected");
    }

    const nameSpan = document.createElement("span");
    nameSpan.textContent = kw;
    const countSpan = document.createElement("span");
    countSpan.className = "keyword-pill-count";
    countSpan.textContent = `(${count})`;

    pill.appendChild(nameSpan);
    pill.appendChild(countSpan);

    pill.addEventListener("click", () => {
      toggleSelectedKeyword(kw);
      renderKeywords(selectedContainer, poolContainer);
    });

    poolContainer.appendChild(pill);
  }
}

// 記録一覧を日付の新しい順で描画する
function renderDotsList(listContainer, countEl, onDelete) {
  listContainer.innerHTML = "";
  countEl.textContent = `${dots.length}件`;

  if (dots.length === 0) {
    const empty = document.createElement("p");
    empty.className = "list-empty";
    empty.textContent = "まだDotが登録されていません。";
    listContainer.appendChild(empty);
    return;
  }

  const sortedDots = [...dots].sort((a, b) => {
    const dateCompare = (b.date || "").localeCompare(a.date || "");
    if (dateCompare !== 0) return dateCompare;
    return (b.id || "").localeCompare(a.id || "");
  });

  for (const dot of sortedDots) {
    const card = document.createElement("article");
    card.className = "dot-card";

    // ヘッダー（日付・場所・タイトル・削除ボタン）
    const header = document.createElement("div");
    header.className = "dot-card-header";

    const info = document.createElement("div");
    const meta = document.createElement("div");
    meta.className = "dot-card-meta";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = dot.date || "";
    meta.appendChild(dateSpan);

    if (dot.place) {
      const placeSpan = document.createElement("span");
      placeSpan.textContent = dot.place;
      meta.appendChild(placeSpan);
    }

    const titleEl = document.createElement("h3");
    titleEl.className = "dot-card-title";
    titleEl.textContent = dot.title || "";

    info.appendChild(meta);
    info.appendChild(titleEl);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-danger-ghost";
    deleteBtn.textContent = "削除";
    deleteBtn.addEventListener("click", () => onDelete(dot));

    header.appendChild(info);
    header.appendChild(deleteBtn);
    card.appendChild(header);

    // キーワード
    if (Array.isArray(dot.keywords) && dot.keywords.length > 0) {
      const kwWrap = document.createElement("div");
      kwWrap.className = "dot-card-keywords";
      for (const kw of dot.keywords) {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = kw;
        kwWrap.appendChild(chip);
      }
      card.appendChild(kwWrap);
    }

    // 軸
    const axesEntries = dot.axes ? Object.entries(dot.axes) : [];
    if (axesEntries.length > 0) {
      const axesUl = document.createElement("ul");
      axesUl.className = "dot-card-axes";
      for (const [axisName, value] of axesEntries) {
        const li = document.createElement("li");
        li.className = "dot-card-axis-item";

        const nameSpan = document.createElement("span");
        nameSpan.textContent = axisName;
        const leanSpan = document.createElement("span");
        leanSpan.className = "dot-card-axis-lean";
        leanSpan.textContent = formatAxisLean(axisName, value);

        li.appendChild(nameSpan);
        li.appendChild(leanSpan);
        axesUl.appendChild(li);
      }
      card.appendChild(axesUl);
    }

    // 振り返り3行
    const reflection = dot.reflection || {};
    const refItems = Object.entries(REFLECTION_LABELS).filter(
      ([key]) => reflection[key] && String(reflection[key]).trim() !== ""
    );
    if (refItems.length > 0) {
      const refWrap = document.createElement("div");
      refWrap.className = "dot-card-reflections";
      for (const [key, label] of refItems) {
        const item = document.createElement("div");
        const labelEl = document.createElement("p");
        labelEl.className = "dot-card-ref-label";
        labelEl.textContent = label;
        const textEl = document.createElement("p");
        textEl.className = "dot-card-ref-text";
        textEl.textContent = reflection[key];
        item.appendChild(labelEl);
        item.appendChild(textEl);
        refWrap.appendChild(item);
      }
      card.appendChild(refWrap);
    }

    listContainer.appendChild(card);
  }
}

// フォームを初期状態に戻す
function resetForm(elements) {
  elements.titleInput.value = "";
  elements.dateInput.value = getTodayString();
  elements.placeInput.value = "";
  elements.keywordInput.value = "";
  elements.refUnexpected.value = "";
  elements.refSensory.value = "";
  elements.refStructure.value = "";
  elements.errorEl.textContent = "";
  elements.errorEl.hidden = true;

  selectedKeywords = [];

  AXES.forEach((_, index) => {
    const checkbox = document.getElementById(`axis-check-${index}`);
    const slider = document.getElementById(`axis-slider-${index}`);
    const valueLabel = document.getElementById(`axis-value-${index}`);
    if (checkbox && slider && valueLabel) {
      checkbox.checked = false;
      slider.value = "50";
      slider.disabled = true;
      valueLabel.textContent = "50";
      checkbox.closest(".axis-row")?.classList.add("is-disabled");
    }
  });
}

// 新しい Dot の ID を生成する
function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// 2つの Dot が共有するキーワード数を返す
function countSharedKeywords(dotA, dotB) {
  const kwA = Array.isArray(dotA.keywords) ? dotA.keywords : [];
  const kwB = Array.isArray(dotB.keywords) ? dotB.keywords : [];
  if (kwA.length === 0 || kwB.length === 0) return 0;
  const setB = new Set(kwB);
  let count = 0;
  for (const kw of kwA) {
    if (setB.has(kw)) count += 1;
  }
  return count;
}

// 2つの Dot が共有し、値が近い軸の数を返す
function countCloseSharedAxes(dotA, dotB) {
  const axesA = dotA.axes;
  const axesB = dotB.axes;
  if (!axesA || !axesB) return 0;
  let count = 0;
  for (const axisName of Object.keys(axesA)) {
    if (!Object.prototype.hasOwnProperty.call(axesB, axisName)) continue;
    const diff = Math.abs(Number(axesA[axisName]) - Number(axesB[axisName]));
    if (diff <= LAYOUT_CONFIG.axisCloseThreshold) {
      count += 1;
    }
  }
  return count;
}

// データから決定的な配置座標を計算する（乱数を使わず、通常点の位置は保存しない）
function computeLayout(dotsData, linksData = [], closenessData = [], pinsData = []) {
  const positions = new Map();
  if (!Array.isArray(dotsData) || dotsData.length === 0) {
    return positions;
  }

  // 入力順の揺れに影響されないよう ID 順で決める
  const sorted = [...dotsData].sort((a, b) => (a.id || "").localeCompare(b.id || ""));
  const n = sorted.length;

  // ピン留めされた点の座標マップ
  const pinMap = new Map();
  for (const pin of pinsData || []) {
    if (pin && pin.dotId && Number.isFinite(pin.x) && Number.isFinite(pin.y)) {
      pinMap.set(pin.dotId, pin);
    }
  }

  if (n === 1) {
    const pin = pinMap.get(sorted[0].id);
    positions.set(sorted[0].id, pin ? { x: pin.x, y: pin.y } : { x: 0, y: 0 });
    return positions;
  }

  // 確定済みの線ペア・感覚的な近さペアを集合にして高速に判定する
  const confirmedPairKeys = new Set(
    (linksData || []).map((link) => makePairKey(link.dotAId, link.dotBId))
  );
  const closenessPairKeys = new Set(
    (closenessData || []).map((pair) => makePairKey(pair.dotAId, pair.dotBId))
  );

  // 初期位置: ピン留め点は固定座標、それ以外は螺旋配置
  let pinnedCount = 0;
  const nodes = sorted.map((dot, i) => {
    const pin = pinMap.get(dot.id);
    if (pin) {
      pinnedCount += 1;
      return {
        id: dot.id,
        x: pin.x,
        y: pin.y,
        vx: 0,
        vy: 0,
        isPinned: true,
      };
    }
    const angle = i * LAYOUT_CONFIG.initialAngleStep;
    const radius = LAYOUT_CONFIG.initialRadiusStep * Math.sqrt(i + 1);
    return {
      id: dot.id,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
      isPinned: false,
    };
  });

  // ペアごとの関係（確定線・感覚的な近さ・共有キーワード数・近い軸の数）を事前計算
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const pairKey = makePairKey(sorted[i].id, sorted[j].id);
      pairs.push({
        i,
        j,
        isConfirmedLink: confirmedPairKeys.has(pairKey),
        isCloseness: closenessPairKeys.has(pairKey),
        sharedKw: countSharedKeywords(sorted[i], sorted[j]),
        closeAxes: countCloseSharedAxes(sorted[i], sorted[j]),
      });
    }
  }

  const fx = new Float64Array(n);
  const fy = new Float64Array(n);

  // 固定回数の反復で静止させる
  for (let iter = 0; iter < LAYOUT_CONFIG.iterations; iter++) {
    fx.fill(0);
    fy.fill(0);

    for (let p = 0; p < pairs.length; p++) {
      const { i, j, isConfirmedLink, isCloseness, sharedKw, closeAxes } = pairs[p];
      let dx = nodes[j].x - nodes[i].x;
      let dy = nodes[j].y - nodes[i].y;
      let distSq = dx * dx + dy * dy;
      if (distSq < 0.0001) {
        const fallbackAngle = i * 1.618 + j;
        dx = Math.cos(fallbackAngle) * 0.01;
        dy = Math.sin(fallbackAngle) * 0.01;
        distSq = dx * dx + dy * dy;
      }
      const dist = Math.sqrt(distSq);
      const ux = dx / dist;
      const uy = dy / dist;

      // 1. 全点間の斥力（近いほど強い）
      const repForce = Math.min(
        LAYOUT_CONFIG.repulsionStrength / distSq,
        LAYOUT_CONFIG.repulsionMaxForce
      );
      fx[i] -= ux * repForce;
      fy[i] -= uy * repForce;
      fx[j] += ux * repForce;
      fy[j] += uy * repForce;

      // 2. 確定した線がある点同士の最も強い引力（目標距離 一番短め）
      if (isConfirmedLink) {
        const pull =
          (dist - LAYOUT_CONFIG.confirmedLinkDistance) * LAYOUT_CONFIG.confirmedLinkStrength;
        fx[i] += ux * pull;
        fy[i] += uy * pull;
        fx[j] -= ux * pull;
        fy[j] -= uy * pull;
      }

      // 3. 感覚的な近さが記録されたペアの引力（キーワード2つ以上共有と同じ強さ）
      if (isCloseness) {
        const pull = (dist - LAYOUT_CONFIG.strongLinkDistance) * LAYOUT_CONFIG.strongLinkStrength;
        fx[i] += ux * pull;
        fy[i] += uy * pull;
        fx[j] -= ux * pull;
        fy[j] -= uy * pull;
      }

      // 4. キーワード共有による引力
      if (sharedKw >= 2) {
        const pull = (dist - LAYOUT_CONFIG.strongLinkDistance) * LAYOUT_CONFIG.strongLinkStrength;
        fx[i] += ux * pull;
        fy[i] += uy * pull;
        fx[j] -= ux * pull;
        fy[j] -= uy * pull;
      } else if (sharedKw === 1) {
        const pull = (dist - LAYOUT_CONFIG.weakLinkDistance) * LAYOUT_CONFIG.weakLinkStrength;
        fx[i] += ux * pull;
        fy[i] += uy * pull;
        fx[j] -= ux * pull;
        fy[j] -= uy * pull;
      }

      // 5. 軸を共有し値が近い点同士のさらに弱い引力
      if (closeAxes > 0) {
        const strength =
          LAYOUT_CONFIG.axisLinkStrength * (1 + Math.min(closeAxes - 1, 2) * 0.25);
        const pull = (dist - LAYOUT_CONFIG.axisLinkDistance) * strength;
        fx[i] += ux * pull;
        fy[i] += uy * pull;
        fx[j] -= ux * pull;
        fy[j] -= uy * pull;
      }
    }

    // 6. 中心への弱い引力 & 速度・位置の更新（ピン留め点は動かさない）
    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      if (node.isPinned) continue;

      fx[i] -= node.x * LAYOUT_CONFIG.centerGravity;
      fy[i] -= node.y * LAYOUT_CONFIG.centerGravity;

      node.vx = (node.vx + fx[i] * LAYOUT_CONFIG.step) * LAYOUT_CONFIG.damping;
      node.vy = (node.vy + fy[i] * LAYOUT_CONFIG.step) * LAYOUT_CONFIG.damping;

      const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
      if (speed > LAYOUT_CONFIG.maxVelocity) {
        const scale = LAYOUT_CONFIG.maxVelocity / speed;
        node.vx *= scale;
        node.vy *= scale;
      }

      node.x += node.vx;
      node.y += node.vy;
    }

    // 最小距離を保つ（ピン留め点は動かさず、周りの点だけを押し離す）
    enforceMinDistance(nodes, LAYOUT_CONFIG.minDistance);
  }

  // 最終的な重なり解消パス
  for (let pass = 0; pass < LAYOUT_CONFIG.separationPasses; pass++) {
    if (!enforceMinDistance(nodes, LAYOUT_CONFIG.minDistance)) break;
  }

  // ピン留め点がないときだけ重心を原点 (0, 0) に揃える（ピン位置をずらさないため）
  let cx = 0;
  let cy = 0;
  if (pinnedCount === 0) {
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < n; i++) {
      sumX += nodes[i].x;
      sumY += nodes[i].y;
    }
    cx = sumX / n;
    cy = sumY / n;
  }

  for (let i = 0; i < n; i++) {
    positions.set(nodes[i].id, {
      x: nodes[i].x - cx,
      y: nodes[i].y - cy,
    });
  }

  return positions;
}

// 点同士が minDistance 未満に近づいたら押し離す（ピン留め点は絶対に動かさない）
function enforceMinDistance(nodes, minDistance) {
  let moved = false;
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (nodes[i].isPinned && nodes[j].isPinned) continue;

      let dx = nodes[j].x - nodes[i].x;
      let dy = nodes[j].y - nodes[i].y;
      let dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < minDistance) {
        if (dist < 0.0001) {
          const fallbackAngle = i * 1.618 + j;
          dx = Math.cos(fallbackAngle);
          dy = Math.sin(fallbackAngle);
          dist = 1;
        }
        const overlap = minDistance - dist;
        const ux = dx / dist;
        const uy = dy / dist;

        if (nodes[i].isPinned) {
          nodes[j].x += ux * overlap;
          nodes[j].y += uy * overlap;
        } else if (nodes[j].isPinned) {
          nodes[i].x -= ux * overlap;
          nodes[i].y -= uy * overlap;
        } else {
          const push = overlap * 0.5;
          nodes[i].x -= ux * push;
          nodes[i].y -= uy * push;
          nodes[j].x += ux * push;
          nodes[j].y += uy * push;
        }
        moved = true;
      }
    }
  }
  return moved;
}

// viewBox 属性を SVG に反映する
function applyViewBox(svgEl) {
  svgEl.setAttribute(
    "viewBox",
    `${viewBox.x.toFixed(2)} ${viewBox.y.toFixed(2)} ${viewBox.w.toFixed(2)} ${viewBox.h.toFixed(2)}`
  );
}

// すべての点が画面内に収まる viewBox を計算して反映する
function resetViewToFit(svgEl) {
  const rect = svgEl.getBoundingClientRect();
  const aspect = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 4 / 3;

  if (dotPositions.size === 0) {
    const h = 400;
    const w = h * aspect;
    viewBox = { x: -w / 2, y: -h / 2, w, h };
    applyViewBox(svgEl);
    return;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const pos of dotPositions.values()) {
    if (pos.x < minX) minX = pos.x;
    if (pos.x > maxX) maxX = pos.x;
    if (pos.y < minY) minY = pos.y;
    if (pos.y > maxY) maxY = pos.y;
  }

  const contentW = Math.max(maxX - minX + VIEW_PADDING * 2, 320);
  const contentH = Math.max(maxY - minY + VIEW_PADDING * 2, 240);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  let w = contentW;
  let h = contentH;
  if (w / h > aspect) {
    h = w / aspect;
  } else {
    w = h * aspect;
  }

  viewBox = {
    x: centerX - w / 2,
    y: centerY - h / 2,
    w,
    h,
  };
  applyViewBox(svgEl);
}

// 指定した SVG 座標を中心に拡大・縮小する
function zoomAt(svgEl, factor, normX = 0.5, normY = 0.5) {
  const newW = Math.min(MAX_VIEW_WIDTH, Math.max(MIN_VIEW_WIDTH, viewBox.w * factor));
  const actualFactor = newW / viewBox.w;
  const newH = viewBox.h * actualFactor;

  const anchorX = viewBox.x + viewBox.w * normX;
  const anchorY = viewBox.y + viewBox.h * normY;

  viewBox = {
    x: anchorX - newW * normX,
    y: anchorY - newH * normY,
    w: newW,
    h: newH,
  };
  applyViewBox(svgEl);
}

// 空間エリアに SVG で点を描画する
function renderSpaceDots(svgEl, layerEl, emptyEl, onDotPointerDown) {
  layerEl.innerHTML = "";
  const hasDots = dots.length > 0;
  emptyEl.hidden = hasDots;
  if (!hasDots) return;

  const pinnedIds = new Set(pins.map((p) => p.dotId));

  for (const dot of dots) {
    const pos = dotPositions.get(dot.id);
    if (!pos) continue;

    const isPinned = pinnedIds.has(dot.id);
    const classes = ["dot-node"];
    if (dot.id === selectedDotId) classes.push("is-selected");
    if (isPinned) classes.push("is-pinned");

    const g = document.createElementNS(SVG_NS, "g");
    g.setAttribute("class", classes.join(" "));
    g.setAttribute("transform", `translate(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);
    g.dataset.dotId = dot.id;

    const halo = document.createElementNS(SVG_NS, "circle");
    halo.setAttribute("class", "dot-node-halo");
    halo.setAttribute("r", String(DOT_RADIUS + 8));

    g.appendChild(halo);

    if (isPinned) {
      // 二重の輪
      const pinRing = document.createElementNS(SVG_NS, "circle");
      pinRing.setAttribute("class", "dot-node-pin-ring");
      pinRing.setAttribute("r", String(DOT_RADIUS + 4.5));
      g.appendChild(pinRing);
    }

    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("class", "dot-node-circle");
    circle.setAttribute("r", String(DOT_RADIUS));
    g.appendChild(circle);

    if (isPinned) {
      // 小さなピンのマーク（右上）
      const pinMark = document.createElementNS(SVG_NS, "circle");
      pinMark.setAttribute("class", "dot-node-pin-mark");
      pinMark.setAttribute("cx", String(DOT_RADIUS + 1));
      pinMark.setAttribute("cy", String(-(DOT_RADIUS + 1)));
      pinMark.setAttribute("r", "4");
      g.appendChild(pinMark);
    }

    const label = document.createElementNS(SVG_NS, "text");
    label.setAttribute("class", "dot-node-label");
    label.setAttribute("y", String(DOT_RADIUS + 18));
    label.textContent = dot.title || "";
    g.appendChild(label);

    g.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      onDotPointerDown(e, dot.id, g);
    });

    layerEl.appendChild(g);
  }
}

// 空間エリアに SVG でゴースト点（次に打つ点の候補）を描画する
function renderSpaceGhosts(layerEl, activePlots, onClickGhost) {
  layerEl.innerHTML = "";
  for (let i = 0; i < activePlots.length; i++) {
    const plot = activePlots[i];
    const pos = ghostPositions.get(plot.id);
    if (!pos) continue;

    const classes = ["ghost-node"];
    if (plot.id === highlightedPlotId) classes.push("is-highlighted");

    const g = document.createElementNS(SVG_NS, "g");
    g.setAttribute("class", classes.join(" "));
    g.setAttribute("transform", `translate(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);
    g.dataset.plotId = plot.id;

    const halo = document.createElementNS(SVG_NS, "circle");
    halo.setAttribute("class", "ghost-node-halo");
    halo.setAttribute("r", String(DOT_RADIUS + 6));

    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("class", "ghost-node-circle");
    circle.setAttribute("r", String(DOT_RADIUS));

    const label = document.createElementNS(SVG_NS, "text");
    label.setAttribute("class", "ghost-node-label");
    label.setAttribute("y", String(DOT_RADIUS + 16));
    label.textContent = `候補${i + 1}`;

    g.appendChild(halo);
    g.appendChild(circle);
    g.appendChild(label);

    g.addEventListener("click", (e) => {
      e.stopPropagation();
      onClickGhost(plot.id);
    });

    layerEl.appendChild(g);
  }
}

// 次に打つ点の候補エリアを描画する
function renderPlotsList(container, countEl, activePlots, onAdoptPlot, onDismissPlot) {
  container.innerHTML = "";
  countEl.textContent = `${activePlots.length}件`;

  if (activePlots.length === 0) {
    const empty = document.createElement("p");
    empty.className = "list-empty";
    empty.textContent = "「候補を出す」ボタンを押すと、次に打つ点の候補がここに表示されます。";
    container.appendChild(empty);
    return;
  }

  for (let i = 0; i < activePlots.length; i++) {
    const plot = activePlots[i];
    const card = document.createElement("div");
    card.className =
      plot.id === highlightedPlotId ? "plot-card is-highlighted" : "plot-card";
    card.dataset.plotId = plot.id;

    const header = document.createElement("div");
    header.className = "plot-card-header";

    const numBadge = document.createElement("span");
    numBadge.className = "plot-badge";
    numBadge.textContent = `候補${i + 1}`;

    const typeBadge = document.createElement("span");
    typeBadge.className = "plot-type-badge";
    typeBadge.textContent = plot.type === "inversion" ? "反転" : "組み合わせ";

    header.appendChild(numBadge);
    header.appendChild(typeBadge);
    card.appendChild(header);

    // 仮キーワード
    if (Array.isArray(plot.keywords) && plot.keywords.length > 0) {
      const kwWrap = document.createElement("div");
      kwWrap.className = "plot-keywords";
      for (const kw of plot.keywords) {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = kw;
        kwWrap.appendChild(chip);
      }
      card.appendChild(kwWrap);
    }

    // 仮軸（あれば）
    const axesEntries = plot.axes ? Object.entries(plot.axes) : [];
    if (axesEntries.length > 0) {
      const axesUl = document.createElement("ul");
      axesUl.className = "plot-axes";
      for (const [axisName, value] of axesEntries) {
        const li = document.createElement("li");
        li.className = "plot-axis-item";

        const nameSpan = document.createElement("span");
        nameSpan.textContent = axisName;
        const leanSpan = document.createElement("span");
        leanSpan.className = "plot-axis-lean";
        leanSpan.textContent = formatAxisLean(axisName, value);

        li.appendChild(nameSpan);
        li.appendChild(leanSpan);
        axesUl.appendChild(li);
      }
      card.appendChild(axesUl);
    }

    // 根拠
    const reasonEl = document.createElement("p");
    reasonEl.className = "plot-reason";
    reasonEl.textContent = plot.reason || "";
    card.appendChild(reasonEl);

    // 出典の文脈
    const dotMap = new Map(dots.map((d) => [d.id, d]));
    const formatDotMeta = (dot) => (dot.place ? `${dot.date || ""} / ${dot.place}` : dot.date || "");

    if (plot.type === "combination") {
      const sourceIds = Array.isArray(plot.sourceDotIds) ? plot.sourceDotIds : [];
      const kws = Array.isArray(plot.keywords) ? plot.keywords : [];
      const items = sourceIds
        .map((id, idx) => ({ dot: dotMap.get(id), kw: kws[idx] || "" }))
        .filter((entry) => entry.dot);

      if (items.length > 0) {
        const srcWrap = document.createElement("div");
        srcWrap.className = "plot-sources";

        const srcLabel = document.createElement("p");
        srcLabel.className = "plot-sources-label";
        srcLabel.textContent = "出典";
        srcWrap.appendChild(srcLabel);

        const srcUl = document.createElement("ul");
        srcUl.className = "plot-sources-list";
        for (const { dot, kw } of items) {
          const li = document.createElement("li");
          li.className = "plot-source-item";

          if (kw) {
            const kwSpan = document.createElement("span");
            kwSpan.className = "plot-source-kw";
            kwSpan.textContent = `『${kw}』`;
            li.appendChild(kwSpan);
          }

          const titleSpan = document.createElement("span");
          titleSpan.className = "plot-source-title";
          titleSpan.textContent = dot.title || "";
          li.appendChild(titleSpan);

          const metaText = formatDotMeta(dot);
          if (metaText) {
            const metaSpan = document.createElement("span");
            metaSpan.className = "plot-source-meta";
            metaSpan.textContent = metaText;
            li.appendChild(metaSpan);
          }

          srcUl.appendChild(li);
        }

        srcWrap.appendChild(srcUl);
        card.appendChild(srcWrap);
      }
    } else if (plot.type === "inversion") {
      const sourceIds = Array.isArray(plot.sourceDotIds) ? plot.sourceDotIds : [];
      const kwSet = new Set(Array.isArray(plot.keywords) ? plot.keywords : []);
      const candidateDots = sourceIds.map((id) => dotMap.get(id)).filter(Boolean);
      const kwSourceDots = candidateDots.filter(
        (dot) => Array.isArray(dot.keywords) && dot.keywords.some((kw) => kwSet.has(kw))
      );
      const displayDots = kwSourceDots.length > 0 ? kwSourceDots : candidateDots;
      const axisNames = plot.axes ? Object.keys(plot.axes) : [];

      if (displayDots.length > 0 || axisNames.length > 0) {
        const srcWrap = document.createElement("div");
        srcWrap.className = "plot-sources";

        const srcLabel = document.createElement("p");
        srcLabel.className = "plot-sources-label";
        srcLabel.textContent =
          axisNames.length > 0 ? `出典（対象軸: ${axisNames.join("、")}）` : "出典";
        srcWrap.appendChild(srcLabel);

        if (displayDots.length > 0) {
          const srcUl = document.createElement("ul");
          srcUl.className = "plot-sources-list";
          for (const dot of displayDots) {
            const li = document.createElement("li");
            li.className = "plot-source-item";

            const titleSpan = document.createElement("span");
            titleSpan.className = "plot-source-title";
            titleSpan.textContent = dot.title || "";
            li.appendChild(titleSpan);

            const metaText = formatDotMeta(dot);
            if (metaText) {
              const metaSpan = document.createElement("span");
              metaSpan.className = "plot-source-meta";
              metaSpan.textContent = metaText;
              li.appendChild(metaSpan);
            }

            srcUl.appendChild(li);
          }
          srcWrap.appendChild(srcUl);
        }

        card.appendChild(srcWrap);
      }
    }

    // アクションボタン
    const actions = document.createElement("div");
    actions.className = "plot-actions";

    const adoptBtn = document.createElement("button");
    adoptBtn.type = "button";
    adoptBtn.className = "btn btn-primary";
    adoptBtn.textContent = "この候補で点を打つ";
    adoptBtn.addEventListener("click", () => onAdoptPlot(plot));

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "btn btn-secondary";
    dismissBtn.textContent = "却下";
    dismissBtn.addEventListener("click", () => onDismissPlot(plot));

    actions.appendChild(adoptBtn);
    actions.appendChild(dismissBtn);
    card.appendChild(actions);

    container.appendChild(card);
  }
}

// 空間エリアに SVG で候補線（破線）と確定線（実線）を描画する
function renderSpaceLinks(layerEl, onClickCandidate, onClickConfirmedLink) {
  layerEl.innerHTML = "";

  // 候補の破線
  for (const candidate of linkCandidates) {
    const posA = dotPositions.get(candidate.dotAId);
    const posB = dotPositions.get(candidate.dotBId);
    if (!posA || !posB) continue;

    const g = document.createElementNS(SVG_NS, "g");
    const isHighlighted = candidate.key === highlightedCandidateKey;
    g.setAttribute("class", isHighlighted ? "link-group is-highlighted" : "link-group");

    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("class", "link-line link-line--candidate");
    line.setAttribute("x1", posA.x.toFixed(2));
    line.setAttribute("y1", posA.y.toFixed(2));
    line.setAttribute("x2", posB.x.toFixed(2));
    line.setAttribute("y2", posB.y.toFixed(2));

    const hit = document.createElementNS(SVG_NS, "line");
    hit.setAttribute("class", "link-hit");
    hit.setAttribute("x1", posA.x.toFixed(2));
    hit.setAttribute("y1", posA.y.toFixed(2));
    hit.setAttribute("x2", posB.x.toFixed(2));
    hit.setAttribute("y2", posB.y.toFixed(2));

    g.appendChild(line);
    g.appendChild(hit);
    g.addEventListener("click", (e) => {
      e.stopPropagation();
      onClickCandidate(candidate.key);
    });

    layerEl.appendChild(g);
  }

  // 確定済みの実線
  for (const link of links) {
    const posA = dotPositions.get(link.dotAId);
    const posB = dotPositions.get(link.dotBId);
    if (!posA || !posB) continue;

    const g = document.createElementNS(SVG_NS, "g");
    const isHighlighted = link.id === selectedLinkId;
    g.setAttribute("class", isHighlighted ? "link-group is-highlighted" : "link-group");

    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("class", "link-line link-line--confirmed");
    line.setAttribute("x1", posA.x.toFixed(2));
    line.setAttribute("y1", posA.y.toFixed(2));
    line.setAttribute("x2", posB.x.toFixed(2));
    line.setAttribute("y2", posB.y.toFixed(2));

    const hit = document.createElementNS(SVG_NS, "line");
    hit.setAttribute("class", "link-hit");
    hit.setAttribute("x1", posA.x.toFixed(2));
    hit.setAttribute("y1", posA.y.toFixed(2));
    hit.setAttribute("x2", posB.x.toFixed(2));
    hit.setAttribute("y2", posB.y.toFixed(2));

    g.appendChild(line);
    g.appendChild(hit);
    g.addEventListener("click", (e) => {
      e.stopPropagation();
      onClickConfirmedLink(link.id);
    });

    layerEl.appendChild(g);
  }
}

// 線の候補エリアを描画する
function renderCandidatesList(container, countEl, onConfirmLink, onRejectCandidate) {
  container.innerHTML = "";
  countEl.textContent = `${linkCandidates.length}件`;

  if (linkCandidates.length === 0) {
    const empty = document.createElement("p");
    empty.className = "list-empty";
    empty.textContent = "現在、線の候補はありません。";
    container.appendChild(empty);
    return;
  }

  const dotMap = new Map(dots.map((d) => [d.id, d]));

  for (const candidate of linkCandidates) {
    const dotA = dotMap.get(candidate.dotAId);
    const dotB = dotMap.get(candidate.dotBId);
    if (!dotA || !dotB) continue;

    const card = document.createElement("div");
    card.className =
      candidate.key === highlightedCandidateKey
        ? "candidate-card is-highlighted"
        : "candidate-card";
    card.dataset.candidateKey = candidate.key;

    const pairTitle = document.createElement("p");
    pairTitle.className = "candidate-pair";
    pairTitle.textContent = `${dotA.title} ⇔ ${dotB.title}`;

    const sharedText = document.createElement("p");
    sharedText.className = "candidate-shared";
    sharedText.textContent = `共有キーワード: ${candidate.sharedKeywords.join("・")}`;

    const actions = document.createElement("div");
    actions.className = "candidate-actions";

    const reasonInput = document.createElement("input");
    reasonInput.type = "text";
    reasonInput.className = "text-input candidate-reason-input";
    reasonInput.placeholder = "つながる理由（任意・1行）";

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "btn btn-primary";
    confirmBtn.textContent = "線にする";
    confirmBtn.addEventListener("click", () => {
      onConfirmLink(candidate, reasonInput.value.trim());
    });

    const rejectBtn = document.createElement("button");
    rejectBtn.type = "button";
    rejectBtn.className = "btn btn-secondary";
    rejectBtn.textContent = "却下";
    rejectBtn.addEventListener("click", () => {
      onRejectCandidate(candidate);
    });

    actions.appendChild(reasonInput);
    actions.appendChild(confirmBtn);
    actions.appendChild(rejectBtn);

    card.appendChild(pairTitle);
    card.appendChild(sharedText);
    card.appendChild(actions);
    container.appendChild(card);
  }
}

// 選択中の Dot または確定線 の詳細パネルを描画する
function renderDetailPanel(container, handlers = {}) {
  const { onRemoveCloseness, onAddPin, onRemovePin } = handlers;
  container.innerHTML = "";

  // 確定線をクリックした場合の表示
  if (selectedLinkId) {
    const link = links.find((l) => l.id === selectedLinkId);
    if (link) {
      const dotA = dots.find((d) => d.id === link.dotAId);
      const dotB = dots.find((d) => d.id === link.dotBId);

      const label = document.createElement("p");
      label.className = "detail-section-label";
      label.textContent = "確定した線";
      container.appendChild(label);

      const titleEl = document.createElement("h3");
      titleEl.className = "detail-title";
      titleEl.textContent = `${dotA ? dotA.title : "不明"} ⇔ ${dotB ? dotB.title : "不明"}`;
      container.appendChild(titleEl);

      const reasonSection = document.createElement("div");
      const reasonLabel = document.createElement("p");
      reasonLabel.className = "detail-section-label";
      reasonLabel.textContent = "理由";
      const reasonText = document.createElement("p");
      reasonText.className = "detail-ref-text";
      reasonText.textContent = link.reason ? link.reason : "（理由は未入力です）";
      reasonSection.appendChild(reasonLabel);
      reasonSection.appendChild(reasonText);
      container.appendChild(reasonSection);
      return;
    }
  }

  const dot = dots.find((d) => d.id === selectedDotId);
  if (!dot) {
    const empty = document.createElement("p");
    empty.className = "detail-empty";
    empty.textContent = "点を選ぶと詳細が出ます";
    container.appendChild(empty);
    return;
  }

  const meta = document.createElement("div");
  meta.className = "detail-meta";
  const dateSpan = document.createElement("span");
  dateSpan.textContent = dot.date || "";
  meta.appendChild(dateSpan);
  if (dot.place) {
    const placeSpan = document.createElement("span");
    placeSpan.textContent = dot.place;
    meta.appendChild(placeSpan);
  }
  container.appendChild(meta);

  const titleEl = document.createElement("h3");
  titleEl.className = "detail-title";
  titleEl.textContent = dot.title || "";
  container.appendChild(titleEl);

  if (Array.isArray(dot.keywords) && dot.keywords.length > 0) {
    const kwSection = document.createElement("div");
    const kwLabel = document.createElement("p");
    kwLabel.className = "detail-section-label";
    kwLabel.textContent = "キーワード";
    const kwWrap = document.createElement("div");
    kwWrap.className = "detail-keywords";
    for (const kw of dot.keywords) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = kw;
      kwWrap.appendChild(chip);
    }
    kwSection.appendChild(kwLabel);
    kwSection.appendChild(kwWrap);
    container.appendChild(kwSection);
  }

  const axesEntries = dot.axes ? Object.entries(dot.axes) : [];
  if (axesEntries.length > 0) {
    const axesSection = document.createElement("div");
    const axesLabel = document.createElement("p");
    axesLabel.className = "detail-section-label";
    axesLabel.textContent = "軸";
    const axesUl = document.createElement("ul");
    axesUl.className = "detail-axes";
    for (const [axisName, value] of axesEntries) {
      const li = document.createElement("li");
      li.className = "detail-axis-item";

      const nameSpan = document.createElement("span");
      nameSpan.textContent = axisName;
      const valSpan = document.createElement("span");
      valSpan.className = "detail-axis-value";
      valSpan.textContent = formatAxisLean(axisName, value);

      li.appendChild(nameSpan);
      li.appendChild(valSpan);
      axesUl.appendChild(li);
    }
    axesSection.appendChild(axesLabel);
    axesSection.appendChild(axesUl);
    container.appendChild(axesSection);
  }

  const reflection = dot.reflection || {};
  const refItems = Object.entries(REFLECTION_LABELS).filter(
    ([key]) => reflection[key] && String(reflection[key]).trim() !== ""
  );
  if (refItems.length > 0) {
    const refWrap = document.createElement("div");
    refWrap.className = "detail-reflections";
    for (const [key, label] of refItems) {
      const item = document.createElement("div");
      const labelEl = document.createElement("p");
      labelEl.className = "detail-ref-label";
      labelEl.textContent = label;
      const textEl = document.createElement("p");
      textEl.className = "detail-ref-text";
      textEl.textContent = reflection[key];
      item.appendChild(labelEl);
      item.appendChild(textEl);
      refWrap.appendChild(item);
    }
    container.appendChild(refWrap);
  }

  // つながっている確定線＋理由を表示
  const connectedLinks = links.filter((l) => l.dotAId === dot.id || l.dotBId === dot.id);
  if (connectedLinks.length > 0) {
    const linkSection = document.createElement("div");
    const linkLabel = document.createElement("p");
    linkLabel.className = "detail-section-label";
    linkLabel.textContent = "つながっている点";
    const linkUl = document.createElement("ul");
    linkUl.className = "detail-links";
    const dotMap = new Map(dots.map((d) => [d.id, d]));

    for (const link of connectedLinks) {
      const otherId = link.dotAId === dot.id ? link.dotBId : link.dotAId;
      const otherDot = dotMap.get(otherId);
      const li = document.createElement("li");
      li.className = "detail-link-item";

      const targetEl = document.createElement("span");
      targetEl.className = "detail-link-target";
      targetEl.textContent = otherDot ? otherDot.title : "不明";

      const reasonEl = document.createElement("span");
      reasonEl.className = "detail-link-reason";
      reasonEl.textContent = link.reason ? link.reason : "（理由は未入力です）";

      li.appendChild(targetEl);
      li.appendChild(reasonEl);
      linkUl.appendChild(li);
    }

    linkSection.appendChild(linkLabel);
    linkSection.appendChild(linkUl);
    container.appendChild(linkSection);
  }

  // 感覚的に近い点（ドラッグで記録したペア）
  const dotMap = new Map(dots.map((d) => [d.id, d]));
  const relatedCloseness = closenessPairs.filter(
    (p) => p.dotAId === dot.id || p.dotBId === dot.id
  );
  if (relatedCloseness.length > 0) {
    const closeSection = document.createElement("div");
    const closeLabel = document.createElement("p");
    closeLabel.className = "detail-section-label";
    closeLabel.textContent = "感覚的に近い点";
    const closeUl = document.createElement("ul");
    closeUl.className = "detail-links";

    for (const pair of relatedCloseness) {
      const otherId = pair.dotAId === dot.id ? pair.dotBId : pair.dotAId;
      const otherDot = dotMap.get(otherId);
      const li = document.createElement("li");
      li.className = "detail-link-item";

      const row = document.createElement("div");
      row.className = "detail-closeness-row";

      const targetEl = document.createElement("span");
      targetEl.className = "detail-link-target";
      targetEl.textContent = otherDot ? otherDot.title : "不明";

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn btn-danger-ghost";
      removeBtn.textContent = "外す";
      removeBtn.addEventListener("click", () => {
        if (onRemoveCloseness) onRemoveCloseness(dot.id, otherId);
      });

      row.appendChild(targetEl);
      row.appendChild(removeBtn);
      li.appendChild(row);
      closeUl.appendChild(li);
    }

    closeSection.appendChild(closeLabel);
    closeSection.appendChild(closeUl);
    container.appendChild(closeSection);
  }

  // ピン留めセクション
  const pinSection = document.createElement("div");
  pinSection.className = "detail-pin-section";
  const pinLabel = document.createElement("p");
  pinLabel.className = "detail-section-label";
  pinLabel.textContent = "ピン留め";
  pinSection.appendChild(pinLabel);

  const existingPin = pins.find((p) => p.dotId === dot.id);
  if (existingPin) {
    const activeBox = document.createElement("div");
    activeBox.className = "detail-pin-active";

    const header = document.createElement("div");
    header.className = "detail-pin-header";

    const badge = document.createElement("span");
    badge.className = "detail-pin-badge";
    badge.textContent = "ピン留め中";

    const unpinBtn = document.createElement("button");
    unpinBtn.type = "button";
    unpinBtn.className = "btn btn-danger-ghost";
    unpinBtn.textContent = "ピンを外す";
    unpinBtn.addEventListener("click", () => {
      if (onRemovePin) onRemovePin(dot.id);
    });

    const reasonText = document.createElement("p");
    reasonText.className = "detail-ref-text";
    reasonText.textContent = existingPin.reason || "";

    header.appendChild(badge);
    header.appendChild(unpinBtn);
    activeBox.appendChild(header);
    activeBox.appendChild(reasonText);
    pinSection.appendChild(activeBox);
  } else {
    const row = document.createElement("div");
    row.className = "detail-pin-row";

    const reasonInput = document.createElement("input");
    reasonInput.type = "text";
    reasonInput.className = "text-input detail-pin-input";
    reasonInput.placeholder = "ピン留めする理由（必須・1行）";

    const pinBtn = document.createElement("button");
    pinBtn.type = "button";
    pinBtn.className = "btn btn-secondary";
    pinBtn.textContent = "ピン留めする";

    const errorEl = document.createElement("p");
    errorEl.className = "detail-pin-error";
    errorEl.setAttribute("role", "alert");
    errorEl.hidden = true;

    pinBtn.addEventListener("click", () => {
      const reason = reasonInput.value.trim();
      if (!reason) {
        errorEl.textContent = "ピン留めの理由を入力してください。";
        errorEl.hidden = false;
        reasonInput.focus();
        return;
      }
      errorEl.textContent = "";
      errorEl.hidden = true;
      if (onAddPin) onAddPin(dot.id, reason);
    });

    row.appendChild(reasonInput);
    row.appendChild(pinBtn);
    pinSection.appendChild(row);
    pinSection.appendChild(errorEl);
  }

  container.appendChild(pinSection);
}

// 初期化
document.addEventListener("DOMContentLoaded", () => {
  const spaceCanvas = document.getElementById("space-canvas");
  if (!spaceCanvas) return;

  const elements = {
    form: document.getElementById("dot-form"),
    titleInput: document.getElementById("dot-title"),
    dateInput: document.getElementById("dot-date"),
    placeInput: document.getElementById("dot-place"),
    selectedKeywords: document.getElementById("selected-keywords"),
    keywordPool: document.getElementById("keyword-pool"),
    keywordInput: document.getElementById("keyword-input"),
    keywordAddBtn: document.getElementById("keyword-add-btn"),
    axesList: document.getElementById("axes-list"),
    refUnexpected: document.getElementById("ref-unexpected"),
    refSensory: document.getElementById("ref-sensory"),
    refStructure: document.getElementById("ref-structure"),
    errorEl: document.getElementById("form-error"),
    dotsList: document.getElementById("dots-list"),
    dotCount: document.getElementById("dot-count"),
    spaceSvg: document.getElementById("space-svg"),
    spaceLinksLayer: document.getElementById("space-links-layer"),
    spaceGhostsLayer: document.getElementById("space-ghosts-layer"),
    spaceDotsLayer: document.getElementById("space-dots-layer"),
    spaceEmpty: document.getElementById("space-empty"),
    spaceNotice: document.getElementById("space-notice"),
    plotGenerateBtn: document.getElementById("plot-generate-btn"),
    plotsList: document.getElementById("plots-list"),
    plotCount: document.getElementById("plot-count"),
    plotMessage: document.getElementById("plot-message"),
    zoomInBtn: document.getElementById("zoom-in-btn"),
    zoomOutBtn: document.getElementById("zoom-out-btn"),
    zoomResetBtn: document.getElementById("zoom-reset-btn"),
    detailContent: document.getElementById("detail-content"),
    candidatesList: document.getElementById("candidates-list"),
    candidateCount: document.getElementById("candidate-count"),
    reunionBanner: document.getElementById("reunion-banner"),
    reunionText: document.getElementById("reunion-text"),
    reunionCloseBtn: document.getElementById("reunion-close-btn"),
  };

  // 初期描画
  elements.dateInput.value = getTodayString();
  renderAxesInputs(elements.axesList);

  // 保存済みデータの読み込み
  dots = loadDots();
  links = loadLinks();
  rejectedPairs = loadRejectedPairs();
  reunionShownIds = loadReunionShownIds();
  closenessPairs = loadClosenessPairs();
  pins = loadPins();
  plots = loadPlots();

  const showSpaceNotice = (message) => {
    if (!elements.spaceNotice) return;
    elements.spaceNotice.textContent = message;
    elements.spaceNotice.hidden = false;
    if (spaceNoticeTimer) clearTimeout(spaceNoticeTimer);
    spaceNoticeTimer = setTimeout(() => {
      elements.spaceNotice.hidden = true;
      elements.spaceNotice.textContent = "";
    }, 3500);
  };

  const renderReunionBanner = () => {
    if (activeReunionMessage) {
      elements.reunionText.textContent = activeReunionMessage;
      elements.reunionBanner.hidden = false;
    } else {
      elements.reunionText.textContent = "";
      elements.reunionBanner.hidden = true;
    }
  };

  elements.reunionCloseBtn.addEventListener("click", () => {
    activeReunionMessage = "";
    renderReunionBanner();
  });

  const checkAndShowReunion = () => {
    const reunion = detectReunion(linkCandidates, dots, links, reunionShownIds);
    if (!reunion) return;
    const kwText = reunion.sharedKeywords.map((kw) => `『${kw}』`).join("");
    activeReunionMessage = `『${reunion.oldDot.title}』と『${reunion.newDot.title}』が、キーワード${kwText}で再会しました`;
    reunionShownIds.push(reunion.oldDot.id);
    saveReunionShownIds(reunionShownIds);
    renderReunionBanner();
  };

  const onRemoveCloseness = (dotIdA, dotIdB) => {
    const key = makePairKey(dotIdA, dotIdB);
    closenessPairs = closenessPairs.filter((p) => makePairKey(p.dotAId, p.dotBId) !== key);
    saveClosenessPairs(closenessPairs);
    refreshSpace(false, false);
  };

  const onAddPin = (dotId, reason) => {
    const pos = dotPositions.get(dotId);
    if (!pos) return;
    pins = pins.filter((p) => p.dotId !== dotId);
    pins.push({
      dotId,
      x: pos.x,
      y: pos.y,
      reason,
    });
    savePins(pins);
    refreshSpace(false, false);
  };

  const onRemovePin = (dotId) => {
    pins = pins.filter((p) => p.dotId !== dotId);
    savePins(pins);
    refreshSpace(false, false);
  };

  const detailHandlers = {
    onRemoveCloseness,
    onAddPin,
    onRemovePin,
  };

  let dotDragState = null;

  const onDotPointerDown = (e, dotId, nodeEl) => {
    const startPos = dotPositions.get(dotId);
    if (!startPos) return;
    dotDragState = {
      pointerId: e.pointerId,
      dotId,
      nodeEl,
      startX: e.clientX,
      startY: e.clientY,
      startPos: { ...startPos },
      currentPos: { ...startPos },
      dragged: false,
      targetDotId: null,
    };
    elements.spaceSvg.setPointerCapture(e.pointerId);
  };

  const onSelectDot = (dotId) => {
    selectedDotId = dotId;
    selectedLinkId = null;
    renderSpaceLinks(elements.spaceLinksLayer, onClickCandidateLine, onClickConfirmedLine);
    renderSpaceDots(elements.spaceSvg, elements.spaceDotsLayer, elements.spaceEmpty, onDotPointerDown);
    renderDetailPanel(elements.detailContent, detailHandlers);
  };

  const onClickCandidateLine = (candidateKey) => {
    highlightedCandidateKey = candidateKey;
    renderSpaceLinks(elements.spaceLinksLayer, onClickCandidateLine, onClickConfirmedLine);
    renderCandidatesList(
      elements.candidatesList,
      elements.candidateCount,
      onConfirmLink,
      onRejectCandidate
    );
    const card = elements.candidatesList.querySelector(
      `[data-candidate-key="${CSS.escape(candidateKey)}"]`
    );
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const onClickConfirmedLine = (linkId) => {
    selectedLinkId = linkId;
    selectedDotId = null;
    renderSpaceLinks(elements.spaceLinksLayer, onClickCandidateLine, onClickConfirmedLine);
    renderSpaceDots(elements.spaceSvg, elements.spaceDotsLayer, elements.spaceEmpty, onDotPointerDown);
    renderDetailPanel(elements.detailContent, detailHandlers);
  };

  const onConfirmLink = (candidate, reason) => {
    const newLink = {
      id: generateId(),
      dotAId: candidate.dotAId,
      dotBId: candidate.dotBId,
      reason,
      createdAt: new Date().toISOString(),
    };
    links.push(newLink);
    saveLinks(links);
    if (highlightedCandidateKey === candidate.key) {
      highlightedCandidateKey = null;
    }
    selectedLinkId = newLink.id;
    selectedDotId = null;
    refreshSpace(false, false);
  };

  const onRejectCandidate = (candidate) => {
    rejectedPairs.push({
      dotAId: candidate.dotAId,
      dotBId: candidate.dotBId,
    });
    saveRejectedPairs(rejectedPairs);
    if (highlightedCandidateKey === candidate.key) {
      highlightedCandidateKey = null;
    }
    refreshSpace(false, false);
  };

  const onClickGhost = (plotId) => {
    highlightedPlotId = plotId;
    const activePlots = getActivePlots(plots);
    renderSpaceGhosts(elements.spaceGhostsLayer, activePlots, onClickGhost);
    renderPlotsList(elements.plotsList, elements.plotCount, activePlots, onAdoptPlot, onDismissPlot);
    const card = elements.plotsList.querySelector(`[data-plot-id="${CSS.escape(plotId)}"]`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const onAdoptPlot = (plot) => {
    // 仮キーワードと仮軸を登録フォームへセット
    selectedKeywords = Array.isArray(plot.keywords) ? [...new Set(plot.keywords)] : [];
    renderKeywords(elements.selectedKeywords, elements.keywordPool);

    AXES.forEach((axis, index) => {
      const checkbox = document.getElementById(`axis-check-${index}`);
      const slider = document.getElementById(`axis-slider-${index}`);
      const valueLabel = document.getElementById(`axis-value-${index}`);
      if (!checkbox || !slider || !valueLabel) return;

      if (plot.axes && Object.prototype.hasOwnProperty.call(plot.axes, axis.name)) {
        const val = String(Math.round(Number(plot.axes[axis.name])));
        checkbox.checked = true;
        slider.disabled = false;
        slider.value = val;
        valueLabel.textContent = val;
        checkbox.closest(".axis-row")?.classList.remove("is-disabled");
      } else {
        checkbox.checked = false;
        slider.disabled = true;
        slider.value = "50";
        valueLabel.textContent = "50";
        checkbox.closest(".axis-row")?.classList.add("is-disabled");
      }
    });

    // 採用済みに変更して候補から消す
    plots = plots.map((p) => (p.id === plot.id ? { ...p, status: "adopted" } : p));
    savePlots(plots);
    if (highlightedPlotId === plot.id) highlightedPlotId = null;
    refreshPlotsView();

    elements.form.scrollIntoView({ behavior: "smooth", block: "start" });
    elements.titleInput.focus();
  };

  const onDismissPlot = (plot) => {
    plots = plots.map((p) => (p.id === plot.id ? { ...p, status: "dismissed" } : p));
    savePlots(plots);
    if (highlightedPlotId === plot.id) highlightedPlotId = null;
    refreshPlotsView();
  };

  const refreshPlotsView = () => {
    const activePlots = getActivePlots(plots);
    if (highlightedPlotId && !activePlots.some((p) => p.id === highlightedPlotId)) {
      highlightedPlotId = null;
    }
    ghostPositions = computeGhostPositions(activePlots, dots, dotPositions);
    renderSpaceGhosts(elements.spaceGhostsLayer, activePlots, onClickGhost);
    renderPlotsList(elements.plotsList, elements.plotCount, activePlots, onAdoptPlot, onDismissPlot);
  };

  const onGeneratePlots = () => {
    const generated = generatePlotCandidates(dots, links, plots);
    // 古い active 候補は置き換える（0件のときも残さず消す。dismissed / adopted は保持）
    plots = plots.filter((p) => p && p.status !== "active").concat(generated);
    savePlots(plots);
    highlightedPlotId = null;

    if (generated.length === 0) {
      elements.plotMessage.textContent = "今の点からは候補が作れませんでした";
      elements.plotMessage.hidden = false;
      showSpaceNotice("今の点からは候補が作れませんでした");
    } else {
      elements.plotMessage.textContent = "";
      elements.plotMessage.hidden = true;
    }
    refreshPlotsView();
  };

  elements.plotGenerateBtn.addEventListener("click", onGeneratePlots);

  const refreshSpace = (fitView = false, checkReunion = false) => {
    if (selectedDotId && !dots.some((d) => d.id === selectedDotId)) {
      selectedDotId = null;
    }
    if (selectedLinkId && !links.some((l) => l.id === selectedLinkId)) {
      selectedLinkId = null;
    }
    linkCandidates = computeLinkCandidates(dots, links, rejectedPairs);
    if (
      highlightedCandidateKey &&
      !linkCandidates.some((c) => c.key === highlightedCandidateKey)
    ) {
      highlightedCandidateKey = null;
    }
    if (checkReunion) {
      checkAndShowReunion();
    }
    dotPositions = computeLayout(dots, links, closenessPairs, pins);
    renderSpaceLinks(elements.spaceLinksLayer, onClickCandidateLine, onClickConfirmedLine);
    renderSpaceDots(elements.spaceSvg, elements.spaceDotsLayer, elements.spaceEmpty, onDotPointerDown);
    renderDetailPanel(elements.detailContent, detailHandlers);
    renderCandidatesList(
      elements.candidatesList,
      elements.candidateCount,
      onConfirmLink,
      onRejectCandidate
    );
    refreshPlotsView();
    if (fitView) {
      resetViewToFit(elements.spaceSvg);
    }
  };

  const handleDelete = (targetDot) => {
    const ok = confirm(`「${targetDot.title}」を削除しますか？`);
    if (!ok) return;
    dots = dots.filter((d) => d.id !== targetDot.id);
    links = links.filter((l) => l.dotAId !== targetDot.id && l.dotBId !== targetDot.id);
    rejectedPairs = rejectedPairs.filter(
      (r) => r.dotAId !== targetDot.id && r.dotBId !== targetDot.id
    );
    closenessPairs = closenessPairs.filter(
      (p) => p.dotAId !== targetDot.id && p.dotBId !== targetDot.id
    );
    pins = pins.filter((p) => p.dotId !== targetDot.id);
    // 削除された点を出典に含む active 候補だけ消す（dismissed / adopted は除外判定のため残す）
    plots = plots.filter(
      (p) =>
        p &&
        (p.status !== "active" ||
          !Array.isArray(p.sourceDotIds) ||
          !p.sourceDotIds.includes(targetDot.id))
    );
    saveDots(dots);
    saveLinks(links);
    saveRejectedPairs(rejectedPairs);
    saveClosenessPairs(closenessPairs);
    savePins(pins);
    savePlots(plots);
    renderKeywords(elements.selectedKeywords, elements.keywordPool);
    renderDotsList(elements.dotsList, elements.dotCount, handleDelete);
    refreshSpace(true, false);
  };

  const refreshViews = () => {
    renderKeywords(elements.selectedKeywords, elements.keywordPool);
    renderDotsList(elements.dotsList, elements.dotCount, handleDelete);
  };

  refreshViews();
  refreshSpace(true, true);

  // 空間のズームボタン
  elements.zoomInBtn.addEventListener("click", () => zoomAt(elements.spaceSvg, 0.8));
  elements.zoomOutBtn.addEventListener("click", () => zoomAt(elements.spaceSvg, 1.25));
  elements.zoomResetBtn.addEventListener("click", () => resetViewToFit(elements.spaceSvg));

  // マウスホイールでのズーム
  elements.spaceSvg.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const rect = elements.spaceSvg.getBoundingClientRect();
      const normX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const normY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      const factor = e.deltaY < 0 ? 0.9 : 1.1;
      zoomAt(elements.spaceSvg, factor, normX, normY);
    },
    { passive: false }
  );

  // 背景ドラッグによるパン（点クリックと競合しないようにする）
  let panState = null;

  elements.spaceSvg.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (
      e.target.closest(".dot-node") ||
      e.target.closest(".link-group") ||
      e.target.closest(".ghost-node")
    ) {
      return;
    }
    panState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startViewBox: { ...viewBox },
      dragged: false,
    };
    elements.spaceSvg.setPointerCapture(e.pointerId);
    elements.spaceSvg.classList.add("is-panning");
  });

  elements.spaceSvg.addEventListener("pointermove", (e) => {
    // 点のドラッグ中（「感覚的な近さ」の表明）
    if (dotDragState && e.pointerId === dotDragState.pointerId) {
      const dxPx = e.clientX - dotDragState.startX;
      const dyPx = e.clientY - dotDragState.startY;
      if (!dotDragState.dragged && Math.hypot(dxPx, dyPx) >= DRAG_THRESHOLD_PX) {
        dotDragState.dragged = true;
        dotDragState.nodeEl.classList.add("is-dragging");
      }
      if (!dotDragState.dragged) return;

      const rect = elements.spaceSvg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const scaleX = viewBox.w / rect.width;
      const scaleY = viewBox.h / rect.height;
      const nextX = dotDragState.startPos.x + dxPx * scaleX;
      const nextY = dotDragState.startPos.y + dyPx * scaleY;
      dotDragState.currentPos = { x: nextX, y: nextY };
      dotDragState.nodeEl.setAttribute(
        "transform",
        `translate(${nextX.toFixed(2)}, ${nextY.toFixed(2)})`
      );

      // 近づいた別の点をハイライト
      const nearestId = findNearestDot(dotDragState.dotId, dotDragState.currentPos, DROP_NEAR_DISTANCE);
      if (nearestId !== dotDragState.targetDotId) {
        if (dotDragState.targetDotId) {
          const prevEl = elements.spaceDotsLayer.querySelector(
            `[data-dot-id="${CSS.escape(dotDragState.targetDotId)}"]`
          );
          if (prevEl) prevEl.classList.remove("is-drop-target");
        }
        dotDragState.targetDotId = nearestId;
        if (nearestId) {
          const nextEl = elements.spaceDotsLayer.querySelector(
            `[data-dot-id="${CSS.escape(nearestId)}"]`
          );
          if (nextEl) nextEl.classList.add("is-drop-target");
        }
      }
      return;
    }

    if (!panState || e.pointerId !== panState.pointerId) return;
    const dxPx = e.clientX - panState.startX;
    const dyPx = e.clientY - panState.startY;
    if (!panState.dragged && Math.hypot(dxPx, dyPx) >= DRAG_THRESHOLD_PX) {
      panState.dragged = true;
    }
    if (!panState.dragged) return;

    const rect = elements.spaceSvg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = panState.startViewBox.w / rect.width;
    const scaleY = panState.startViewBox.h / rect.height;
    viewBox = {
      x: panState.startViewBox.x - dxPx * scaleX,
      y: panState.startViewBox.y - dyPx * scaleY,
      w: panState.startViewBox.w,
      h: panState.startViewBox.h,
    };
    applyViewBox(elements.spaceSvg);
  });

  const endPan = (e) => {
    // 点ドラッグの終了処理
    if (dotDragState && e.pointerId === dotDragState.pointerId) {
      const state = dotDragState;
      dotDragState = null;
      elements.spaceSvg.releasePointerCapture(e.pointerId);
      state.nodeEl.classList.remove("is-dragging");
      if (state.targetDotId) {
        const targetEl = elements.spaceDotsLayer.querySelector(
          `[data-dot-id="${CSS.escape(state.targetDotId)}"]`
        );
        if (targetEl) targetEl.classList.remove("is-drop-target");
      }

      if (!state.dragged) {
        // 動かさなければクリック（詳細表示）
        onSelectDot(state.dotId);
      } else {
        // 離した位置の近くに別の点があれば「感覚的な近さ」として記録（座標は保存しない）
        const nearestId = findNearestDot(state.dotId, state.currentPos, DROP_NEAR_DISTANCE);
        if (nearestId) {
          addClosenessPair(state.dotId, nearestId);
        } else {
          showSpaceNotice("近くに点がなかったので記録しませんでした");
        }
        refreshSpace(false, false);
      }
      return;
    }

    if (!panState || e.pointerId !== panState.pointerId) return;
    const wasDragged = panState.dragged;
    elements.spaceSvg.releasePointerCapture(e.pointerId);
    elements.spaceSvg.classList.remove("is-panning");
    panState = null;

    // ドラッグではなく背景をクリックした場合は選択を解除する
    if (
      !wasDragged &&
      !e.target.closest(".dot-node") &&
      !e.target.closest(".link-group") &&
      !e.target.closest(".ghost-node")
    ) {
      selectedDotId = null;
      selectedLinkId = null;
      highlightedCandidateKey = null;
      highlightedPlotId = null;
      renderSpaceLinks(elements.spaceLinksLayer, onClickCandidateLine, onClickConfirmedLine);
      renderSpaceDots(elements.spaceSvg, elements.spaceDotsLayer, elements.spaceEmpty, onDotPointerDown);
      renderDetailPanel(elements.detailContent, detailHandlers);
      renderCandidatesList(
        elements.candidatesList,
        elements.candidateCount,
        onConfirmLink,
        onRejectCandidate
      );
      refreshPlotsView();
    }
  };

  elements.spaceSvg.addEventListener("pointerup", endPan);
  elements.spaceSvg.addEventListener("pointercancel", endPan);

  // 新しいキーワード追加
  const onAddKeyword = () => {
    if (addCustomKeyword(elements.keywordInput.value)) {
      elements.keywordInput.value = "";
      renderKeywords(elements.selectedKeywords, elements.keywordPool);
    }
    elements.keywordInput.focus();
  };

  elements.keywordAddBtn.addEventListener("click", onAddKeyword);
  elements.keywordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onAddKeyword();
    }
  });

  // フォーム保存
  elements.form.addEventListener("submit", (e) => {
    e.preventDefault();

    const title = elements.titleInput.value.trim();
    const date = elements.dateInput.value.trim();

    const errors = [];
    const missing = [];
    if (!title) missing.push("タイトル");
    if (!date) missing.push("日付");
    if (missing.length > 0) {
      errors.push(`${missing.join("と")}を入力してください。`);
    }
    if (selectedKeywords.length < 2) {
      errors.push("キーワードを2つ以上選んでください。");
    }
    if (errors.length > 0) {
      elements.errorEl.textContent = errors.join(" ");
      elements.errorEl.hidden = false;
      return;
    }

    const axes = {};
    AXES.forEach((axis, index) => {
      const checkbox = document.getElementById(`axis-check-${index}`);
      const slider = document.getElementById(`axis-slider-${index}`);
      if (checkbox && slider && checkbox.checked) {
        axes[axis.name] = Number(slider.value);
      }
    });

    const newDot = {
      id: generateId(),
      title,
      date,
      place: elements.placeInput.value.trim(),
      keywords: [...selectedKeywords],
      axes,
      reflection: {
        unexpected: elements.refUnexpected.value.trim(),
        sensory: elements.refSensory.value.trim(),
        structure: elements.refStructure.value.trim(),
      },
    };

    dots.push(newDot);
    saveDots(dots);
    resetForm(elements);
    refreshViews();
    refreshSpace(true, true);
  });
});
