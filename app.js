(function () {
  const STORE = "zellco-questions-v1";
  const $ = (id) => document.getElementById(id);
  const form = $("form");
  const letters = "ABCDEFGH";
  const all = [];

  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };

  /* ---------- Build the form ---------- */
  window.SECTIONS.forEach((section, s) => {
    const sheet = el("section", { className: "sheet", id: "s" + s }, el("h2", { textContent: section.title }));
    section.questions.forEach((item, i) => {
      const id = `${letters[s]}${i + 1}`;
      const box = el("div", { className: "question", id });
      box.append(el("p", { className: "qtext", id: id + "-q" },
        el("span", { className: "ref", textContent: "Ref " + item.ref }), item.q));

      (item.groups || []).forEach((group, g) => {
        const chips = el("div", { className: "chips" });
        group.options.forEach((option) => {
          const input = el("input", { type: "checkbox", name: `${id}-g${g}`, value: option });
          input.addEventListener("change", () => {
            if (!input.checked) return;
            const alone = group.alone || (group.options.includes("Not sure") ? "Not sure" : null);
            chips.querySelectorAll("input").forEach((other) => {
              if (other !== input && (group.single || option === alone || other.value === alone)) other.checked = false;
            });
            update();
          });
          chips.append(el("label", { className: "chip" }, input, el("span", { textContent: option })));
        });
        box.append(el("fieldset", { className: "group" }, el("legend", { textContent: group.label }), chips));
      });

      const text = el("textarea", { name: id + "-text", rows: 3 });
      text.setAttribute("aria-describedby", id + "-q");
      box.append(el("label", {}, item.box || (item.groups ? "Anything to add" : "Your answer"), text));
      if (item.hint) box.append(el("p", { className: "hint", textContent: item.hint }));
      sheet.append(box);
      all.push({ id, item, section: s });
    });
    $("sections").append(sheet);

    $("route").append(el("li", {}, el("a", { href: "#s" + s },
      el("span", {}, el("b", { textContent: section.title }), el("small", { id: "n" + s })))));
  });

  /* ---------- Answers and progress ---------- */
  const picked = (name) => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => i.value);

  function answerOf({ id, item }) {
    const choices = (item.groups || [])
      .map((group, g) => ({ label: group.label, values: picked(`${id}-g${g}`) }))
      .filter((c) => c.values.length);
    return { choices, text: form.elements[id + "-text"].value.trim() };
  }
  const isBlank = (q) => { const a = answerOf(q); return !a.choices.length && !a.text; };

  function update() {
    const done = all.filter((q) => !isBlank(q));
    $("count").textContent = `${done.length} of ${all.length} answered`;
    $("bar").style.width = (done.length / all.length) * 100 + "%";
    window.SECTIONS.forEach((section, s) => {
      const n = done.filter((q) => q.section === s).length;
      $("n" + s).textContent = `${n} of ${section.questions.length}`;
      $("route").children[s].firstChild.className = n === section.questions.length ? "full" : n ? "part" : "";
    });
    save();
  }

  /* ---------- Saved draft (this device only) ---------- */
  function save() {
    const data = {};
    form.querySelectorAll("input, textarea").forEach((f) => {
      if (f.type === "checkbox") { if (f.checked) (data[f.name] = data[f.name] || []).push(f.value); }
      else if (f.value) data[f.name] = f.value;
    });
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { /* storage blocked */ }
  }
  function restore() {
    let data = {};
    try { data = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { /* ignore */ }
    form.querySelectorAll("input, textarea").forEach((f) => {
      if (f.type === "checkbox") f.checked = (data[f.name] || []).includes(f.value);
      else f.value = data[f.name] || "";
    });
  }

  /* ---------- PDF ---------- */
  // The PDF font has no emoji; drop them so they don't print as gaps.
  const clean = (t) => t.replace(/(?![©®™])\p{Extended_Pictographic}|[\u200d\ufe0f]/gu, "").replace(/\t/g, "  ");

  function buildPdf() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    for (const style of ["normal", "bold"]) {
      doc.addFileToVFS(style + ".ttf", window.PDF_FONTS[style]);
      doc.addFont(style + ".ttf", "Body", style);
    }
    const W = 210, H = 297, M = 18, width = W - M * 2;
    let y = M;

    const ensure = (h) => { if (y + h > H - 18) { doc.addPage(); y = M; } };
    function write(text, { size = 10, style = "normal", color = [22, 35, 46], indent = 0, gap = 1.5, keep = 0 } = {}) {
      doc.setFont("Body", style).setFontSize(size);
      const lines = doc.splitTextToSize(clean(text), width - indent);
      const lh = size * 0.3528 * 1.45;
      ensure(Math.min(lines.length, 3) * lh + keep);
      for (const line of lines) {
        ensure(lh);
        doc.setFont("Body", style).setFontSize(size).setTextColor(...color);
        doc.text(line, M + indent, y, { baseline: "top" });
        y += lh;
      }
      y += gap;
    }

    const value = (name) => form.elements[name].value.trim();
    const answered = all.filter((q) => !isBlank(q)).length;

    doc.setFillColor(22, 35, 46).rect(0, 0, W, 38, "F");
    doc.setFillColor(242, 169, 0).rect(0, 38, W, 1.6, "F");
    doc.setFont("Body", "bold").setFontSize(19).setTextColor(255, 255, 255).text("Zellco project questions", M, 18);
    doc.setFont("Body", "normal").setFontSize(10).text("Derso Tech for Zellco (Zenith Logistics)", M, 27);
    y = 48;

    const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    [["Name", value("name")], ["Role", value("role")], ["Phone or email", value("contact")],
     ["Submitted", date], ["Answered", `${answered} of ${all.length}`]]
      .forEach(([k, v]) => write(`${k}: ${v || "Not given"}`, { gap: 0.5 }));

    let current = -1;
    all.forEach((q) => {
      if (q.section !== current) {
        current = q.section;
        y += 4;
        write(`${letters[current]}. ${window.SECTIONS[current].title}`, { size: 13.5, style: "bold", gap: 1, keep: 30 });
        doc.setDrawColor(242, 169, 0).setLineWidth(0.7).line(M, y, W - M, y);
        y += 4;
      }
      write(`${q.item.ref}  ${q.item.q}`, { style: "bold", keep: 12 });
      const a = answerOf(q);
      const blue = [29, 78, 137];
      a.choices.forEach((c) => write(`${c.label.replace(/\?$/, "")}: ${c.values.join(", ")}`, { indent: 4, color: blue, gap: 0.8 }));
      if (a.text) write(a.text, { indent: 4, color: blue });
      if (!a.choices.length && !a.text) write("Not answered", { indent: 4, color: [120, 130, 140] });
      y += 3.5;
    });

    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFont("Body", "normal").setFontSize(8).setTextColor(120, 130, 140);
      doc.text(`Page ${p} of ${pages}`, W - M, H - 9, { align: "right" });
    }
    return doc;
  }

  let lastFile = null; // { doc, name }

  function exportPdf() {
    $("blanks").hidden = true;
    $("pdfError").hidden = true;
    try {
      const d = new Date();
      const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const who = $("name").value.trim().normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").trim().replace(/ +/g, "-");
      const name = `Zellco-answers-${who ? who + "-" : ""}${stamp}.pdf`;
      const doc = buildPdf();
      doc.save(name);
      lastFile = { doc, name };
      $("fileName").textContent = name;
      $("done").hidden = false;
      $("share").hidden = !(navigator.canShare && navigator.canShare({ files: [pdfFile()] }));
      $("done").focus();
    } catch (error) {
      console.error(error);
      $("pdfError").textContent = "The PDF could not be created. Your answers are still saved. Reload the page and try again, ideally in Chrome or Safari.";
      $("pdfError").hidden = false;
    }
  }
  const pdfFile = () => new File([lastFile.doc.output("blob")], lastFile.name, { type: "application/pdf" });

  /* ---------- Events ---------- */
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    $("done").hidden = true;
    if (!$("name").value.trim()) {
      $("nameError").hidden = false;
      $("name").focus();
      return;
    }
    const blank = all.filter(isBlank).length;
    if (blank) {
      $("blanksText").textContent = blank === 1 ? "1 question is still blank." : `${blank} questions are still blank.`;
      $("blanks").hidden = false;
      $("anyway").focus();
      return;
    }
    exportPdf();
  });
  $("anyway").addEventListener("click", exportPdf);
  $("goBlank").addEventListener("click", () => {
    const first = all.find(isBlank);
    if (!first) return;
    $(first.id).scrollIntoView();
    $(first.id).querySelector("input, textarea").focus({ preventScroll: true });
  });
  $("again").addEventListener("click", () => lastFile.doc.save(lastFile.name));
  $("share").addEventListener("click", () => navigator.share({ files: [pdfFile()], title: lastFile.name }).catch(() => {}));
  $("clear").addEventListener("click", () => {
    if (!window.confirm("Clear all your answers on this device?")) return;
    form.reset();
    ["done", "blanks", "nameError", "pdfError"].forEach((id) => ($(id).hidden = true));
    update();
  });
  form.addEventListener("input", () => {
    if ($("name").value.trim()) $("nameError").hidden = true;
    $("done").hidden = true;
    $("blanks").hidden = true;
    update();
  });
  form.addEventListener("change", update);

  restore();
  update();
})();
