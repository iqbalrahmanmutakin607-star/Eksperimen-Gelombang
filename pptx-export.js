(() => {
  "use strict";

  const COLORS = {
    paper: "F7F9F7",
    white: "FFFFFF",
    ink: "24332D",
    muted: "62736B",
    green: "26745B",
    deep: "173F35",
    blue: "39779A",
    pale: "E9F3ED",
    paleBlue: "EAF3F7",
    line: "D7E1DA",
    amber: "A96918"
  };
  const FONT = "Arial";

  function text(slide, value, options) {
    slide.addText(String(value == null ? "" : value), Object.assign({
      fontFace: FONT,
      fontSize: 16,
      color: COLORS.ink,
      margin: 0,
      breakLine: false,
      fit: "shrink",
      valign: "mid"
    }, options || {}));
  }

  function rect(slide, pptx, x, y, w, h, fill, line) {
    slide.addShape(pptx.ShapeType.rect, {
      x, y, w, h,
      fill: { color: fill },
      line: { color: line || fill, transparency: line ? 0 : 100, width: line ? 0.8 : 0 }
    });
  }

  function roundRect(slide, pptx, x, y, w, h, fill, line) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x, y, w, h,
      rectRadius: 0.12,
      fill: { color: fill },
      line: { color: line || fill, transparency: line ? 0 : 100, width: line ? 0.8 : 0 }
    });
  }

  function addPage(pptx, title, subtitle) {
    const slide = pptx.addSlide();
    slide.background = { color: COLORS.paper };
    text(slide, title, { x: 0.62, y: 0.36, w: 12.05, h: 0.48, fontSize: 25, bold: true, color: COLORS.deep });
    if (subtitle) text(slide, subtitle, { x: 0.64, y: 0.91, w: 12.0, h: 0.36, fontSize: 12.5, color: COLORS.muted });
    rect(slide, pptx, 0.64, 1.39, 0.82, 0.045, COLORS.green);
    const pageNumber = pptx._slides.length;
    text(slide, "LKPD Eksperimen Gelombang", { x: 0.64, y: 7.12, w: 4.5, h: 0.18, fontSize: 8.5, color: COLORS.muted });
    text(slide, String(pageNumber), { x: 12.1, y: 7.1, w: 0.55, h: 0.2, fontSize: 8.5, color: COLORS.muted, align: "right" });
    return slide;
  }

  function field(slide, label, value, x, y, w, opts) {
    const options = opts || {};
    text(slide, label, { x, y, w: options.labelW || 1.15, h: options.h || 0.34, fontSize: options.labelSize || 11, color: COLORS.muted, bold: true, valign: "mid" });
    text(slide, value || "—", { x: x + (options.labelW || 1.15), y, w: w - (options.labelW || 1.15), h: options.h || 0.34, fontSize: options.valueSize || 12.5, color: options.color || COLORS.ink, bold: options.bold || false, valign: "mid" });
  }

  function cleanText(value) {
    return String(value == null ? "" : value).trim();
  }

  function displayNumber(value, unit) {
    if (value == null || value === "") return "—";
    const number = Number(String(value).trim().replace(",", "."));
    if (!Number.isFinite(number)) return cleanText(value);
    return new Intl.NumberFormat("id-ID", { maximumSignificantDigits: 5 }).format(number) + (unit ? " " + unit : "");
  }

  function displayDate(raw) {
    const parts = cleanText(raw).split("-").map(Number);
    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return "—";
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  }

  function addTable(slide, rows, colW, x, y, options) {
    slide.addTable(rows, Object.assign({
      x, y, w: colW.reduce((sum, value) => sum + value, 0),
      colW,
      rowH: 0.58,
      border: { type: "solid", color: COLORS.line, pt: 0.8 },
      fontFace: FONT,
      fontSize: 10.5,
      color: COLORS.ink,
      fill: COLORS.white,
      margin: 0.06,
      valign: "mid",
      autoFit: false
    }, options || {}));
  }

  function headCell(value) {
    return { text: value, options: { bold: true, color: COLORS.white, fill: COLORS.green, align: "center", valign: "mid" } };
  }

  function bodyCell(value, align) {
    return { text: value == null || value === "" ? "—" : String(value), options: { color: COLORS.ink, align: align || "center", valign: "mid" } };
  }

  function taskValue(trial, groupConfig, index) {
    const snapshot = trial.snapshot || {};
    if (!groupConfig) return cleanText(trial.condition) || "—";
    const key = groupConfig.variableKey;
    const value = key === "mediumSpeed" ? (snapshot.mediumSpeed ?? snapshot.v) : snapshot[key];
    const unit = key === "A" ? "m" : key === "T" ? "s" : "m/s";
    if (value != null && value !== "") return groupConfig.variableLabel + " = " + displayNumber(value, unit);
    return cleanText(trial.condition) || groupConfig.variableLabel + " · percobaan " + (index + 1);
  }

  function tableData(payload) {
    const headers = ["No.", "Variabel yang diubah", "A (m)", "λ (m)", "T (s)", "f (Hz)", "v (m/s)", "vₘ (m/s)"];
    const rows = [headers.map(headCell)];
    const trials = payload.trials || [];
    trials.forEach((trial, index) => {
      const snapshot = trial.snapshot || {};
      const readings = trial.readings || {};
      rows.push([
        bodyCell(String(index + 1)),
        bodyCell(taskValue(trial, payload.groupConfig, index), "left"),
        bodyCell(displayNumber(snapshot.A ?? readings.A)),
        bodyCell(displayNumber(readings.lambda)),
        bodyCell(displayNumber(snapshot.T ?? readings.T)),
        bodyCell(displayNumber(readings.f)),
        bodyCell(displayNumber(readings.v)),
        bodyCell(displayNumber(snapshot.mediumSpeed ?? snapshot.v))
      ]);
    });
    return rows;
  }

  function calculationData(payload) {
    const rows = [["No.", "T (s)", "Langkah hitung f", "f (Hz)", "λ (m)", "Langkah hitung v", "v (m/s)"].map(headCell)];
    (payload.trials || []).forEach((trial, index) => {
      const readings = trial.readings || {};
      const calculations = trial.calculations || {};
      rows.push([
        bodyCell(String(index + 1)),
        bodyCell(displayNumber((trial.snapshot || {}).T ?? readings.T)),
        bodyCell(cleanText(calculations.fStep), "left"),
        bodyCell(displayNumber(readings.f)),
        bodyCell(displayNumber(readings.lambda)),
        bodyCell(cleanText(calculations.vStep), "left"),
        bodyCell(displayNumber(readings.v))
      ]);
    });
    return rows;
  }

  function addInstructionSlide(pptx, payload) {
    const slide = addPage(pptx, "Petunjuk kerja", "Urutan kegiatan dan petunjuk yang tercantum pada LKPD");
    const items = payload.instructions || [];
    const rowH = Math.min(0.65, 4.7 / Math.max(items.length, 1));
    items.forEach((item, index) => {
      const y = 1.62 + index * rowH;
      roundRect(slide, pptx, 0.72, y + 0.04, 0.36, 0.36, COLORS.pale);
      text(slide, String(index + 1), { x: 0.72, y: y + 0.035, w: 0.36, h: 0.36, fontSize: 12, bold: true, color: COLORS.green, align: "center" });
      text(slide, item, { x: 1.28, y, w: 11.25, h: rowH - 0.04, fontSize: 12.5, color: COLORS.ink, valign: "mid", breakLine: false });
      if (index < items.length - 1) rect(slide, pptx, 1.28, y + rowH - 0.01, 11.25, 0.008, COLORS.line);
    });
    if (payload.sequence) {
      roundRect(slide, pptx, 0.74, 6.38, 11.86, 0.52, COLORS.paleBlue);
      text(slide, "Urutan kegiatan", { x: 0.96, y: 6.47, w: 1.5, h: 0.28, fontSize: 10.5, bold: true, color: COLORS.blue });
      text(slide, payload.sequence, { x: 2.42, y: 6.43, w: 9.9, h: 0.36, fontSize: 10.5, color: COLORS.ink });
    }
  }

  function addReadingGuideSlide(pptx, payload) {
    const slide = addPage(pptx, "Panduan membaca data", "Gunakan sumbu grafik dan rumus yang tercantum di tabel pengamatan");
    const guides = payload.readingGuide || [];
    const positions = [
      { x: 0.72, y: 1.72 }, { x: 6.78, y: 1.72 },
      { x: 0.72, y: 3.57 }, { x: 6.78, y: 3.57 }
    ];
    guides.forEach((item, index) => {
      const pos = positions[index] || { x: 0.72, y: 1.72 + index * 1.6 };
      roundRect(slide, pptx, pos.x, pos.y, 5.78, 1.48, index % 2 ? COLORS.paleBlue : COLORS.pale, COLORS.line);
      text(slide, item.title, { x: pos.x + 0.22, y: pos.y + 0.18, w: 5.34, h: 0.32, fontSize: 14, bold: true, color: COLORS.deep });
      text(slide, item.text, { x: pos.x + 0.22, y: pos.y + 0.59, w: 5.34, h: 0.72, fontSize: 12.5, color: COLORS.ink, valign: "top" });
    });
    text(slide, "Rumus pada tabel", { x: 0.78, y: 5.2, w: 2.2, h: 0.3, fontSize: 12.5, bold: true, color: COLORS.green });
    text(slide, "λ = vₘ × T     f = 1/T     v = f × λ", { x: 3.0, y: 5.14, w: 7.6, h: 0.42, fontSize: 19.5, bold: true, color: COLORS.blue, align: "center" });
    if (payload.concept) {
      roundRect(slide, pptx, 0.76, 5.72, 11.82, 0.7, COLORS.pale);
      text(slide, "Catatan konsep", { x: 0.96, y: 5.84, w: 1.55, h: 0.28, fontSize: 10.5, bold: true, color: COLORS.green });
      text(slide, payload.concept, { x: 2.48, y: 5.8, w: 9.86, h: 0.52, fontSize: 10.5, color: COLORS.ink });
    }
    text(slide, "A, λ dalam meter (m) · T dalam sekon (s) · f dalam hertz (Hz) · v dalam meter per sekon (m/s)", { x: 0.78, y: 6.57, w: 11.8, h: 0.26, fontSize: 9.5, color: COLORS.muted, align: "center" });
  }

  function addIdentitySlide(pptx, payload) {
    const slide = addPage(pptx, "LKPD Eksperimen Gelombang", "Membaca grafik dan tabel dari simulasi digital");
    const identity = payload.identity || {};
    roundRect(slide, pptx, 8.82, 1.66, 3.7, 0.72, COLORS.deep);
    text(slide, "KELOMPOK " + (payload.group || "—"), { x: 9.0, y: 1.81, w: 3.35, h: 0.38, fontSize: 18, bold: true, color: COLORS.white, align: "center" });
    const left = 0.78;
    field(slide, "Nama", identity.nama, left, 1.75, 6.6, { labelW: 1.3, h: 0.5, labelSize: 12, valueSize: 15 });
    field(slide, "Kelas / Fase", identity.kelas, left, 2.46, 6.6, { labelW: 1.3, h: 0.5, labelSize: 12, valueSize: 15 });
    field(slide, "Tanggal", displayDate(identity.tanggal), left, 3.17, 6.6, { labelW: 1.3, h: 0.5, labelSize: 12, valueSize: 15 });
    roundRect(slide, pptx, 0.74, 4.02, 11.78, 1.02, COLORS.pale);
    text(slide, "Tugas kelompok", { x: 0.98, y: 4.19, w: 2.25, h: 0.28, fontSize: 12, bold: true, color: COLORS.green });
    text(slide, (payload.groupConfig || {}).tableTask || "Pilih kelompok pada identitas", { x: 3.08, y: 4.15, w: 9.12, h: 0.45, fontSize: 15, bold: true, color: COLORS.deep });
    const infoY = 5.35;
    text(slide, "Tujuan kegiatan", { x: 0.78, y: infoY, w: 5.3, h: 0.3, fontSize: 14, bold: true, color: COLORS.deep });
    text(slide, payload.goal || "—", { x: 0.78, y: infoY + 0.39, w: 5.55, h: 0.92, fontSize: 11.5, color: COLORS.ink, valign: "top" });
    text(slide, "Alat dan bahan", { x: 6.68, y: infoY, w: 5.3, h: 0.3, fontSize: 14, bold: true, color: COLORS.deep });
    text(slide, payload.materials || "—", { x: 6.68, y: infoY + 0.39, w: 5.7, h: 0.92, fontSize: 11.5, color: COLORS.ink, valign: "top" });
  }

  function addObservationSlide(pptx, payload) {
    const groupConfig = payload.groupConfig || {};
    const subtitle = "Kelompok " + (payload.group || "—") + " · " + (groupConfig.fixedSummary || "Kondisi mengikuti identitas kelompok");
    const slide = addPage(pptx, "Catatan hasil pengamatan", subtitle);
    const widths = [0.48, 3.3, 1.27, 1.27, 1.18, 1.18, 1.25, 1.25];
    addTable(slide, tableData(payload), widths, 0.66, 1.82, { fontSize: 10, rowH: 0.62 });
    text(slide, "Nilai A, T, dan vₘ berasal dari kondisi tersimpan. Lengkapi λ, f, v, serta petunjuk atau catatan pengamatan pada baris yang sesuai.", { x: 0.8, y: 6.02, w: 11.7, h: 0.53, fontSize: 12, color: COLORS.ink, valign: "mid" });
  }

  function addCalculationSlide(pptx, payload) {
    const slide = addPage(pptx, "Perhitungan dan pemeriksaan", "Tunjukkan substitusi, hasil, dan satuan pada setiap percobaan");
    const widths = [0.5, 0.82, 3.15, 1.05, 1.02, 3.8, 1.08];
    addTable(slide, calculationData(payload), widths, 0.72, 1.82, { fontSize: 10.2, rowH: 0.65 });
    text(slide, "Rumus: f = 1/T     v = f × λ", { x: 2.7, y: 6.02, w: 7.8, h: 0.42, fontSize: 19, bold: true, color: COLORS.blue, align: "center" });
  }

  function imageDimensions(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });
      image.onerror = () => reject(new Error("Foto grafik tidak dapat dibaca."));
      image.src = dataUrl;
    });
  }

  async function addImageContain(slide, dataUrl, box) {
    const dimensions = await imageDimensions(dataUrl);
    const scale = Math.min(box.w / dimensions.width, box.h / dimensions.height);
    const w = dimensions.width * scale;
    const h = dimensions.height * scale;
    slide.addImage({ data: dataUrl, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h });
  }

  async function addTrialSlide(pptx, payload, trial, index) {
    const groupConfig = payload.groupConfig || {};
    const slide = addPage(pptx, "Catatan percobaan " + (index + 1), "Kelompok " + payload.group + " · " + (groupConfig.fixedSummary || "").replace(/·/g, "·"));
    const snapshot = trial.snapshot || {};
    const readings = trial.readings || {};
    const photos = trial.photos || [];
    const medium = snapshot.mediumSpeed ?? snapshot.v;
    const key = groupConfig.variableKey;
    const variable = key === "mediumSpeed" ? medium : snapshot[key];
    const unit = key === "A" ? "m" : key === "T" ? "s" : "m/s";
    const metrics = [
      ["Variabel diubah", variable == null ? cleanText(trial.condition) : (groupConfig.variableLabel || "Variabel") + " = " + displayNumber(variable, unit)],
      ["A", displayNumber(snapshot.A ?? readings.A, "m")],
      ["λ", displayNumber(readings.lambda, "m")],
      ["T", displayNumber(snapshot.T ?? readings.T, "s")],
      ["f", displayNumber(readings.f, "Hz")],
      ["v", displayNumber(readings.v, "m/s")],
      ["vₘ", displayNumber(medium, "m/s")]
    ];
    metrics.forEach((row, metricIndex) => field(slide, row[0], row[1], 0.72, 1.66 + metricIndex * 0.42, 3.55, { labelW: 1.23, h: 0.34, labelSize: 10.5, valueSize: 11.5, bold: metricIndex === 0 }));
    const fStep = cleanText((trial.calculations || {}).fStep);
    const vStep = cleanText((trial.calculations || {}).vStep);
    text(slide, "Langkah hitung f", { x: 0.72, y: 4.72, w: 3.5, h: 0.24, fontSize: 10, bold: true, color: COLORS.green });
    text(slide, fStep || "—", { x: 0.72, y: 4.98, w: 3.5, h: 0.47, fontSize: 10.5, color: COLORS.ink, valign: "top" });
    text(slide, "Langkah hitung v", { x: 0.72, y: 5.48, w: 3.5, h: 0.24, fontSize: 10, bold: true, color: COLORS.green });
    text(slide, vStep || "—", { x: 0.72, y: 5.74, w: 3.5, h: 0.47, fontSize: 10.5, color: COLORS.ink, valign: "top" });
    const note = cleanText(trial.manualNote || trial.readings?.note);
    if (note) {
      text(slide, "Catatan pengamatan", { x: 0.72, y: 6.26, w: 3.5, h: 0.2, fontSize: 9.5, bold: true, color: COLORS.green });
      text(slide, note, { x: 0.72, y: 6.48, w: 3.5, h: 0.45, fontSize: 9.5, color: COLORS.ink, valign: "top" });
    }
    const positionPhoto = photos.find((photo) => photo.kind === "position");
    const timePhoto = photos.find((photo) => photo.kind === "time");
    const graphBoxes = [
      { x: 4.47, y: 1.87, w: 3.88, h: 3.12 },
      { x: 8.62, y: 1.87, w: 3.98, h: 3.12 }
    ];
    const graphItems = [
      { photo: positionPhoto, title: "Grafik simpangan terhadap posisi" },
      { photo: timePhoto, title: "Grafik simpangan terhadap waktu" }
    ];
    for (let photoIndex = 0; photoIndex < graphItems.length; photoIndex += 1) {
      const graph = graphItems[photoIndex];
      const box = graphBoxes[photoIndex];
      text(slide, graph.title, { x: box.x, y: 1.54, w: box.w, h: 0.25, fontSize: 10.5, bold: true, color: COLORS.deep, align: "center" });
      roundRect(slide, pptx, box.x, box.y, box.w, box.h, COLORS.white, COLORS.line);
      if (graph.photo && graph.photo.dataUrl) {
        try {
          await addImageContain(slide, graph.photo.dataUrl, { x: box.x + 0.08, y: box.y + 0.08, w: box.w - 0.16, h: box.h - 0.16 });
        } catch (_) {
          text(slide, "Foto grafik tidak dapat dibaca", { x: box.x + 0.16, y: box.y + 1.2, w: box.w - 0.32, h: 0.5, fontSize: 12, color: COLORS.muted, align: "center" });
        }
      } else {
        text(slide, "Belum ada foto grafik untuk percobaan ini", { x: box.x + 0.2, y: box.y + 1.18, w: box.w - 0.4, h: 0.65, fontSize: 11.5, color: COLORS.muted, align: "center" });
      }
    }
    text(slide, "Foto grafik tersimpan bersama kondisi percobaan pada LKPD.", { x: 4.48, y: 5.14, w: 8.12, h: 0.32, fontSize: 10.5, color: COLORS.muted, align: "center" });
  }

  function addQuestionsSlide(pptx, payload) {
    const slide = addPage(pptx, "Analisis hasil Kelompok " + payload.group, payload.analysisGuidance || "Jawab dengan uraian berdasarkan pola yang diamati");
    const questions = payload.questions || [];
    const rowH = Math.min(1.02, 4.9 / Math.max(questions.length, 1));
    questions.forEach((question, index) => {
      const y = 1.65 + index * rowH;
      roundRect(slide, pptx, 0.76, y + 0.04, 0.4, 0.4, COLORS.pale);
      text(slide, String(index + 1), { x: 0.76, y: y + 0.04, w: 0.4, h: 0.4, fontSize: 12, bold: true, color: COLORS.green, align: "center" });
      text(slide, question, { x: 1.38, y: y - 0.01, w: 11.12, h: rowH - 0.12, fontSize: 13.5, color: COLORS.ink, valign: "mid" });
      if (index < questions.length - 1) rect(slide, pptx, 1.38, y + rowH - 0.03, 11.12, 0.008, COLORS.line);
    });
  }

  function answerChunks(answer, maxChars) {
    const textValue = cleanText(answer);
    if (!textValue) return ["Belum ada jawaban yang disimpan pada bagian ini."];
    const paragraphs = textValue.split(/\n+/).map((item) => item.trim()).filter(Boolean);
    const pages = [];
    let page = "";
    paragraphs.forEach((paragraph) => {
      let remaining = paragraph;
      while (remaining.length > maxChars) {
        let cut = remaining.lastIndexOf(" ", maxChars);
        if (cut < maxChars * 0.55) cut = maxChars;
        const part = remaining.slice(0, cut).trim();
        page = page ? page + "\n\n" + part : part;
        pages.push(page);
        page = "";
        remaining = remaining.slice(cut).trim();
      }
      if (page && page.length + paragraph.length + 2 > maxChars) {
        pages.push(page);
        page = paragraph;
      } else {
        page = page ? page + "\n\n" + remaining : remaining;
      }
    });
    if (page) pages.push(page);
    return pages.length ? pages : ["Belum ada jawaban yang disimpan pada bagian ini."];
  }

  function addAnswerSlides(pptx, payload) {
    const answer = cleanText((payload.answers || {})[payload.answerKey]);
    const pages = answerChunks(answer, 1450);
    pages.forEach((chunk, index) => {
      const title = pages.length > 1 ? "Jawaban analisis Kelompok " + payload.group + " · lanjutan " + (index + 1) : "Jawaban analisis Kelompok " + payload.group;
      const slide = addPage(pptx, title, "Jawaban yang tersimpan pada isian LKPD");
      roundRect(slide, pptx, 0.74, 1.65, 11.86, 4.95, COLORS.white, COLORS.line);
      text(slide, chunk, { x: 1.0, y: 1.93, w: 11.34, h: 4.42, fontSize: 15, color: COLORS.ink, valign: "top", breakLine: true, paraSpaceAfterPt: 8 });
    });
  }

  function addConclusionSlide(pptx, payload) {
    const slide = addPage(pptx, "Kesimpulan kelompok", "Rangkum pola yang ditemukan dari percobaan dan grafik");
    const conclusion = cleanText((payload.answers || {}).conclusion) || "Belum ada kesimpulan yang disimpan pada isian LKPD.";
    roundRect(slide, pptx, 0.74, 1.68, 11.86, 3.2, COLORS.white, COLORS.line);
    text(slide, conclusion, { x: 1.02, y: 1.96, w: 11.3, h: 2.64, fontSize: 17, color: COLORS.ink, valign: "top" });
    roundRect(slide, pptx, 0.74, 5.2, 11.86, 1.05, COLORS.paleBlue);
    text(slide, payload.presentationText || "Pilih satu percobaan untuk dijelaskan. Tunjukkan sumber data, langkah menghitung f dan v, satuan, serta alasan kelompok.", { x: 1.02, y: 5.42, w: 11.3, h: 0.6, fontSize: 12.5, color: COLORS.deep, valign: "mid" });
  }

  function safeFilePart(value) {
    return cleanText(value).replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/\s+/g, "_").slice(0, 48);
  }

  async function download(payload) {
    if (typeof window.PptxGenJS !== "function") throw new Error("Pembuat file PowerPoint belum siap. Muat ulang halaman lalu coba lagi.");
    const pptx = new window.PptxGenJS();
    pptx.layout = "LAYOUT_WIDE";
    pptx.author = "LKPD digital Eksperimen Gelombang";
    pptx.subject = "Hasil isian LKPD Eksperimen Gelombang";
    pptx.title = "LKPD Eksperimen Gelombang";
    pptx.lang = "id-ID";
    pptx.theme = { headFontFace: FONT, bodyFontFace: FONT, lang: "id-ID" };
    addIdentitySlide(pptx, payload);
    addInstructionSlide(pptx, payload);
    addReadingGuideSlide(pptx, payload);
    addObservationSlide(pptx, payload);
    addCalculationSlide(pptx, payload);
    const trials = payload.trials || [];
    for (let index = 0; index < trials.length; index += 1) {
      const trial = trials[index];
      const hasSavedWork = Boolean(trial.snapshot || (trial.photos || []).length || trial.manualNote || Object.values(trial.readings || {}).some(Boolean) || Object.values(trial.calculations || {}).some(Boolean));
      if (hasSavedWork) await addTrialSlide(pptx, payload, trial, index);
    }
    addQuestionsSlide(pptx, payload);
    addAnswerSlides(pptx, payload);
    addConclusionSlide(pptx, payload);
    const person = safeFilePart(payload.identity && payload.identity.nama);
    const group = safeFilePart(payload.group || "kelompok");
    const fileName = "LKPD_Gelombang_Kelompok_" + group + (person ? "_" + person : "") + ".pptx";
    await pptx.writeFile({ fileName, compression: false });
    return { fileName, slideCount: pptx._slides.length };
  }

  window.LkpdPptxExport = { download };
})();
