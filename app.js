(() => {
  "use strict";

  const STORAGE_KEY = "lkpd-eksperimen-gelombang-v1";
  const MIN_TRIALS = 5;
  const MAX_PHOTO_LENGTH = 600000;
  const FIXED_GRAPH = Object.freeze({ positionMax: 10, timeMax: 10, displacementMax: 2, wavelengthMin: 0.5, wavelengthMax: 5, periodMin: 0.5, periodMax: 5 });
  const PARAMS = [
    { key: "A", label: "Amplitudo, A", unit: "m", baseMin: 0.01, baseMax: 2 },
    { key: "T", label: "Periode, T", unit: "s", baseMin: FIXED_GRAPH.periodMin, baseMax: FIXED_GRAPH.periodMax },
    { key: "mediumSpeed", label: "Cepat rambat acuan medium, vₘ", unit: "m/s", baseMin: 0.1, baseMax: 10 }
  ];
  const GROUP_CONFIGS = Object.freeze({
    "1": { variableKey: "A", variableLabel: "amplitudo A", tableTask: "Ubah A · T tetap 2 s · vₘ tetap 1 m/s", valuePrompt: "Nilai A yang dicoba (m)", fixedSummary: "T = 2 s dan vₘ = 1 m/s", defaults: { A: "1", T: "2", mediumSpeed: "1" } },
    "2": { variableKey: "T", variableLabel: "periode T", tableTask: "Ubah T · A tetap 1 m · vₘ tetap 1 m/s", valuePrompt: "Nilai T yang dicoba (s)", fixedSummary: "A = 1 m dan vₘ = 1 m/s", defaults: { A: "1", T: "2", mediumSpeed: "1" } },
    "3": { variableKey: "mediumSpeed", variableLabel: "kondisi medium vₘ", tableTask: "Ubah vₘ · A tetap 1 m · T tetap 2 s", valuePrompt: "Nilai vₘ yang dicoba (m/s)", fixedSummary: "A = 1 m dan T = 2 s", defaults: { A: "1", T: "2", mediumSpeed: "1" } }
  });
  const OBSERVATION_FIELDS = [
    ["lambda", "Panjang gelombang, λ"],
    ["f", "Frekuensi, f"],
    ["v", "Cepat rambat, v"]
  ];
  const idNumber = new Intl.NumberFormat("id-ID", { maximumSignificantDigits: 5 });

  function blankTrial() {
    return {
      snapshot: null,
      condition: "",
      readings: { A: "", lambda: "", T: "", f: "", v: "", note: "" },
      calculations: { fStep: "", vStep: "" },
      photos: [],
      autoNote: "",
      manualNote: "",
      feedback: ""
    };
  }

  function freshState() {
    return {
      version: 1,
      identity: { nama: "", kelas: "", kelompok: "", tanggal: "" },
      sim: { inputs: { A: "", T: "", mediumSpeed: "" }, selectedTime: 0, selectedPosition: 0 },
      trials: Array.from({ length: MIN_TRIALS }, blankTrial),
      answers: { analysisA: "", analysisB: "", analysisC: "", conclusion: "" }
    };
  }

  function stringValue(value) {
    return typeof value === "string" ? value : (value == null ? "" : String(value));
  }

  function removeGeneratedNote(note, generated) {
    const text = stringValue(note);
    if (!generated) return text.trim();
    return text.replace(generated, "").replace(/^[\s·•,;|—-]+|[\s·•,;|—-]+$/g, "").trim();
  }

  function cleanTrial(value) {
    const trial = blankTrial();
    if (!value || typeof value !== "object") return trial;
    if (value.snapshot && typeof value.snapshot === "object") {
      const snapshot = {};
      ["A", "lambda", "T", "f", "v", "mediumSpeed", "selectedTime", "selectedPosition"].forEach((key) => {
        const n = Number(value.snapshot[key]);
        if (Number.isFinite(n) && n >= 0) snapshot[key] = n;
      });
      if (["A", "lambda", "T", "f", "v"].every((key) => Number.isFinite(snapshot[key]) && snapshot[key] > 0)) {
        trial.snapshot = snapshot;
      }
    }
    trial.condition = stringValue(value.condition);
    if (value.readings && typeof value.readings === "object") {
      Object.keys(trial.readings).forEach((key) => { trial.readings[key] = stringValue(value.readings[key]); });
    }
    if (value.calculations && typeof value.calculations === "object") {
      Object.keys(trial.calculations).forEach((key) => { trial.calculations[key] = stringValue(value.calculations[key]); });
    }
    trial.feedback = stringValue(value.feedback);
    trial.autoNote = stringValue(value.autoNote);
    trial.manualNote = value.manualNote === undefined
      ? removeGeneratedNote(trial.readings.note, trial.autoNote)
      : stringValue(value.manualNote);
    if (Array.isArray(value.photos)) {
      trial.photos = value.photos.filter((photo) => photo && (photo.kind === "position" || photo.kind === "time")
        && typeof photo.dataUrl === "string"
        && photo.dataUrl.length <= MAX_PHOTO_LENGTH
        && photo.dataUrl.startsWith("data:image/jpeg;base64,"))
        .slice(-2)
        .map((photo) => ({
          kind: photo.kind,
          dataUrl: photo.dataUrl,
          capturedAt: stringValue(photo.capturedAt),
          mediumSpeed: Number.isFinite(Number(photo.mediumSpeed)) ? Number(photo.mediumSpeed) : null,
          selectedTime: Number.isFinite(Number(photo.selectedTime)) ? Number(photo.selectedTime) : 0,
          selectedPosition: Number.isFinite(Number(photo.selectedPosition)) ? Number(photo.selectedPosition) : 0
        }));
    }
    return trial;
  }

  function loadState() {
    const state = freshState();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return state;
      if (saved.identity && typeof saved.identity === "object") {
        Object.keys(state.identity).forEach((key) => { state.identity[key] = stringValue(saved.identity[key]); });
      }
      if (saved.sim && typeof saved.sim === "object") {
        if (saved.sim.inputs && typeof saved.sim.inputs === "object") {
          ["A", "T"].forEach((key) => { state.sim.inputs[key] = stringValue(saved.sim.inputs[key]); });
          if (saved.sim.inputs.mediumSpeed != null && saved.sim.inputs.mediumSpeed !== "") {
            state.sim.inputs.mediumSpeed = stringValue(saved.sim.inputs.mediumSpeed);
          } else {
            const oldLambda = parsePositive(saved.sim.inputs.lambda);
            const oldPeriod = parsePositive(saved.sim.inputs.T);
            if (oldLambda != null && oldPeriod != null && Number.isFinite(oldLambda / oldPeriod)) {
              state.sim.inputs.mediumSpeed = String(oldLambda / oldPeriod);
            }
          }
        }
        const time = Number(saved.sim.selectedTime);
        const position = Number(saved.sim.selectedPosition);
        state.sim.selectedTime = Number.isFinite(time) && time >= 0 ? time : 0;
        state.sim.selectedPosition = Number.isFinite(position) && position >= 0 ? position : 0;
      }
      if (Array.isArray(saved.trials)) state.trials = saved.trials.map(cleanTrial);
      while (state.trials.length < MIN_TRIALS) state.trials.push(blankTrial());
      if (saved.answers && typeof saved.answers === "object") {
        Object.keys(state.answers).forEach((key) => { state.answers[key] = stringValue(saved.answers[key]); });
      }
    } catch (_) {
      return state;
    }
    return state;
  }

  let state = loadState();
  let lastValid = null;
  let saveTimer = 0;
  let animationFrame = 0;
  let animationStartMs = 0;
  let animationStartTime = 0;
  let animationTime = 0;
  let isPlaying = false;
  let isSavingExperiment = false;
  let hasStarted = false;
  let storageFailed = false;
  let activeSliderKey = null;

  const el = (id) => document.getElementById(id);
  const obsRows = el("observation-rows");
  const calcRows = el("calculation-rows");
  const saveStatus = el("save-status");
  const playButton = el("play-button");
  const pauseButton = el("pause-button");

  function parsePositive(raw) {
    const text = stringValue(raw).trim().replace(/\s+/g, "").replace(",", ".");
    if (!text || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
    const value = Number(text);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return "—";
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e7 || abs < 1e-4)) {
      return new Intl.NumberFormat("id-ID", { notation: "scientific", maximumSignificantDigits: 4 }).format(value);
    }
    return idNumber.format(value);
  }

  function escapeHtml(value) {
    return stringValue(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function persistNow(explicit = false) {
    window.clearTimeout(saveTimer);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageFailed = false;
      saveStatus.textContent = explicit ? "Perubahan tersimpan di browser pada perangkat ini." : "Perubahan tersimpan otomatis di browser pada perangkat ini.";
    } catch (_) {
      storageFailed = true;
      saveStatus.textContent = "Penyimpanan browser tidak tersedia. Unduh LKPD sebagai PPTX agar jawabanmu tetap tersimpan.";
    }
  }

  function queueSave() {
    if (!storageFailed) saveStatus.textContent = "Menyimpan perubahan…";
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => persistNow(false), 260);
  }

  function announce(message) {
    el("live-announcement").textContent = message;
  }

  function setFieldError(key, message) {
    const field = document.querySelector(`.parameter-field[data-param="${key}"]`);
    field.classList.toggle("invalid", Boolean(message));
    el(`error-${key}`).textContent = message;
    el(`input-${key}`).setAttribute("aria-invalid", message ? "true" : "false");
  }

  function parameterBounds(param, values) {
    let min = param.baseMin;
    let max = param.baseMax;
    if (param.key === "T" && Number.isFinite(values.mediumSpeed) && values.mediumSpeed > 0) {
      min = Math.max(min, FIXED_GRAPH.wavelengthMin / values.mediumSpeed);
      max = Math.min(max, FIXED_GRAPH.wavelengthMax / values.mediumSpeed);
    } else if (param.key === "mediumSpeed" && Number.isFinite(values.T) && values.T > 0) {
      min = Math.max(min, FIXED_GRAPH.wavelengthMin / values.T);
      max = Math.min(max, FIXED_GRAPH.wavelengthMax / values.T);
    }
    if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return { min: param.baseMin, max: param.baseMax };
    return { min, max };
  }

  function updateRangeForParameter(param, value, bounds) {
    const range = el(`range-${param.key}`);
    const min = bounds.min;
    const max = bounds.max;
    range.min = String(min);
    range.max = String(max);
    range.step = "any";
    range.value = String(Math.min(max, Math.max(min, value)));
    range.disabled = false;
  }

  function updateRangeHints(values) {
    const periodBounds = parameterBounds(PARAMS.find((param) => param.key === "T"), values);
    const mediumBounds = parameterBounds(PARAMS.find((param) => param.key === "mediumSpeed"), values);
    el("range-hint-T").textContent = `Rentang saat ini ${formatNumber(periodBounds.min)}–${formatNumber(periodBounds.max)} s agar λ tetap terbaca pada grafik posisi.`;
    el("range-hint-mediumSpeed").textContent = `Rentang saat ini ${formatNumber(mediumBounds.min)}–${formatNumber(mediumBounds.max)} m/s untuk T yang dipilih.`;
  }

  function updateGroupQuestionAccess() {
    const selected = state.identity.kelompok;
    document.querySelectorAll("[data-group-tab]").forEach((tab) => {
      tab.classList.toggle("is-assigned", tab.dataset.groupTab === selected);
    });
    document.querySelectorAll("[data-group-question]").forEach((card) => {
      const active = card.dataset.groupQuestion === selected && Boolean(GROUP_CONFIGS[selected]);
      const textarea = card.querySelector("textarea[data-answer]");
      const lock = card.querySelector(".question-lock");
      card.classList.toggle("is-current", active);
      card.classList.toggle("is-locked", !active);
      card.setAttribute("aria-disabled", String(!active));
      if (textarea) textarea.disabled = !active;
      if (lock) lock.hidden = active;
    });
    const conclusion = document.querySelector('[data-answer="conclusion"]');
    if (conclusion) conclusion.disabled = !GROUP_CONFIGS[selected];
  }

  function activateGroupQuestionTab(groupKey, focusTab = false) {
    const selectedTab = GROUP_CONFIGS[String(groupKey)] ? String(groupKey) : "1";
    document.querySelectorAll("[data-group-tab]").forEach((tab) => {
      const active = tab.dataset.groupTab === selectedTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focusTab) tab.focus();
    });
    document.querySelectorAll("[data-group-question]").forEach((panel) => {
      panel.hidden = panel.dataset.groupQuestion !== selectedTab;
    });
  }

  function updateGroupDependentFields() {
    const hasGroup = Boolean(GROUP_CONFIGS[state.identity.kelompok]);
    obsRows.querySelectorAll("input[data-field], textarea[data-field]").forEach((input) => { input.disabled = !hasGroup; });
    obsRows.querySelectorAll('button[data-action="check"]').forEach((button) => { button.disabled = !hasGroup; });
    calcRows.querySelectorAll("input[data-calc-field]").forEach((input) => { input.disabled = !hasGroup; });
    el("add-trial").disabled = !hasGroup;
    updateGroupQuestionAccess();
  }

  function updateGroupParameterAccess() {
    const config = GROUP_CONFIGS[state.identity.kelompok];
    PARAMS.forEach(({ key }) => {
      const editable = Boolean(config && config.variableKey === key);
      el(`input-${key}`).disabled = !editable;
      if (!editable) el(`range-${key}`).disabled = true;
    });
  }

  function updateGroupStatus() {
    const config = GROUP_CONFIGS[state.identity.kelompok];
    const simNote = el("group-simulation-note");
    const identityNote = el("identity-group-status");
    const identityLink = el("group-identity-link");
    const startButton = el("start-experiment");
    const groupBadge = el("worksheet-group-tag");
    if (!config) {
      simNote.textContent = "Pilih kelompok pada identitas LKPD sebelum memulai eksperimen.";
      identityNote.textContent = "Pilih kelompok untuk mengaktifkan tombol mulai.";
      identityLink.hidden = false;
      startButton.disabled = true;
      groupBadge.textContent = "Kelompok —";
      return;
    }
    const groupName = `Kelompok ${state.identity.kelompok}`;
    simNote.textContent = `${groupName}: ubah hanya ${config.variableLabel}. Nilai awal A = 1 m, T = 2 s, vₘ = 1 m/s. Nilai tetap: ${config.fixedSummary}.`;
    identityNote.textContent = `${groupName} dipilih. Tekan “Mulai eksperimen” untuk masuk ke metode eksperimen.`;
    identityLink.hidden = true;
    startButton.disabled = false;
    groupBadge.textContent = groupName;
  }

  function applyGroupSelection(groupKey) {
    const config = GROUP_CONFIGS[groupKey];
    state.sim.inputs = config ? { ...config.defaults } : { A: "", T: "", mediumSpeed: "" };
    PARAMS.forEach(({ key }) => { el(`input-${key}`).value = state.sim.inputs[key]; });
    state.sim.selectedTime = 0;
    state.sim.selectedPosition = 0;
    animationTime = 0;
    lastValid = null;
    updateGroupStatus();
    renderTrialRows();
    renderCalculationRows();
    updateGroupDependentFields();
    activateGroupQuestionTab(groupKey);
    updateSimulation();
    queueSave();
  }

  function groupHasWork() {
    const trialsHaveWork = state.trials.some((trial) => Boolean(trial.snapshot || trial.photos.length || trial.condition.trim() || trial.feedback)
      || Object.values(trial.readings).some((value) => stringValue(value).trim() !== "")
      || Object.values(trial.calculations).some((value) => stringValue(value).trim() !== ""));
    return trialsHaveWork || Object.values(state.answers).some((value) => stringValue(value).trim() !== "");
  }

  function clearGroupWork() {
    state.trials = Array.from({ length: MIN_TRIALS }, blankTrial);
    state.answers = { analysisA: "", analysisB: "", analysisC: "", conclusion: "" };
    Object.entries(state.answers).forEach(([key, value]) => {
      const answerField = document.querySelector(`[data-answer="${key}"]`);
      if (answerField) answerField.value = value;
    });
  }

  function showEmptyCharts(message) {
    ["position-chart-wrap", "time-chart-wrap"].forEach((id) => {
      const wrap = el(id);
      wrap.classList.remove("is-ready");
      const empty = wrap.querySelector(".empty-chart");
      empty.textContent = message;
      const svg = wrap.querySelector("svg");
      svg.innerHTML = "";
      svg.removeAttribute("viewBox");
    });
    el("time-slider").disabled = true;
    el("position-slider").disabled = true;
    el("time-output").textContent = "—";
    el("position-output").textContent = "—";
  }

  function niceStep(maximum, divisions = 5) {
    const raw = maximum / divisions;
    if (!Number.isFinite(raw) || raw <= 0) return maximum;
    const power = Math.pow(10, Math.floor(Math.log10(raw)));
    if (!Number.isFinite(power) || power <= 0) return raw;
    const fraction = raw / power;
    const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
    const step = nice * power;
    return Number.isFinite(step) && step > 0 ? step : raw;
  }

  function chartSvg(kind, values, selectedTime, selectedPosition) {
    const width = 800;
    const height = 300;
    const margin = { left: 68, right: 23, top: 29, bottom: 50 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const yMax = FIXED_GRAPH.displacementMax;
    const xMax = kind === "position" ? FIXED_GRAPH.positionMax : FIXED_GRAPH.timeMax;
    const x = (value) => margin.left + (value / xMax) * plotWidth;
    const y = (value) => margin.top + ((yMax - value) / (2 * yMax)) * plotHeight;
    const yStep = niceStep(yMax * 2, 5);
    const xStep = niceStep(xMax, 6);
    const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">`];
    parts.push(`<title>${kind === "position" ? "Grafik simpangan terhadap posisi" : "Grafik simpangan terhadap waktu"}</title>`);

    for (let i = 0; i <= 5; i += 1) {
      const ratio = i / 5;
      const px = margin.left + ratio * plotWidth;
      const value = xMax * ratio;
      parts.push(`<line class="grid-line" x1="${px}" y1="${margin.top}" x2="${px}" y2="${margin.top + plotHeight}"/>`);
      parts.push(`<text class="tick-text" x="${px}" y="${height - 26}" text-anchor="middle">${escapeHtml(formatNumber(value))}</text>`);
    }
    for (let i = -2; i <= 2; i += 1) {
      const value = yMax * (i / 2);
      const py = y(value);
      parts.push(`<line class="grid-line" x1="${margin.left}" y1="${py}" x2="${margin.left + plotWidth}" y2="${py}"/>`);
      parts.push(`<text class="tick-text" x="${margin.left - 10}" y="${py + 4}" text-anchor="end">${escapeHtml(formatNumber(value))}</text>`);
    }
    parts.push(`<line class="axis-line" x1="${margin.left}" y1="${y(0)}" x2="${margin.left + plotWidth}" y2="${y(0)}"/>`);
    parts.push(`<line class="axis-line" x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${margin.top + plotHeight}"/>`);

    const sampleCount = 500;
    let path = "";
    for (let i = 0; i <= sampleCount; i += 1) {
      const q = xMax * (i / sampleCount);
      const displacement = kind === "position"
        ? values.A * Math.sin((2 * Math.PI * (q / values.lambda)) - (2 * Math.PI * (selectedTime / values.T)))
        : values.A * Math.sin((2 * Math.PI * (selectedPosition / values.lambda)) - (2 * Math.PI * (q / values.T)));
      const px = kind === "position" ? x(q) : x(q);
      path += `${i === 0 ? "M" : "L"}${px.toFixed(2)},${y(displacement).toFixed(2)} `;
    }
    parts.push(`<path class="wave-line" d="${path.trim()}"/>`);

    if (kind === "position") {
      let peakPosition = (values.lambda / 4 + (selectedTime / values.T) * values.lambda) % values.lambda;
      if (peakPosition < values.lambda * 1e-12) peakPosition = values.lambda;
      const peakX = x(peakPosition);
      const peakY = y(values.A);
      const zeroY = y(0);
      const lambdaEnd = x(peakPosition + values.lambda);
      const lambdaY = y(-1.65);
      parts.push(`<line class="marker-line" x1="${peakX}" y1="${zeroY}" x2="${peakX}" y2="${lambdaY}"/>`);
      parts.push(`<line class="marker-line" x1="${lambdaEnd}" y1="${zeroY}" x2="${lambdaEnd}" y2="${lambdaY}"/>`);
      parts.push(`<line class="marker-arrow" x1="${peakX}" y1="${zeroY - 2}" x2="${peakX}" y2="${peakY + 3}"/>`);
      parts.push(`<path class="marker-arrow" d="M${peakX - 4},${zeroY - 2} L${peakX},${zeroY - 7} L${peakX + 4},${zeroY - 2} M${peakX - 4},${peakY + 3} L${peakX},${peakY + 8} L${peakX + 4},${peakY + 3}"/>`);
      parts.push(`<text class="marker-label" x="${peakX + 7}" y="${(peakY + zeroY) / 2}" text-anchor="start">A</text>`);
      parts.push(`<line class="marker-arrow" x1="${peakX + 2}" y1="${lambdaY}" x2="${lambdaEnd - 2}" y2="${lambdaY}"/>`);
      parts.push(`<path class="marker-arrow" d="M${peakX + 2},${lambdaY - 4} L${peakX - 3},${lambdaY} L${peakX + 2},${lambdaY + 4} M${lambdaEnd - 2},${lambdaY - 4} L${lambdaEnd + 3},${lambdaY} L${lambdaEnd - 2},${lambdaY + 4}"/>`);
      parts.push(`<text class="marker-label" x="${(peakX + lambdaEnd) / 2}" y="${lambdaY + 15}" text-anchor="middle">λ</text>`);
      const selectedX = x(selectedPosition);
      parts.push(`<line class="marker-line-blue" x1="${selectedX}" y1="${margin.top}" x2="${selectedX}" y2="${margin.top + plotHeight}"/>`);
      parts.push(`<circle class="wave-dot" cx="${selectedX}" cy="${y(values.A * Math.sin((2 * Math.PI * (selectedPosition / values.lambda)) - (2 * Math.PI * (selectedTime / values.T))))}" r="5"/>`);
      parts.push(`<line x1="${width - 173}" y1="16" x2="${width - 153}" y2="16" class="marker-line"/><text class="legend-label" x="${width - 147}" y="20">A dan λ</text>`);
      parts.push(`<line x1="${width - 82}" y1="16" x2="${width - 62}" y2="16" class="marker-line-blue"/><text class="legend-label" x="${width - 56}" y="20">posisi x</text>`);
      parts.push(`<text class="axis-label" x="${margin.left + plotWidth / 2}" y="${height - 4}" text-anchor="middle">Posisi, x (m)</text>`);
    } else {
      const periodX1 = x(0);
      const periodX2 = x(values.T);
      const periodY = y(-1.65);
      parts.push(`<line class="marker-line" x1="${periodX1}" y1="${margin.top}" x2="${periodX1}" y2="${periodY}"/>`);
      parts.push(`<line class="marker-line" x1="${periodX2}" y1="${margin.top}" x2="${periodX2}" y2="${periodY}"/>`);
      parts.push(`<line class="marker-arrow" x1="${periodX1 + 3}" y1="${periodY}" x2="${periodX2 - 3}" y2="${periodY}"/>`);
      parts.push(`<path class="marker-arrow" d="M${periodX1 + 3},${periodY - 4} L${periodX1 - 2},${periodY} L${periodX1 + 3},${periodY + 4} M${periodX2 - 3},${periodY - 4} L${periodX2 + 2},${periodY} L${periodX2 - 3},${periodY + 4}"/>`);
      parts.push(`<text class="marker-label" x="${(periodX1 + periodX2) / 2}" y="${periodY + 15}" text-anchor="middle">T</text>`);
      const currentX = x(selectedTime % xMax);
      const currentYValue = values.A * Math.sin((2 * Math.PI * (selectedPosition / values.lambda)) - (2 * Math.PI * ((selectedTime % values.T) / values.T)));
      parts.push(`<line class="marker-line-blue" x1="${currentX}" y1="${margin.top}" x2="${currentX}" y2="${margin.top + plotHeight}"/>`);
      parts.push(`<circle class="wave-dot" cx="${currentX}" cy="${y(currentYValue)}" r="5"/>`);
      parts.push(`<line x1="${width - 99}" y1="16" x2="${width - 79}" y2="16" class="marker-line"/><text class="legend-label" x="${width - 73}" y="20">periode T</text>`);
      parts.push(`<line x1="${width - 190}" y1="16" x2="${width - 170}" y2="16" class="marker-line-blue"/><text class="legend-label" x="${width - 164}" y="20">waktu dipilih</text>`);
      parts.push(`<text class="axis-label" x="${margin.left + plotWidth / 2}" y="${height - 4}" text-anchor="middle">Waktu, t (s)</text>`);
    }
    parts.push(`<text class="axis-label" transform="translate(16 ${margin.top + plotHeight / 2}) rotate(-90)" text-anchor="middle">Simpangan, y (m)</text>`);
    parts.push("</svg>");
    return parts.join("");
  }

  function drawCharts(values, selectedTime = animationTime, selectedPosition = state.sim.selectedPosition) {
    const positionWrap = el("position-chart-wrap");
    const timeWrap = el("time-chart-wrap");
    positionWrap.classList.add("is-ready");
    timeWrap.classList.add("is-ready");
    el("position-chart").outerHTML = chartSvg("position", values, selectedTime, selectedPosition).replace("<svg xmlns=", '<svg id="position-chart" class="chart" aria-label="Grafik simpangan terhadap posisi" xmlns=');
    el("time-chart").outerHTML = chartSvg("time", values, selectedTime, selectedPosition).replace("<svg xmlns=", '<svg id="time-chart" class="chart" aria-label="Grafik simpangan terhadap waktu" xmlns=');
    el("time-output").textContent = formatNumber(selectedTime);
    el("position-output").textContent = formatNumber(selectedPosition);
  }

  function styledSvgCopy(svg) {
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const originals = [svg, ...svg.querySelectorAll("*")];
    const copies = [clone, ...clone.querySelectorAll("*")];
    const properties = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "font-family", "font-size", "font-weight", "text-anchor"];
    originals.forEach((original, index) => {
      const computed = window.getComputedStyle(original);
      const inline = copies[index].getAttribute("style") || "";
      const declarations = properties.map((property) => `${property}:${computed.getPropertyValue(property)}`).join(";");
      copies[index].setAttribute("style", `${inline}${inline ? ";" : ""}${declarations}`);
    });
    return clone;
  }

  async function graphToPhoto(svg, kind, trialNumber, values, selectedTime, selectedPosition) {
    const svgMarkup = new XMLSerializer().serializeToString(styledSvgCopy(svg));
    const imageUrl = URL.createObjectURL(new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const imageElement = new Image();
      await new Promise((resolve, reject) => {
        imageElement.onload = resolve;
        imageElement.onerror = () => reject(new Error("Grafik tidak dapat disiapkan sebagai foto."));
        imageElement.src = imageUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 525;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Peramban tidak dapat menyiapkan gambar grafik.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#24332d";
      context.font = "600 22px Segoe UI, Arial, sans-serif";
      const graphTitle = kind === "position" ? "Grafik simpangan terhadap posisi (y terhadap x)" : "Grafik simpangan terhadap waktu (y terhadap t)";
      context.fillText(`Percobaan ${trialNumber} · ${graphTitle}`, 24, 30);
      context.fillStyle = "#66756e";
      context.font = "15px Segoe UI, Arial, sans-serif";
      const graphContext = kind === "position"
        ? `A = ${formatNumber(values.A)} m · T = ${formatNumber(values.T)} s · vₘ = ${formatNumber(values.mediumSpeed)} m/s · waktu = ${formatNumber(selectedTime)} s`
        : `A = ${formatNumber(values.A)} m · T = ${formatNumber(values.T)} s · vₘ = ${formatNumber(values.mediumSpeed)} m/s · posisi = ${formatNumber(selectedPosition)} m`;
      context.fillText(graphContext, 24, 54);
      context.drawImage(imageElement, 0, 65, canvas.width, 450);
      return canvas.toDataURL("image/jpeg", 0.9);
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }

  function generatedPhotoNote(photos) {
    const positionPhoto = photos.find((photo) => photo.kind === "position");
    const timePhoto = photos.find((photo) => photo.kind === "time");
    const notes = [];
    if (positionPhoto) notes.push(`grafik posisi (y terhadap x), pada waktu ${formatNumber(positionPhoto.selectedTime)} s`);
    if (timePhoto) notes.push(`grafik waktu (y terhadap t), pada posisi ${formatNumber(timePhoto.selectedPosition)} m`);
    const mediumPhoto = photos.find((photo) => Number.isFinite(photo.mediumSpeed));
    const medium = mediumPhoto ? `Kondisi medium vₘ = ${formatNumber(mediumPhoto.mediumSpeed)} m/s. ` : "";
    return notes.length ? `${medium}Foto ${notes.join("; foto ")}. Gambar grafik terlampir.` : "";
  }

  async function snapshotNextTrial() {
    if (!lastValid) {
      el("capture-status").textContent = "Masukkan nilai A, T, dan vₘ yang valid sebelum menyimpan percobaan.";
      announce(el("capture-status").textContent);
      return;
    }
    const saveButton = el("save-snapshot");
    if (isSavingExperiment) return;
    isSavingExperiment = true;
    saveButton.disabled = true;
    el("capture-status").textContent = "Menyimpan kondisi dan menyiapkan kedua grafik…";
    const capturedValues = { ...lastValid };
    const selectedTime = isPlaying ? animationTime : state.sim.selectedTime;
    const selectedPosition = state.sim.selectedPosition;
    let index = state.trials.findIndex((trial) => !trial.snapshot
      || !trial.photos.some((photo) => photo.kind === "position")
      || !trial.photos.some((photo) => photo.kind === "time"));
    const createTrial = index < 0;
    if (createTrial) index = state.trials.length;
    const savingGroup = state.identity.kelompok;
    try {
      const [positionDataUrl, timeDataUrl] = await Promise.all([
        graphToPhoto(el("position-chart"), "position", index + 1, capturedValues, selectedTime, selectedPosition),
        graphToPhoto(el("time-chart"), "time", index + 1, capturedValues, selectedTime, selectedPosition)
      ]);
      if (positionDataUrl.length > MAX_PHOTO_LENGTH || timeDataUrl.length > MAX_PHOTO_LENGTH) {
        throw new Error("Ukuran foto grafik terlalu besar untuk disimpan di perangkat ini.");
      }
      if (state.identity.kelompok !== savingGroup) {
        throw new Error("Kelompok berubah saat penyimpanan berlangsung. Ulangi simpan percobaan.");
      }

      if (createTrial) state.trials.push(blankTrial());
      const trial = state.trials[index];
      const previousAutoNote = trial.autoNote;
      const capturedAt = new Date().toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" });
      trial.snapshot = {
        A: capturedValues.A,
        lambda: capturedValues.lambda,
        T: capturedValues.T,
        mediumSpeed: capturedValues.mediumSpeed,
        f: capturedValues.f,
        v: capturedValues.v,
        selectedTime,
        selectedPosition
      };
      trial.photos = [
        { kind: "position", dataUrl: positionDataUrl, capturedAt, mediumSpeed: capturedValues.mediumSpeed, selectedTime, selectedPosition },
        { kind: "time", dataUrl: timeDataUrl, capturedAt, mediumSpeed: capturedValues.mediumSpeed, selectedTime, selectedPosition }
      ];
      trial.autoNote = generatedPhotoNote(trial.photos);
      if (!trial.manualNote && previousAutoNote) trial.manualNote = removeGeneratedNote(trial.readings.note, previousAutoNote);
      trial.readings.note = [trial.manualNote.trim(), trial.autoNote].filter(Boolean).join("\n");
      trial.feedback = "";
      state.sim.selectedTime = selectedTime;
      animationTime = selectedTime;
      renderTrialRows();
      renderCalculationRows();
      persistNow(true);
      el("view-captured").hidden = false;
      el("capture-status").textContent = storageFailed
        ? `Percobaan ${index + 1} sudah terisi, tetapi browser gagal menyimpan data di perangkat. Unduh LKPD sebagai PPTX agar tidak hilang.`
        : `Pengaturan dan kedua grafik tersimpan pada LKPD · Percobaan ${index + 1}. Isian hasil pengamatan tetap untuk dikerjakan.`;
      announce(el("capture-status").textContent);
      document.querySelector(`tr[data-row="${index}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (error) {
      el("capture-status").textContent = error instanceof Error ? error.message : "Percobaan dan kedua grafik tidak dapat disimpan.";
      announce(el("capture-status").textContent);
    } finally {
      isSavingExperiment = false;
      saveButton.disabled = !lastValid;
    }
  }

  function updateSimulation() {
    if (isPlaying) stopPlayback(true);
    if (!GROUP_CONFIGS[state.identity.kelompok]) {
      lastValid = null;
      updateGroupStatus();
      updateGroupParameterAccess();
      PARAMS.forEach(({ key }) => setFieldError(key, ""));
      ["time-slider", "position-slider", "reset-button", "save-snapshot"].forEach((id) => { el(id).disabled = true; });
      playButton.disabled = true;
      pauseButton.disabled = true;
      showEmptyCharts("Pilih kelompok pada identitas LKPD untuk membuka simulasi.");
      el("playback-status").textContent = "Pilih kelompok pada tab LKPD terlebih dahulu.";
      return;
    }
    const values = {};
    const errors = {};
    PARAMS.forEach((param) => {
      const raw = state.sim.inputs[param.key];
      const parsed = parsePositive(raw);
      values[param.key] = parsed;
      const range = el(`range-${param.key}`);
      if (parsed == null) {
        const trimmed = stringValue(raw).trim();
        errors[param.key] = trimmed ? "Masukkan angka positif yang terhingga." : "Masukkan angka positif.";
        range.disabled = true;
      } else {
        if (parsed < param.baseMin || parsed > param.baseMax) {
          errors[param.key] = `${param.label} harus berada dalam rentang ${formatNumber(param.baseMin)}–${formatNumber(param.baseMax)} ${param.unit} agar terbaca pada skala grafik tetap.`;
        }
        setFieldError(param.key, "");
      }
      if (parsed == null) setFieldError(param.key, errors[param.key]);
    });
    PARAMS.forEach((param) => {
      const parsed = values[param.key];
      if (parsed == null) return;
      const bounds = parameterBounds(param, values);
      updateRangeForParameter(param, parsed, bounds);
      if (activeSliderKey === param.key) el(`range-${param.key}`).value = String(Math.min(bounds.max, Math.max(bounds.min, parsed)));
    });
    updateRangeHints(values);
    updateGroupParameterAccess();

    if (values.T != null) {
      const f = 1 / values.T;
      if (!Number.isFinite(f) || f <= 0) errors.T = "Nilai T menghasilkan frekuensi di luar rentang hitung.";
      else values.f = f;
    }
    if (values.T != null && values.mediumSpeed != null) {
      const lambda = values.mediumSpeed * values.T;
      if (!Number.isFinite(lambda) || lambda <= 0) errors.mediumSpeed = "Kondisi medium dan periode menghasilkan panjang gelombang di luar rentang hitung.";
      else {
        values.lambda = lambda;
        if (lambda < FIXED_GRAPH.wavelengthMin || lambda > FIXED_GRAPH.wavelengthMax) {
          const message = `Panjang gelombang hasil (${formatNumber(lambda)} m) di luar skala tetap. Atur T atau vₘ agar λ berada dalam rentang ${formatNumber(FIXED_GRAPH.wavelengthMin)}–${formatNumber(FIXED_GRAPH.wavelengthMax)} m.`;
          errors.mediumSpeed = message;
          if (!errors.T) errors.T = message;
        }
      }
    }
    if (values.lambda != null && values.f != null) {
      const v = values.f * values.lambda;
      if (!Number.isFinite(v) || v <= 0) errors.mediumSpeed = "Kondisi medium dan periode menghasilkan cepat rambat di luar rentang hitung.";
      else values.v = v;
    }
    if (values.A != null && (!Number.isFinite(values.A * 2.6) || values.A > FIXED_GRAPH.displacementMax)) errors.A = `Amplitudo A harus terbaca pada skala tetap −${formatNumber(FIXED_GRAPH.displacementMax)} hingga +${formatNumber(FIXED_GRAPH.displacementMax)} m.`;
    if (values.lambda != null && (!Number.isFinite(values.lambda * 3) || values.lambda > FIXED_GRAPH.positionMax / 2)) errors.mediumSpeed = `Pilih kondisi medium dan periode agar λ tidak melebihi ${formatNumber(FIXED_GRAPH.positionMax / 2)} m pada grafik posisi.`;
    if (values.T != null && (!Number.isFinite(values.T * 2) || values.T * 2 > FIXED_GRAPH.timeMax)) errors.T = `Periode T tidak dapat ditampilkan penuh pada skala waktu tetap 0–${formatNumber(FIXED_GRAPH.timeMax)} s.`;
    Object.keys(errors).forEach((key) => setFieldError(key, errors[key]));

    const valid = PARAMS.every((param) => Number.isFinite(values[param.key]) && values[param.key] > 0)
      && Number.isFinite(values.f) && values.f > 0
      && Number.isFinite(values.v) && values.v > 0
      && Number.isFinite(values.A * 2.6)
      && Number.isFinite(values.lambda * 3) && values.lambda * 3 > 0
      && Number.isFinite(values.mediumSpeed) && values.mediumSpeed > 0
      && Number.isFinite(values.T * 2) && values.T * 2 > 0
      && Object.keys(errors).length === 0;

    state.sim.inputs = { A: stringValue(state.sim.inputs.A), T: stringValue(state.sim.inputs.T), mediumSpeed: stringValue(state.sim.inputs.mediumSpeed) };
    ["time-slider", "position-slider", "reset-button"].forEach((id) => { el(id).disabled = !valid; });
    el("save-snapshot").disabled = !valid || isSavingExperiment;
    playButton.disabled = !valid || isPlaying;
    pauseButton.disabled = !valid || !isPlaying;
    if (!valid) {
      lastValid = null;
      showEmptyCharts("Masukkan nilai A, T, dan vₘ yang valid untuk melihat grafik.");
      el("playback-status").textContent = "Grafik akan muncul setelah nilai valid dimasukkan.";
      return;
    }

    lastValid = values;
    const maxTime = values.T * 2;
    const maxPosition = FIXED_GRAPH.positionMax;
    state.sim.selectedTime = Math.min(Math.max(0, state.sim.selectedTime), maxTime);
    state.sim.selectedPosition = Math.min(Math.max(0, state.sim.selectedPosition), maxPosition);
    const timeSlider = el("time-slider");
    timeSlider.min = "0";
    timeSlider.max = String(maxTime);
    timeSlider.step = "any";
    timeSlider.value = String(state.sim.selectedTime);
    const positionSlider = el("position-slider");
    positionSlider.min = "0";
    positionSlider.max = String(maxPosition);
    positionSlider.step = "any";
    positionSlider.value = String(state.sim.selectedPosition);
    animationTime = state.sim.selectedTime;
    drawCharts(values, animationTime, state.sim.selectedPosition);
    if (!isPlaying) el("playback-status").textContent = "Grafik diperbarui langsung dari nilai yang valid.";
  }

  function stopPlayback(saveTime) {
    if (!isPlaying) return;
    isPlaying = false;
    window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    if (saveTime && lastValid) {
      state.sim.selectedTime = animationTime;
      el("time-slider").value = String(animationTime);
      queueSave();
    }
    playButton.disabled = !lastValid;
    pauseButton.disabled = true;
    el("playback-status").textContent = "Animasi dijeda. Grafik tetap terlihat.";
    if (lastValid) drawCharts(lastValid, animationTime, state.sim.selectedPosition);
  }

  function animate(timestamp) {
    if (!isPlaying || !lastValid) return;
    const cycle = lastValid.T * 2;
    animationTime = (animationStartTime + (timestamp - animationStartMs) / 1000) % cycle;
    el("time-slider").value = String(animationTime);
    drawCharts(lastValid, animationTime, state.sim.selectedPosition);
    animationFrame = window.requestAnimationFrame(animate);
  }

  function startPlayback() {
    if (!lastValid || isPlaying) return;
    isPlaying = true;
    animationStartMs = performance.now();
    animationStartTime = state.sim.selectedTime;
    animationTime = state.sim.selectedTime;
    playButton.disabled = true;
    pauseButton.disabled = false;
    el("playback-status").textContent = "Gelombang bergerak mengikuti model yang ditampilkan.";
    animationFrame = window.requestAnimationFrame(animate);
  }

  function resetPlayback() {
    if (isPlaying) stopPlayback(false);
    state.sim.selectedTime = 0;
    animationTime = 0;
    if (lastValid) {
      el("time-slider").value = "0";
      drawCharts(lastValid, 0, state.sim.selectedPosition);
    }
    el("playback-status").textContent = "Waktu simulasi diatur ulang ke 0 s.";
    queueSave();
  }

  function updateParameterInput(key, value) {
    const config = GROUP_CONFIGS[state.identity.kelompok];
    if (!config || config.variableKey !== key) return;
    state.sim.inputs[key] = stringValue(value);
    el(`input-${key}`).value = state.sim.inputs[key];
    activeSliderKey = key;
    updateSimulation();
    activeSliderKey = null;
    queueSave();
  }

  function renderTrialRows() {
    obsRows.innerHTML = state.trials.map((trial, index) => {
      const snapshot = trial.snapshot;
      const fieldCells = Object.fromEntries(OBSERVATION_FIELDS.map(([key, label]) => [key, `<td><input type="text" inputmode="decimal" data-field="${key}" data-index="${index}" aria-label="Percobaan ${index + 1}, ${label} (hasil pengamatan murid)" value="${escapeHtml(trial.readings[key])}"></td>`]));
      const photos = trial.photos.map((photo) => {
        const label = photo.kind === "position" ? "Grafik simpangan terhadap posisi (y terhadap x)" : "Grafik simpangan terhadap waktu (y terhadap t)";
        const detail = photo.kind === "position" ? `Waktu ${formatNumber(photo.selectedTime)} s` : `Posisi ${formatNumber(photo.selectedPosition)} m`;
        const mediumDetail = Number.isFinite(photo.mediumSpeed) ? ` · vₘ = ${formatNumber(photo.mediumSpeed)} m/s` : "";
        return `<div class="photo-item"><a href="${escapeHtml(photo.dataUrl)}" target="_blank" rel="noopener"><img src="${escapeHtml(photo.dataUrl)}" alt="${escapeHtml(label)} untuk percobaan ${index + 1}">Buka foto grafik · ${label}</a><small>${escapeHtml(detail)}${escapeHtml(mediumDetail)} · diambil ${escapeHtml(photo.capturedAt)}</small></div>`;
      }).join("");
      const snapshotCell = snapshot ? `
        <td class="snapshot-cell">
          <details><summary>Pengaturan simulasi tersimpan</summary>
            <div class="snapshot-content">
              <p>A = ${escapeHtml(formatNumber(snapshot.A))} m</p><p>T = ${escapeHtml(formatNumber(snapshot.T))} s</p>
              ${Number.isFinite(snapshot.mediumSpeed ?? snapshot.v) ? `<p>vₘ = ${escapeHtml(formatNumber(snapshot.mediumSpeed ?? snapshot.v))} m/s (kondisi medium)</p>` : ""}
              <div class="snapshot-actions"><button class="mini-button" type="button" data-action="restore" data-index="${index}">Lihat grafik kondisi ini</button></div>
            </div>
          </details>
          <span class="snapshot-empty">Nilai A, T, dan vₘ dari percobaan ini terisi otomatis pada tabel.</span>
          <button class="mini-button danger row-delete-button" type="button" data-action="delete" data-index="${index}" aria-label="Hapus seluruh data dan grafik percobaan ${index + 1}">Hapus data &amp; grafik</button>
          <button class="check-button" type="button" data-action="check" data-index="${index}">Periksa</button>
          ${trial.feedback ? `<div class="feedback${trial.feedback.includes("perlu diperiksa") || trial.feedback.includes("Lengkapi") ? " is-error" : ""}" role="status">${trial.feedback}</div>` : ""}
        </td>` : `
        <td class="snapshot-cell"><span class="snapshot-empty">Belum ada kondisi simulasi tersimpan.</span><button class="mini-button danger row-delete-button" type="button" data-action="delete" data-index="${index}" aria-label="Hapus seluruh data dan grafik percobaan ${index + 1}">Hapus data &amp; grafik</button><button class="check-button" type="button" data-action="check" data-index="${index}">Periksa</button>${trial.feedback ? `<div class="feedback is-error" role="status">${trial.feedback}</div>` : ""}</td>`;
      const group = GROUP_CONFIGS[state.identity.kelompok];
      const groupParameter = group ? PARAMS.find((param) => param.key === group.variableKey) : null;
      const conditionValue = snapshot && group
        ? (group.variableKey === "mediumSpeed" ? snapshot.mediumSpeed ?? snapshot.v : snapshot[group.variableKey])
        : trial.condition;
      const taskCell = group
        ? `<div class="trial-task-label">${escapeHtml(group.tableTask)}</div>${automaticValueCell(conditionValue, groupParameter.unit)}`
        : `<div class="trial-task-label is-unassigned">Pilih kelompok pada identitas LKPD</div><input type="text" data-field="condition" data-index="${index}" aria-label="Percobaan ${index + 1}, nilai variabel yang diubah" placeholder="Pilih kelompok dahulu" value="${escapeHtml(trial.condition)}" disabled>`;
      const amplitudeCell = automaticValueCell(snapshot?.A ?? trial.readings.A, "m");
      const periodCell = automaticValueCell(snapshot?.T ?? trial.readings.T, "s");
      const mediumCell = automaticValueCell(snapshot?.mediumSpeed ?? snapshot?.v, "m/s");
      return `<tr data-row="${index}"><td>${index + 1}</td><td class="trial-condition-cell">${taskCell}</td><td class="auto-filled-cell">${amplitudeCell}</td>${fieldCells.lambda}<td class="auto-filled-cell">${periodCell}</td>${fieldCells.f}${fieldCells.v}<td class="auto-filled-cell">${mediumCell}</td><td class="observation-note"><textarea data-field="note" data-index="${index}" aria-label="Percobaan ${index + 1}, petunjuk grafik atau catatan" placeholder="Foto grafik akan menambahkan petunjuk otomatis; kamu juga dapat menulis catatan sendiri."></textarea><span class="observation-note-hint">Foto dari tab Eksperimen akan muncul di sini dan menambahkan petunjuk otomatis.</span><div class="photo-gallery">${photos}</div></td>${snapshotCell}</tr>`;
    }).join("");
    state.trials.forEach((trial, index) => {
      const note = obsRows.querySelector(`textarea[data-field="note"][data-index="${index}"]`);
      if (note) note.value = trial.readings.note;
    });
    updateGroupDependentFields();
  }

  function refCell(value, unit) {
    const text = stringValue(value).trim();
    return text ? `${escapeHtml(text)} ${unit}` : `<span class="empty-ref">—</span>`;
  }

  function automaticValueCell(value, unit) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return `<span class="empty-ref">—</span>`;
    return `<span class="auto-value">${escapeHtml(formatNumber(number))} ${unit}</span>`;
  }

  function renderCalculationRows() {
    calcRows.innerHTML = state.trials.map((trial, index) => {
      const readings = trial.readings;
      return `<tr>
        <td>${index + 1}</td>
        <td>${refCell(trial.snapshot?.T ?? readings.T, "s")}</td>
        <td class="step-cell"><input type="text" data-calc-field="fStep" data-index="${index}" aria-label="Percobaan ${index + 1}, langkah hitung frekuensi" placeholder="Tulis substitusi dan satuan" value="${escapeHtml(trial.calculations.fStep)}"></td>
        <td>${refCell(readings.f, "Hz")}</td>
        <td>${refCell(readings.lambda, "m")}</td>
        <td class="step-cell"><input type="text" data-calc-field="vStep" data-index="${index}" aria-label="Percobaan ${index + 1}, langkah hitung cepat rambat" placeholder="Tulis substitusi dan satuan" value="${escapeHtml(trial.calculations.vStep)}"></td>
        <td>${refCell(readings.v, "m/s")}</td>
      </tr>`;
    }).join("");
    updateGroupDependentFields();
  }

  function tolerance(value, relative = 0.03) {
    return Math.abs(value) * relative + Number.EPSILON * Math.abs(value) * 16;
  }

  function isClose(actual, expected, relative = 0.03) {
    return Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance(expected, relative);
  }

  function checkTrial(index) {
    const trial = state.trials[index];
    if (!trial.snapshot) {
      trial.feedback = "Simpan percobaan dari tab Eksperimen terlebih dahulu; A, T, dan vₘ akan terisi otomatis. Setelah itu lengkapi λ, f, dan v sebelum memeriksa.";
      return;
    }
    const observed = {};
    const missing = [];
    OBSERVATION_FIELDS.forEach(([key, label]) => {
      const parsed = parsePositive(trial.readings[key]);
      if (parsed == null) missing.push(label);
      else observed[key] = parsed;
    });
    if (missing.length) {
      trial.feedback = `Lengkapi isian hasil pengamatan yang belum berupa angka positif: ${escapeHtml(missing.join(", "))}. Jawaban tidak diubah.`;
      return;
    }
    const reference = trial.snapshot;
    const fFromT = 1 / reference.T;
    const vFromReadings = observed.f * observed.lambda;
    if (![fFromT, vFromReadings].every((value) => Number.isFinite(value) && value > 0)) {
      trial.feedback = "Perhitungan dari isianmu berada di luar rentang angka yang dapat diperiksa. Tinjau kembali nilai dan satuannya.";
      return;
    }
    const checks = [
      ["λ", observed.lambda, reference.lambda, 0.04],
      ["f", observed.f, reference.f, 0.05],
      ["v", observed.v, reference.v, 0.05]
    ];
    const aligned = [];
    const review = [];
    checks.forEach(([name, actual, expected, allowed]) => {
      (isClose(actual, expected, allowed) ? aligned : review).push(name);
    });
    const formulas = [];
    const formulaReview = [];
    (isClose(observed.f, fFromT, 0.04) ? formulas : formulaReview).push("perhitungan frekuensi");
    (isClose(observed.v, vFromReadings, 0.05) ? formulas : formulaReview).push("perhitungan cepat rambat");
    const pieces = [];
    pieces.push("<p>A, T, dan vₘ sudah terisi otomatis dari pengaturan percobaan.</p>");
    if (aligned.length) pieces.push(`<p>Sesuai dengan kondisi tersimpan: ${escapeHtml(aligned.join(", "))}.</p>`);
    if (review.length) pieces.push(`<p>Perlu diperiksa kembali dari grafik/tabel: ${escapeHtml(review.join(", "))}.</p>`);
    if (formulas.length) pieces.push(`<p>Langkah hitung konsisten: ${escapeHtml(formulas.join(" dan "))}.</p>`);
    if (formulaReview.length) pieces.push(`<p>Perlu diperiksa kembali: ${escapeHtml(formulaReview.join(" dan "))} berdasarkan nilai pengamatanmu.</p>`);
    pieces.push("<p>Isianmu tetap seperti semula; periksa skala dan satuan bila ada selisih.</p>");
    trial.feedback = pieces.join("");
  }

  function restoreTrial(index) {
    if (!GROUP_CONFIGS[state.identity.kelompok]) return;
    const snapshot = state.trials[index]?.snapshot;
    if (!snapshot) return;
    if (isPlaying) stopPlayback(true);
    state.sim.inputs = {
      A: String(snapshot.A),
      T: String(snapshot.T),
      mediumSpeed: String(Number.isFinite(snapshot.mediumSpeed) ? snapshot.mediumSpeed : snapshot.v)
    };
    state.sim.selectedTime = snapshot.selectedTime || 0;
    state.sim.selectedPosition = snapshot.selectedPosition || 0;
    PARAMS.forEach(({ key }) => { el(`input-${key}`).value = state.sim.inputs[key]; });
    updateSimulation();
    announce(`Grafik kondisi percobaan ${index + 1} ditampilkan kembali. Isian pengamatan tidak berubah.`);
    el("simulasi").scrollIntoView({ behavior: "smooth", block: "start" });
    queueSave();
  }

  function deleteTrial(index) {
    if (!window.confirm(`Hapus percobaan ${index + 1}? Semua isian pengamatan, langkah hitung, catatan, kondisi simulasi, dan foto grafik pada baris ini akan dihapus. Baris setelahnya bergeser ke atas.`)) return;
    state.trials.splice(index, 1);
    while (state.trials.length < MIN_TRIALS) state.trials.push(blankTrial());
    renderTrialRows();
    renderCalculationRows();
    queueSave();
    announce(`Baris percobaan ${index + 1} dihapus.`);
  }

  function hydrateForms() {
    Object.entries(state.identity).forEach(([key, value]) => {
      const input = document.querySelector(`[data-identity="${key}"]`);
      if (input) input.value = value;
    });
    Object.entries(state.answers).forEach(([key, value]) => {
      const input = document.querySelector(`[data-answer="${key}"]`);
      if (input) input.value = value;
    });
    const group = GROUP_CONFIGS[state.identity.kelompok];
    if (group) {
      const previousVariableValue = state.sim.inputs[group.variableKey];
      state.sim.inputs = {
        ...group.defaults,
        [group.variableKey]: parsePositive(previousVariableValue) == null ? group.defaults[group.variableKey] : previousVariableValue
      };
    }
    PARAMS.forEach(({ key }) => { el(`input-${key}`).value = state.sim.inputs[key]; });
    renderTrialRows();
    renderCalculationRows();
    updateGroupStatus();
    updateGroupDependentFields();
    activateGroupQuestionTab(state.identity.kelompok);
    updateGroupParameterAccess();
  }

  function showStartScreen() {
    hasStarted = false;
    el("tab-start").hidden = false;
    el("main-tabs").hidden = true;
    el("tab-eksperimen").hidden = true;
    el("tab-lkpd").hidden = true;
    el("penyimpanan").hidden = true;
    el("site-footer").hidden = true;
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function startExperiment() {
    if (!GROUP_CONFIGS[state.identity.kelompok]) return;
    hasStarted = true;
    el("tab-start").hidden = true;
    el("main-tabs").hidden = false;
    el("penyimpanan").hidden = false;
    el("site-footer").hidden = false;
    activateTab("eksperimen");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function activateTab(name, focusTab = false) {
    if (!hasStarted) return;
    const tabs = Array.from(document.querySelectorAll("[data-tab]"));
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
      const panel = el(`tab-${tab.dataset.tab}`);
      if (panel) panel.hidden = !active;
      if (active && focusTab) tab.focus();
    });
  }

  const tabList = document.querySelector('[role="tablist"]');
  tabList.addEventListener("click", (event) => {
    if (!hasStarted) return;
    const tab = event.target.closest("[data-tab]");
    if (tab) activateTab(tab.dataset.tab);
  });

  const groupAnalysisTabList = document.querySelector(".group-analysis-tabs");
  groupAnalysisTabList.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-group-tab]");
    if (tab) activateGroupQuestionTab(tab.dataset.groupTab);
  });
  groupAnalysisTabList.addEventListener("keydown", (event) => {
    const tabs = Array.from(groupAnalysisTabList.querySelectorAll("[data-group-tab]"));
    const current = tabs.indexOf(document.activeElement);
    if (current < 0) return;
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    activateGroupQuestionTab(tabs[next].dataset.groupTab, true);
  });
  tabList.addEventListener("keydown", (event) => {
    if (!hasStarted) return;
    const tabs = Array.from(tabList.querySelectorAll("[data-tab]"));
    const current = tabs.indexOf(event.target.closest("[data-tab]"));
    if (current < 0) return;
    let next = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % tabs.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next !== null) {
      event.preventDefault();
      activateTab(tabs[next].dataset.tab, true);
    }
  });
  document.querySelectorAll("[data-open-tab]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      if (!hasStarted) return;
      const targetId = link.hash ? decodeURIComponent(link.hash.slice(1)) : "";
      activateTab(link.dataset.openTab);
      window.requestAnimationFrame(() => {
        const target = targetId ? document.getElementById(targetId) : null;
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
        else window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  });

  el("start-experiment").addEventListener("click", startExperiment);

  document.querySelectorAll(".parameter-input").forEach((input) => {
    input.addEventListener("input", (event) => {
      const key = event.currentTarget.id.replace("input-", "");
      const config = GROUP_CONFIGS[state.identity.kelompok];
      if (!config || config.variableKey !== key) return;
      if (isPlaying) stopPlayback(true);
      state.sim.inputs[key] = event.currentTarget.value;
      updateSimulation();
      queueSave();
    });
  });

  PARAMS.forEach(({ key }) => {
    el(`range-${key}`).addEventListener("input", (event) => {
      const config = GROUP_CONFIGS[state.identity.kelompok];
      if (!config || config.variableKey !== key) return;
      updateParameterInput(key, event.currentTarget.value);
    });
  });

  el("time-slider").addEventListener("input", (event) => {
    if (!lastValid) return;
    if (isPlaying) stopPlayback(false);
    state.sim.selectedTime = Number(event.currentTarget.value);
    animationTime = state.sim.selectedTime;
    drawCharts(lastValid, animationTime, state.sim.selectedPosition);
    queueSave();
  });

  el("position-slider").addEventListener("input", (event) => {
    if (!lastValid) return;
    state.sim.selectedPosition = Number(event.currentTarget.value);
    drawCharts(lastValid, animationTime, state.sim.selectedPosition);
    queueSave();
  });

  playButton.addEventListener("click", startPlayback);
  pauseButton.addEventListener("click", () => stopPlayback(true));
  el("reset-button").addEventListener("click", resetPlayback);
  el("save-snapshot").addEventListener("click", snapshotNextTrial);

  obsRows.addEventListener("input", (event) => {
    if (!GROUP_CONFIGS[state.identity.kelompok]) return;
    const target = event.target;
    const index = Number(target.dataset.index);
    if (!Number.isInteger(index) || !state.trials[index]) return;
    if (target.dataset.field === "condition") state.trials[index].condition = target.value;
    else if (target.dataset.field) {
      state.trials[index].readings[target.dataset.field] = target.value;
      if (target.dataset.field === "note") state.trials[index].manualNote = removeGeneratedNote(target.value, state.trials[index].autoNote);
    }
    state.trials[index].feedback = "";
    target.closest("tr")?.querySelector(".feedback")?.remove();
    renderCalculationRows();
    queueSave();
  });

  calcRows.addEventListener("input", (event) => {
    if (!GROUP_CONFIGS[state.identity.kelompok]) return;
    const target = event.target;
    const index = Number(target.dataset.index);
    if (!Number.isInteger(index) || !state.trials[index] || !target.dataset.calcField) return;
    state.trials[index].calculations[target.dataset.calcField] = target.value;
    queueSave();
  });

  obsRows.addEventListener("click", (event) => {
    if (isSavingExperiment) return;
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    if (!GROUP_CONFIGS[state.identity.kelompok] && button.dataset.action !== "delete") return;
    const index = Number(button.dataset.index);
    if (!Number.isInteger(index) || !state.trials[index]) return;
    if (button.dataset.action === "check") {
      checkTrial(index);
      renderTrialRows();
      persistNow(true);
      announce(`Pemeriksaan percobaan ${index + 1} selesai. Baca umpan balik di baris tersebut.`);
    } else if (button.dataset.action === "restore") {
      restoreTrial(index);
    } else if (button.dataset.action === "delete") {
      deleteTrial(index);
    }
  });

  el("add-trial").addEventListener("click", () => {
    if (isSavingExperiment) return;
    state.trials.push(blankTrial());
    renderTrialRows();
    renderCalculationRows();
    queueSave();
    announce(`Baris percobaan ${state.trials.length} ditambahkan.`);
    document.querySelector(`tr[data-row="${state.trials.length - 1}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  document.querySelectorAll("[data-identity]").forEach((input) => {
    input.addEventListener(input.tagName === "SELECT" ? "change" : "input", (event) => {
      const key = event.currentTarget.dataset.identity;
      const previousValue = state.identity[key];
      const nextValue = event.currentTarget.value;
      if (key === "kelompok" && nextValue !== previousValue && previousValue && groupHasWork()) {
        const proceed = window.confirm("Mengganti kelompok akan menghapus catatan dan jawaban kelompok saat ini agar data tidak tercampur. Lanjutkan?");
        if (!proceed) {
          event.currentTarget.value = previousValue;
          return;
        }
        clearGroupWork();
      }
      state.identity[key] = nextValue;
      if (key === "kelompok") applyGroupSelection(nextValue);
      else queueSave();
    });
  });

  document.querySelectorAll("[data-answer]").forEach((input) => {
    input.addEventListener("input", (event) => {
      state.answers[event.currentTarget.dataset.answer] = event.currentTarget.value;
      queueSave();
    });
  });

  function worksheetPptxPayload() {
    const group = String(state.identity.kelompok || "");
    const groupConfig = GROUP_CONFIGS[group];
    const questionCard = document.querySelector(`[data-group-question="${group}"]`);
    const answerKey = group === "1" ? "analysisA" : group === "2" ? "analysisB" : "analysisC";
    const textFrom = (selector) => document.querySelector(selector)?.textContent.trim() || "";
    return {
      identity: { ...state.identity },
      group,
      groupConfig: groupConfig ? { ...groupConfig } : null,
      concept: textFrom("#lkpd .concept-note p"),
      trials: state.trials.map((trial) => ({
        snapshot: trial.snapshot ? { ...trial.snapshot } : null,
        condition: trial.condition,
        readings: { ...trial.readings },
        calculations: { ...trial.calculations },
        photos: (trial.photos || []).map((photo) => ({
          kind: photo.kind,
          dataUrl: photo.dataUrl,
          capturedAt: photo.capturedAt,
          selectedTime: photo.selectedTime,
          selectedPosition: photo.selectedPosition
        })),
        manualNote: trial.manualNote || removeGeneratedNote(trial.readings.note, trial.autoNote)
      })),
      questions: questionCard ? Array.from(questionCard.querySelectorAll(".analysis-prompts li"), (item) => item.textContent.trim()) : [],
      analysisTitle: questionCard?.querySelector(".group-question-heading strong")?.textContent.trim() || "Analisis kelompok",
      analysisGuidance: questionCard?.querySelector(".analysis-guidance")?.textContent.trim() || "",
      answerKey,
      answers: { ...state.answers },
      presentationText: textFrom("#lkpd .presentation-card p")
    };
  }

  async function exportLkpdAsPptx() {
    const button = el("export-pptx-button");
    if (!GROUP_CONFIGS[state.identity.kelompok]) {
      saveStatus.textContent = "Pilih kelompok pada identitas sebelum mengunduh LKPD.";
      announce(saveStatus.textContent);
      return;
    }
    if (!window.LkpdPptxExport || typeof window.LkpdPptxExport.download !== "function") {
      saveStatus.textContent = "Fitur PowerPoint belum siap. Muat ulang halaman lalu coba lagi.";
      announce(saveStatus.textContent);
      return;
    }
    persistNow(true);
    button.disabled = true;
    button.textContent = "Menyiapkan PPTX…";
    saveStatus.textContent = "Menyiapkan PowerPoint dari bagian LKPD…";
    announce(saveStatus.textContent);
    try {
      const result = await window.LkpdPptxExport.download(worksheetPptxPayload());
      saveStatus.textContent = `File ${result.fileName} berhasil diunduh.`;
      announce("LKPD PowerPoint berhasil diunduh.");
    } catch (error) {
      saveStatus.textContent = error instanceof Error ? error.message : "File PowerPoint LKPD tidak dapat dibuat.";
      announce(saveStatus.textContent);
    } finally {
      button.disabled = false;
      button.textContent = "Unduh LKPD sebagai PPTX";
    }
  }

  el("save-button").addEventListener("click", () => persistNow(true));
  el("export-pptx-button").addEventListener("click", exportLkpdAsPptx);
  el("clear-button").addEventListener("click", () => {
    if (!window.confirm("Hapus seluruh identitas, pengaturan, catatan, jawaban, dan kesimpulan dari perangkat ini? Tindakan ini tidak dapat dibatalkan.")) return;
    if (isPlaying) stopPlayback(false);
    state = freshState();
    lastValid = null;
    animationTime = 0;
    storageFailed = false;
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) { storageFailed = true; }
    hydrateForms();
    showStartScreen();
    updateSimulation();
    el("view-captured").hidden = true;
    el("capture-status").textContent = "Atur variabel kelompok, lalu simpan percobaan untuk melampirkan kedua grafik.";
    saveStatus.textContent = storageFailed ? "Penyimpanan browser tidak tersedia." : "Semua jawaban di perangkat ini telah dihapus.";
    announce("Semua jawaban di perangkat ini telah dihapus.");
  });

  hydrateForms();
  showStartScreen();
  animationTime = state.sim.selectedTime;
  updateSimulation();
  if (storageFailed) saveStatus.textContent = "Penyimpanan browser tidak tersedia. Unduh LKPD sebagai PPTX agar jawabanmu tetap tersimpan.";
})();
