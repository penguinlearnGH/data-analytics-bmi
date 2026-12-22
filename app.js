(() => {
  'use strict';

  const STORAGE_KEY = 'bmi_health_records_v1';
  const MAX_RECENT = 30;
  const SCALE_MIN = 14;
  const SCALE_MAX = 40;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // 衛生福利部國民健康署 18 歲以上成人 BMI 標準
  const BMI_CATEGORIES = {
    under: {
      key: 'under',
      label: '體重過輕',
      shortLabel: '過輕',
      flag: '低於標準',
      flagClass: 'is-low',
      toneClass: 'tone-under',
      color: '#2a789b',
      min: -Infinity,
      max: 18.5,
    },
    normal: {
      key: 'normal',
      label: '正常範圍',
      shortLabel: '正常',
      flag: '符合標準',
      flagClass: 'is-ok',
      toneClass: 'tone-normal',
      color: '#1d6f5c',
      min: 18.5,
      max: 24,
    },
    over: {
      key: 'over',
      label: '過重',
      shortLabel: '過重',
      flag: '超過標準',
      flagClass: 'is-exceed',
      toneClass: 'tone-over',
      color: '#b67213',
      min: 24,
      max: 27,
    },
    obese1: {
      key: 'obese1',
      label: '輕度肥胖',
      shortLabel: '輕度肥胖',
      flag: '超過標準',
      flagClass: 'is-exceed',
      toneClass: 'tone-obese1',
      color: '#c75824',
      min: 27,
      max: 30,
    },
    obese2: {
      key: 'obese2',
      label: '中度肥胖',
      shortLabel: '中度肥胖',
      flag: '超過標準',
      flagClass: 'is-exceed',
      toneClass: 'tone-obese2',
      color: '#b33838',
      min: 30,
      max: 35,
    },
    obese3: {
      key: 'obese3',
      label: '重度肥胖',
      shortLabel: '重度肥胖',
      flag: '超過標準',
      flagClass: 'is-exceed',
      toneClass: 'tone-obese3',
      color: '#842231',
      min: 35,
      max: Infinity,
    },
  };

  function classifyBmi(bmi) {
    if (bmi < 18.5) return BMI_CATEGORIES.under;
    if (bmi < 24) return BMI_CATEGORIES.normal;
    if (bmi < 27) return BMI_CATEGORIES.over;
    if (bmi < 30) return BMI_CATEGORIES.obese1;
    if (bmi < 35) return BMI_CATEGORIES.obese2;
    return BMI_CATEGORIES.obese3;
  }

  function calculateBmi(heightCm, weightKg) {
    const heightM = heightCm / 100;
    const raw = weightKg / (heightM * heightM);
    return Math.round(raw * 100) / 100;
  }

  function getIdealWeightRange(heightCm) {
    const h2 = (heightCm / 100) * (heightCm / 100);
    return {
      min: Math.round(18.5 * h2 * 10) / 10,
      max: Math.round(24 * h2 * 10) / 10,
    };
  }

  function formatDateTime(isoString) {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function formatShortDate(isoString) {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
  }

  function formatFileStamp(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  }

  function csvCell(value) {
    let str = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.timestamp === 'string' &&
            Number.isFinite(Number(item.heightCm)) &&
            Number.isFinite(Number(item.weightKg)) &&
            Number(item.heightCm) >= 50 &&
            Number(item.weightKg) >= 10
        )
        .map((item) => {
          const heightCm = Number(item.heightCm);
          const weightKg = Number(item.weightKg);
          const bmi = calculateBmi(heightCm, weightKg);
          return {
            id: typeof item.id === 'string' ? item.id : `${Date.parse(item.timestamp) || Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            timestamp: item.timestamp,
            heightCm,
            weightKg,
            bmi,
          };
        })
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    } catch {
      return [];
    }
  }

  function saveRecords(records) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch {
      return false;
    }
  }

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  // DOM References
  const form = document.getElementById('bmi-form');
  const heightInput = document.getElementById('height-input');
  const weightInput = document.getElementById('weight-input');
  const heightError = document.getElementById('height-error');
  const weightError = document.getElementById('weight-error');
  const saveFeedback = document.getElementById('save-feedback');
  const totalCountEl = document.getElementById('total-count');

  const emptyResult = document.getElementById('empty-result');
  const filledResult = document.getElementById('filled-result');
  const latestBmiEl = document.getElementById('latest-bmi');
  const latestStatusBadge = document.getElementById('latest-status-badge');
  const latestStandardBadge = document.getElementById('latest-standard-badge');
  const latestAdviceEl = document.getElementById('latest-advice');
  const scaleMarker = document.getElementById('scale-marker');
  const idealWeightRangeEl = document.getElementById('ideal-weight-range');
  const latestDeltaEl = document.getElementById('latest-delta');
  const latestTimeEl = document.getElementById('latest-time');

  const chartModeBmiBtn = document.getElementById('chart-mode-bmi');
  const chartModeWeightBtn = document.getElementById('chart-mode-weight');
  const chartSubtitle = document.getElementById('chart-subtitle');
  const chartEmpty = document.getElementById('chart-empty');
  const chartSvgWrap = document.getElementById('chart-svg-wrap');
  const chartSvg = document.getElementById('history-chart');
  const chartTooltip = document.getElementById('chart-tooltip');
  const legendBandText = document.getElementById('legend-band-text');

  const tableSubtitle = document.getElementById('table-subtitle');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const tableEmpty = document.getElementById('table-empty');
  const tableWrap = document.getElementById('table-wrap');
  const recordsTbody = document.getElementById('records-tbody');

  const confirmDialog = document.getElementById('confirm-dialog');
  const confirmCountEl = document.getElementById('confirm-count');
  const confirmCancelBtn = document.getElementById('confirm-cancel-btn');
  const confirmOkBtn = document.getElementById('confirm-ok-btn');
  const toastEl = document.getElementById('toast');

  // State (records kept sorted chronologically: oldest -> newest)
  let records = loadRecords();
  let chartMode = 'bmi'; // 'bmi' | 'weight'
  let feedbackTimer = null;
  let toastTimer = null;

  // Pre-fill last height for convenience
  if (records.length > 0) {
    heightInput.value = String(records[records.length - 1].heightCm);
  }

  function showToast(message, isWarning = false) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.toggle('is-warning', isWarning);
    toastEl.hidden = false;
    // Force reflow so repeat triggers animate smoothly
    void toastEl.offsetWidth;
    toastEl.classList.add('is-visible');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
      window.setTimeout(() => {
        if (!toastEl.classList.contains('is-visible')) {
          toastEl.hidden = true;
        }
      }, 240);
    }, 3000);
  }

  function showFeedback(message, isWarning = false) {
    saveFeedback.textContent = message;
    saveFeedback.style.color = isWarning ? '#b67213' : '#1d6f5c';
    saveFeedback.classList.add('is-visible');
    if (feedbackTimer) window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(() => {
      saveFeedback.classList.remove('is-visible');
    }, 3200);
  }

  function clearFieldErrors() {
    heightError.textContent = '';
    weightError.textContent = '';
    heightInput.classList.remove('is-invalid');
    weightInput.classList.remove('is-invalid');
  }

  function buildAdviceText(record, category, ideal) {
    if (category.key === 'normal') {
      return `您的 BMI 位於國家標準正常範圍（18.5 ≦ BMI < 24.0），請持續維持均衡飲食與規律運動。`;
    }
    if (category.key === 'under') {
      const diffBmi = (18.5 - record.bmi).toFixed(2);
      const diffKg = Math.max(0.1, ideal.min - record.weightKg).toFixed(1);
      return `低於正常下限 <strong>${diffBmi}</strong>（距理想體重下限約少 <strong>${diffKg} kg</strong>），建議均衡攝取營養並適度肌力運動。`;
    }
    const diffBmi = (record.bmi - 24).toFixed(2);
    const diffKg = Math.max(0.1, record.weightKg - ideal.max).toFixed(1);
    const extraNote =
      category.key === 'over'
        ? '建議開始力行健康體重管理，留意飲食熱量與每日活動量。'
        : '已達肥胖標準，建議積極進行健康體重管理，必要時諮詢醫師或營養師。';
    return `超過正常上限 <strong>${diffBmi}</strong>（距理想體重上限約多 <strong>${diffKg} kg</strong>），${extraNote}`;
  }

  function renderResult() {
    totalCountEl.textContent = `${records.length} 筆`;

    if (records.length === 0) {
      emptyResult.hidden = false;
      filledResult.hidden = true;
      return;
    }

    emptyResult.hidden = true;
    filledResult.hidden = false;

    const latest = records[records.length - 1];
    const prev = records.length >= 2 ? records[records.length - 2] : null;
    const category = classifyBmi(latest.bmi);
    const ideal = getIdealWeightRange(latest.heightCm);

    latestBmiEl.textContent = latest.bmi.toFixed(2);

    latestStatusBadge.textContent = category.label;
    latestStatusBadge.className = `status-badge ${category.toneClass}`;

    latestStandardBadge.textContent = category.flag;
    latestStandardBadge.className = `standard-badge ${category.flagClass}`;

    latestAdviceEl.innerHTML = buildAdviceText(latest, category, ideal);

    const clamped = Math.max(SCALE_MIN, Math.min(SCALE_MAX, latest.bmi));
    const pct = ((clamped - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100;
    scaleMarker.style.left = `${pct.toFixed(2)}%`;

    idealWeightRangeEl.textContent = `${ideal.min.toFixed(1)} – ${ideal.max.toFixed(1)} kg`;

    if (prev) {
      const dBmi = latest.bmi - prev.bmi;
      const dWeight = latest.weightKg - prev.weightKg;
      const signBmi = dBmi > 0 ? '+' : '';
      const signW = dWeight > 0 ? '+' : '';
      latestDeltaEl.textContent = `${signBmi}${dBmi.toFixed(2)}（${signW}${dWeight.toFixed(1)} kg）`;
    } else {
      latestDeltaEl.textContent = '首筆紀錄';
    }

    latestTimeEl.textContent = formatDateTime(latest.timestamp);
  }

  function renderTable() {
    const hasRecords = records.length > 0;
    exportCsvBtn.disabled = !hasRecords;
    clearAllBtn.disabled = !hasRecords;

    if (!hasRecords) {
      tableEmpty.hidden = false;
      tableWrap.hidden = true;
      tableSubtitle.textContent = '由新至舊排列，點擊右側按鈕可匯出完整 CSV 檔案。';
      return;
    }

    tableEmpty.hidden = true;
    tableWrap.hidden = false;

    const recentNewestFirst = records.slice(-MAX_RECENT).reverse();
    if (records.length > MAX_RECENT) {
      tableSubtitle.textContent = `目前共 ${records.length} 筆，列表顯示最近 ${MAX_RECENT} 筆（匯出 CSV 包含全部紀錄）。`;
    } else {
      tableSubtitle.textContent = `由新至舊排列，共 ${records.length} 筆紀錄，點擊右側按鈕可匯出 CSV 檔案。`;
    }

    const fragment = document.createDocumentFragment();
    for (const rec of recentNewestFirst) {
      const cat = classifyBmi(rec.bmi);
      const tr = document.createElement('tr');

      const tdTime = document.createElement('td');
      tdTime.className = 'time-cell';
      tdTime.textContent = formatDateTime(rec.timestamp);

      const tdHeight = document.createElement('td');
      tdHeight.className = 'num';
      tdHeight.textContent = rec.heightCm.toFixed(1);

      const tdWeight = document.createElement('td');
      tdWeight.className = 'num';
      tdWeight.textContent = rec.weightKg.toFixed(1);

      const tdBmi = document.createElement('td');
      tdBmi.className = 'num bmi-cell';
      tdBmi.textContent = rec.bmi.toFixed(2);

      const tdCat = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = `table-pill ${cat.toneClass}`;
      pill.textContent = cat.label;
      tdCat.appendChild(pill);

      const tdFlag = document.createElement('td');
      const flagSpan = document.createElement('span');
      flagSpan.className = `flag-text ${cat.flagClass}`;
      flagSpan.textContent = cat.flag;
      tdFlag.appendChild(flagSpan);

      const tdAction = document.createElement('td');
      tdAction.className = 'action-col';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'delete-row-btn';
      delBtn.setAttribute('aria-label', `刪除 ${formatDateTime(rec.timestamp)} 的紀錄`);
      delBtn.title = '刪除此筆紀錄';
      delBtn.innerHTML =
        '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true"><path d="M4.5 6h11M8 6V4.5a1 1 0 011-1h2a1 1 0 011 1V6m-5.5 0l.6 9.5a1 1 0 001 .9h3.8a1 1 0 001-.9L13.5 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      delBtn.addEventListener('click', () => {
        deleteRecord(rec.id);
      });
      tdAction.appendChild(delBtn);

      tr.append(tdTime, tdHeight, tdWeight, tdBmi, tdCat, tdFlag, tdAction);
      fragment.appendChild(tr);
    }

    recordsTbody.replaceChildren(fragment);
  }

  function showTooltip(rec, prevRec, xPx, yPx, wrapWidth) {
    const cat = classifyBmi(rec.bmi);
    const dText = prevRec
      ? (() => {
          const dv = chartMode === 'bmi' ? rec.bmi - prevRec.bmi : rec.weightKg - prevRec.weightKg;
          const unit = chartMode === 'bmi' ? '' : ' kg';
          const digits = chartMode === 'bmi' ? 2 : 1;
          return ` · 較前筆 ${dv > 0 ? '+' : ''}${dv.toFixed(digits)}${unit}`;
        })()
      : '';

    chartTooltip.innerHTML = '';

    const timeEl = document.createElement('div');
    timeEl.className = 'tooltip-time';
    timeEl.textContent = formatDateTime(rec.timestamp);

    const mainEl = document.createElement('div');
    mainEl.className = 'tooltip-main';

    const valEl = document.createElement('span');
    valEl.className = 'tooltip-bmi';
    valEl.textContent = chartMode === 'bmi' ? `BMI ${rec.bmi.toFixed(2)}` : `${rec.weightKg.toFixed(1)} kg`;

    const statusEl = document.createElement('span');
    statusEl.className = 'tooltip-status';
    statusEl.textContent = `${cat.shortLabel} · ${cat.flag}`;

    mainEl.append(valEl, statusEl);

    const subEl = document.createElement('div');
    subEl.className = 'tooltip-sub';
    subEl.textContent = `身高 ${rec.heightCm.toFixed(1)} cm · ${
      chartMode === 'bmi' ? `體重 ${rec.weightKg.toFixed(1)} kg` : `BMI ${rec.bmi.toFixed(2)}`
    }${dText}`;

    chartTooltip.append(timeEl, mainEl, subEl);
    chartTooltip.hidden = false;

    // Keep tooltip safely inside chart bounds
    const halfWidth = 96;
    const clampedX = Math.max(halfWidth, Math.min(wrapWidth - halfWidth, xPx));
    const adjustedY = yPx < 92 ? yPx + 114 : yPx;

    chartTooltip.style.left = `${clampedX}px`;
    chartTooltip.style.top = `${adjustedY}px`;
  }

  function hideTooltip() {
    chartTooltip.hidden = true;
  }

  function renderChart() {
    const recent = records.slice(-MAX_RECENT);

    if (recent.length === 0) {
      chartEmpty.hidden = false;
      chartSvgWrap.hidden = true;
      chartSubtitle.textContent = '紀錄後將依時間順序繪製變化曲線，並標示正常健康範圍。';
      hideTooltip();
      return;
    }

    chartEmpty.hidden = true;
    chartSvgWrap.hidden = false;
    hideTooltip();

    const isBmi = chartMode === 'bmi';
    const latest = recent[recent.length - 1];
    const ideal = getIdealWeightRange(latest.heightCm);

    chartSubtitle.textContent = `目前顯示最近 ${recent.length} 筆（由左至右為舊到新）· ${
      isBmi ? '虛線標示衛福部 18.5 / 24 / 27 門檻' : `綠帶標示最新身高 ${latest.heightCm.toFixed(1)} cm 的理想體重範圍`
    }`;

    legendBandText.textContent = isBmi
      ? '正常範圍 (18.5–24.0)'
      : `理想體重 (${ideal.min.toFixed(1)}–${ideal.max.toFixed(1)} kg)`;

    chartSvg.setAttribute('aria-label', isBmi ? '最近三十筆 BMI 歷史折線圖' : '最近三十筆體重歷史折線圖');

    const wrapWidth = chartSvgWrap.clientWidth || 680;
    const height = wrapWidth < 520 ? 240 : 280;
    const pad = { top: 24, right: 40, bottom: 36, left: 46 };
    const plotW = Math.max(120, wrapWidth - pad.left - pad.right);
    const plotH = height - pad.top - pad.bottom;

    chartSvg.setAttribute('viewBox', `0 0 ${wrapWidth} ${height}`);
    chartSvg.style.height = `${height}px`;
    chartSvg.replaceChildren();

    const values = recent.map((r) => (isBmi ? r.bmi : r.weightKg));
    const bandLow = isBmi ? 18.5 : ideal.min;
    const bandHigh = isBmi ? 24 : ideal.max;

    let minVal = Math.min(...values, bandLow);
    let maxVal = Math.max(...values, bandHigh);
    if (isBmi && maxVal >= 25) {
      maxVal = Math.max(maxVal, 27.5);
    }

    const span = Math.max(isBmi ? 4 : 6, maxVal - minVal);
    const yMin = Math.floor((minVal - span * 0.14) * 2) / 2;
    const yMax = Math.ceil((maxVal + span * 0.14) * 2) / 2;

    const toY = (v) => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;
    const toX = (idx) => {
      if (recent.length === 1) return pad.left + plotW / 2;
      return pad.left + (idx / (recent.length - 1)) * plotW;
    };

    // Defs (area gradient + clip path)
    const defs = createSvgEl('defs');
    const grad = createSvgEl('linearGradient', {
      id: 'lineAreaGrad',
      x1: '0',
      y1: '0',
      x2: '0',
      y2: '1',
    });
    grad.appendChild(createSvgEl('stop', { offset: '0%', 'stop-color': '#1d6f5c', 'stop-opacity': '0.18' }));
    grad.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': '#1d6f5c', 'stop-opacity': '0.01' }));
    defs.appendChild(grad);
    chartSvg.appendChild(defs);

    // Subtle horizontal grid lines
    const gridSteps = 4;
    for (let i = 0; i <= gridSteps; i++) {
      const val = yMin + ((yMax - yMin) * i) / gridSteps;
      const y = toY(val);
      chartSvg.appendChild(
        createSvgEl('line', {
          x1: pad.left,
          y1: y,
          x2: wrapWidth - pad.right,
          y2: y,
          stroke: 'rgba(23, 35, 31, 0.06)',
          'stroke-width': 1,
        })
      );

      const label = createSvgEl('text', {
        x: pad.left - 10,
        y: y + 4,
        'text-anchor': 'end',
        fill: '#788882',
        'font-size': 11,
        'font-weight': 500,
      });
      label.textContent = val.toFixed(val % 1 === 0 ? 0 : 1);
      chartSvg.appendChild(label);
    }

    // Normal range band
    const bandTop = Math.max(pad.top, toY(bandHigh));
    const bandBottom = Math.min(pad.top + plotH, toY(bandLow));
    if (bandBottom > bandTop) {
      chartSvg.appendChild(
        createSvgEl('rect', {
          x: pad.left,
          y: bandTop,
          width: plotW,
          height: bandBottom - bandTop,
          fill: 'rgba(29, 111, 92, 0.09)',
          rx: 4,
        })
      );
    }

    // Reference threshold dashed lines
    const thresholds = isBmi
      ? [
          { val: 18.5, color: '#2a789b', text: '18.5' },
          { val: 24, color: '#1d6f5c', text: '24' },
          { val: 27, color: '#c75824', text: '27' },
          { val: 30, color: '#b33838', text: '30' },
          { val: 35, color: '#842231', text: '35' },
        ]
      : [
          { val: ideal.min, color: '#2a789b', text: ideal.min.toFixed(1) },
          { val: ideal.max, color: '#1d6f5c', text: ideal.max.toFixed(1) },
        ];

    for (const t of thresholds) {
      if (t.val < yMin || t.val > yMax) continue;
      const y = toY(t.val);
      chartSvg.appendChild(
        createSvgEl('line', {
          x1: pad.left,
          y1: y,
          x2: wrapWidth - pad.right,
          y2: y,
          stroke: t.color,
          'stroke-opacity': 0.5,
          'stroke-width': 1,
          'stroke-dasharray': '4 4',
        })
      );
      const tLabel = createSvgEl('text', {
        x: wrapWidth - pad.right + 4,
        y: y + 3.5,
        fill: t.color,
        'font-size': 10,
        'font-weight': 700,
      });
      tLabel.textContent = t.text;
      chartSvg.appendChild(tLabel);
    }

    // X-axis date ticks (show up to 6 nicely spaced ticks)
    const tickIndices = new Set();
    if (recent.length === 1) {
      tickIndices.add(0);
    } else {
      const targetTicks = wrapWidth < 520 ? 4 : 6;
      const step = Math.max(1, Math.ceil((recent.length - 1) / (targetTicks - 1)));
      for (let i = 0; i < recent.length; i += step) {
        tickIndices.add(i);
      }
      tickIndices.add(recent.length - 1);
    }

    for (const idx of tickIndices) {
      const x = toX(idx);
      const dLabel = createSvgEl('text', {
        x,
        y: height - 10,
        'text-anchor': idx === 0 && recent.length > 1 ? 'start' : idx === recent.length - 1 && recent.length > 1 ? 'end' : 'middle',
        fill: '#788882',
        'font-size': 11,
        'font-weight': 500,
      });
      dLabel.textContent = formatShortDate(recent[idx].timestamp);
      chartSvg.appendChild(dLabel);
    }

    // Area + polyline path when >= 2 points
    const coords = recent.map((rec, idx) => ({
      rec,
      prev: idx > 0 ? recent[idx - 1] : null,
      x: toX(idx),
      y: toY(isBmi ? rec.bmi : rec.weightKg),
      val: isBmi ? rec.bmi : rec.weightKg,
    }));

    if (coords.length >= 2) {
      const lineD = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const areaD = `${lineD} L${coords[coords.length - 1].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`;

      chartSvg.appendChild(createSvgEl('path', { d: areaD, fill: 'url(#lineAreaGrad)' }));
      chartSvg.appendChild(
        createSvgEl('path', {
          d: lineD,
          fill: 'none',
          stroke: '#1d6f5c',
          'stroke-width': 2.5,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        })
      );
    } else {
      // Single point crisp horizontal guide + direct label
      const p = coords[0];
      const valTag = createSvgEl('text', {
        x: p.x,
        y: p.y - 14,
        'text-anchor': 'middle',
        fill: '#17231f',
        'font-size': 12.5,
        'font-weight': 700,
      });
      valTag.textContent = isBmi ? `BMI ${p.val.toFixed(2)}` : `${p.val.toFixed(1)} kg`;
      chartSvg.appendChild(valTag);
    }

    // Vertical hover guide line
    const hoverLine = createSvgEl('line', {
      x1: 0,
      y1: pad.top,
      x2: 0,
      y2: pad.top + plotH,
      stroke: 'rgba(23, 35, 31, 0.2)',
      'stroke-width': 1,
      'stroke-dasharray': '3 3',
      visibility: 'hidden',
    });
    chartSvg.appendChild(hoverLine);

    // Interactive points
    const baseRadius = coords.length > 20 ? 4.2 : 5.2;
    for (const p of coords) {
      const cat = classifyBmi(p.rec.bmi);
      const circle = createSvgEl('circle', {
        cx: p.x.toFixed(1),
        cy: p.y.toFixed(1),
        r: baseRadius,
        fill: cat.color,
        stroke: '#ffffff',
        'stroke-width': 2,
        class: 'chart-point',
        tabindex: '0',
        role: 'button',
        'aria-label': `${formatDateTime(p.rec.timestamp)}，BMI ${p.rec.bmi.toFixed(2)}，體重 ${p.rec.weightKg.toFixed(1)} 公斤，${cat.label}`,
      });

      const activate = () => {
        circle.setAttribute('r', String(baseRadius + 2.5));
        hoverLine.setAttribute('x1', p.x.toFixed(1));
        hoverLine.setAttribute('x2', p.x.toFixed(1));
        hoverLine.setAttribute('visibility', 'visible');
        showTooltip(p.rec, p.prev, p.x, p.y, wrapWidth);
      };

      const deactivate = () => {
        circle.setAttribute('r', String(baseRadius));
        hoverLine.setAttribute('visibility', 'hidden');
        hideTooltip();
      };

      circle.addEventListener('mouseenter', activate);
      circle.addEventListener('mouseleave', deactivate);
      circle.addEventListener('focus', activate);
      circle.addEventListener('blur', deactivate);

      chartSvg.appendChild(circle);
    }
  }

  function renderAll() {
    renderResult();
    renderChart();
    renderTable();
  }

  function deleteRecord(id) {
    records = records.filter((r) => r.id !== id);
    saveRecords(records);
    renderAll();
    showToast('已刪除該筆紀錄。');
  }

  function exportCsv() {
    if (records.length === 0) return;

    const header = ['日期時間', '身高(cm)', '體重(kg)', 'BMI', '體位判定', '是否超過標準'];
    const rows = records
      .slice()
      .reverse()
      .map((rec) => {
        const cat = classifyBmi(rec.bmi);
        return [
          formatDateTime(rec.timestamp),
          rec.heightCm.toFixed(1),
          rec.weightKg.toFixed(1),
          rec.bmi.toFixed(2),
          cat.label,
          cat.flag,
        ].map(csvCell);
      });

    const csvContent = '\uFEFF' + [header.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `bmi-records-${formatFileStamp(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast(`已匯出 ${records.length} 筆紀錄為 CSV 檔案。`);
  }

  // Event Listeners
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearFieldErrors();

    const heightVal = Number.parseFloat(heightInput.value.trim());
    const weightVal = Number.parseFloat(weightInput.value.trim());
    let hasError = false;

    if (!Number.isFinite(heightVal) || heightVal < 50 || heightVal > 250) {
      heightError.textContent = '請輸入合理的身高數值（50 – 250 cm）';
      heightInput.classList.add('is-invalid');
      hasError = true;
    }

    if (!Number.isFinite(weightVal) || weightVal < 10 || weightVal > 400) {
      weightError.textContent = '請輸入合理的體重數值（10 – 400 kg）';
      weightInput.classList.add('is-invalid');
      hasError = true;
    }

    if (hasError) {
      if (heightInput.classList.contains('is-invalid')) {
        heightInput.focus();
      } else {
        weightInput.focus();
      }
      return;
    }

    const heightCm = Math.round(heightVal * 10) / 10;
    const weightKg = Math.round(weightVal * 10) / 10;
    const bmi = calculateBmi(heightCm, weightKg);
    const now = new Date();

    const newRecord = {
      id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: now.toISOString(),
      heightCm,
      weightKg,
      bmi,
    };

    records.push(newRecord);
    const saved = saveRecords(records);

    heightInput.value = String(heightCm);
    weightInput.value = '';
    weightInput.focus();

    renderAll();

    const cat = classifyBmi(bmi);
    if (saved) {
      showFeedback(`已紀錄！BMI ${bmi.toFixed(2)}（${cat.label} · ${cat.flag}）`);
    } else {
      showFeedback('已計算結果，但瀏覽器無法寫入 localStorage。', true);
    }
  });

  heightInput.addEventListener('input', () => {
    if (heightInput.classList.contains('is-invalid')) {
      heightInput.classList.remove('is-invalid');
      heightError.textContent = '';
    }
  });

  weightInput.addEventListener('input', () => {
    if (weightInput.classList.contains('is-invalid')) {
      weightInput.classList.remove('is-invalid');
      weightError.textContent = '';
    }
  });

  chartModeBmiBtn.addEventListener('click', () => {
    if (chartMode === 'bmi') return;
    chartMode = 'bmi';
    chartModeBmiBtn.classList.add('is-active');
    chartModeBmiBtn.setAttribute('aria-pressed', 'true');
    chartModeWeightBtn.classList.remove('is-active');
    chartModeWeightBtn.setAttribute('aria-pressed', 'false');
    renderChart();
  });

  chartModeWeightBtn.addEventListener('click', () => {
    if (chartMode === 'weight') return;
    chartMode = 'weight';
    chartModeWeightBtn.classList.add('is-active');
    chartModeWeightBtn.setAttribute('aria-pressed', 'true');
    chartModeBmiBtn.classList.remove('is-active');
    chartModeBmiBtn.setAttribute('aria-pressed', 'false');
    renderChart();
  });

  exportCsvBtn.addEventListener('click', exportCsv);

  clearAllBtn.addEventListener('click', () => {
    if (records.length === 0) return;
    confirmCountEl.textContent = String(records.length);
    if (typeof confirmDialog.showModal === 'function') {
      confirmDialog.showModal();
    } else {
      if (window.confirm(`確定要清除全部 ${records.length} 筆紀錄嗎？此操作無法復原。`)) {
        records = [];
        saveRecords(records);
        renderAll();
        showToast('已清除全部紀錄。');
      }
    }
  });

  confirmCancelBtn.addEventListener('click', () => {
    confirmDialog.close();
  });

  confirmOkBtn.addEventListener('click', () => {
    records = [];
    saveRecords(records);
    confirmDialog.close();
    renderAll();
    showToast('已清除全部紀錄。');
  });

  confirmDialog.addEventListener('click', (e) => {
    if (e.target === confirmDialog) {
      confirmDialog.close();
    }
  });

  // Hide tooltip when clicking outside chart
  document.addEventListener('click', (e) => {
    if (!chartSvgWrap.contains(e.target)) {
      hideTooltip();
    }
  });

  // Responsive SVG redraw
  if (typeof ResizeObserver === 'function') {
    let lastW = 0;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        if (w > 0 && Math.abs(w - lastW) >= 2) {
          lastW = w;
          renderChart();
        }
      }
    });
    ro.observe(chartSvgWrap);
  } else {
    window.addEventListener('resize', renderChart);
  }

  // Initial render
  renderAll();
})();
