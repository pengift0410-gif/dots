// dots アプリ（第2回: 登録フォーム・保存・一覧）

const STORAGE_KEY = "dots-data";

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
let selectedKeywords = [];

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
  };

  // 初期描画
  elements.dateInput.value = getTodayString();
  renderAxesInputs(elements.axesList);

  // 保存済みデータの読み込み
  dots = loadDots();

  const handleDelete = (targetDot) => {
    const ok = confirm(`「${targetDot.title}」を削除しますか？`);
    if (!ok) return;
    dots = dots.filter((d) => d.id !== targetDot.id);
    saveDots(dots);
    renderKeywords(elements.selectedKeywords, elements.keywordPool);
    renderDotsList(elements.dotsList, elements.dotCount, handleDelete);
  };

  const refreshViews = () => {
    renderKeywords(elements.selectedKeywords, elements.keywordPool);
    renderDotsList(elements.dotsList, elements.dotCount, handleDelete);
  };

  refreshViews();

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

    if (!title || !date) {
      const missing = [];
      if (!title) missing.push("タイトル");
      if (!date) missing.push("日付");
      elements.errorEl.textContent = `${missing.join("と")}を入力してください。`;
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
  });
});
