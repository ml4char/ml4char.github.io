"use strict";
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const menu = $(".menu"),
  nav = $("#nav");
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", open);
  nav.classList.toggle("open", open);
}
menu.onclick = () => {
  const opening = !nav.classList.contains("open");
  toggleMenu(opening);
  if (opening) nav.querySelector("a").focus({ preventScroll: true });
};
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggleMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (!nav.contains(e.target) && !menu.contains(e.target)) toggleMenu(false);
});

// The three tabs are independent cases, with different units and data sources.
const plot = $("#plot"),
  model = $("#model"),
  flat = $("#skeletal"),
  point = $(".hoverread");
const formula = (value) => value.replace(/[0-9]/g, (n) => "₀₁₂₃₄₅₆₇₈₉"[+n]);
const ion = (d) => d.adduct.slice(0, -1).replace("-", "−") + (d.adduct.endsWith("+") ? "⁺" : "⁻");
const percent = (v) => ((100 * v) / 999).toFixed(1);
// Apply an illustrative 0.18 degree FWHM to the computed reflections for the thumbnail.
const xrdLine = Array.from({ length: 1751 }, (_, i) => {
  const angle = 5 + i * 0.02;
  const value = xrdReflections.reduce(
    (sum, [center, h]) => sum + h * Math.exp(-4 * Math.LN2 * ((angle - center) / 0.18) ** 2),
    0,
  );
  return [angle, value / 100];
});
const cases = [
  {
    name: "¹³C NMR",
    unit: "ppm",
    range: [170, 20],
    ticks: [160, 140, 120, 100, 80, 60, 40, 20],
    peaks: nmrPeaks,
    trace: nmrTrace,
    axis: "δ (ppm)",
    kind: "Measured",
    description: "Experimental carbon-13 NMR spectrum with eight signals.",
  },
  {
    name: "PXRD",
    unit: "2θ (°)",
    range: [5, 40],
    ticks: [5, 10, 15, 20, 25, 30, 35, 40],
    peaks: xrdReflections,
    trace: xrdLine,
    axis: "2θ (°)",
    kind: "Simulated",
    description:
      "Calculated powder diffraction pattern of aspirin form II. The strongest reflection is at 15.49 degrees.",
  },
  {
    name: "MS/MS",
    unit: "m/z",
    range: [50, 320],
    ticks: [50, 100, 150, 200, 250, 300],
    peaks: compounds[2].peaks.map(([x, y]) => [x, (y * 100) / 999]),
    axis: "m/z",
    kind: "Measured",
    description: "Tandem mass spectrum with 22 peaks. The base peak is at m/z 151.0036.",
  },
];
let current = 0,
  marks = [];
function clearPoint() {
  point.hidden = true;
  plot.querySelector(".hot")?.classList.remove("hot");
  const dot = plot.querySelector(".marker");
  if (dot) dot.setAttribute("visibility", "hidden");
}
function drawSpectrum() {
  clearPoint();
  const w = plot.clientWidth,
    h = plot.clientHeight;
  if (!w || !h) return;
  const example = cases[current];
  const [start, end] = example.range;
  const base = h - 25,
    amp = base - 18;
  const x = (v) => 12 + ((v - start) * (w - (example.unit.length > 3 ? 73 : 60))) / (end - start);
  const y = (v) => base - v * amp;
  const lines = ['<path d="M0 ' + base + "H" + w + '" stroke="#9aa9bc" stroke-width=".85"/>'];
  const label = (v, a, b, color, anchor = "middle") =>
    lines.push(
      '<text x="' +
        a +
        '" y="' +
        b +
        '" fill="' +
        color +
        '" text-anchor="' +
        anchor +
        '">' +
        v +
        "</text>",
    );
  example.ticks.forEach((t, i) => {
    if (w < 400 && example.ticks.length > 6 && (current === 0 ? i % 2 : t % 10)) return;
    lines.push('<path d="M' + x(t) + " " + base + 'v4" stroke="#9aa9bc"/>');
    label(t, x(t), h - 5, "#54647c");
  });
  label(example.unit, w, h - 5, "#394765", "end");
  marks = example.peaks.map(([m, v], i) => ({ m, v, i, x: x(m), y: y(v / 100) }));
  if (example.trace) {
    const path = example.trace.map(([m, v]) => x(m).toFixed(2) + "," + y(v).toFixed(2)).join(" ");
    lines.push(
      '<polyline points="' +
        path +
        '" fill="none" stroke="var(--blue)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>',
    );
  } else {
    for (const p of marks)
      lines.push(
        '<line class="peak" x1="' +
          p.x +
          '" x2="' +
          p.x +
          '" y1="' +
          base +
          '" y2="' +
          Math.min(base - 1, p.y) +
          '"/>',
      );
  }
  const labelled = [];
  for (const p of [...marks].sort((a, b) => b.v - a.v)) {
    if (p.v < 30 || labelled.length === 3 || labelled.some((t) => Math.abs(t - p.x) < 58)) continue;
    labelled.push(p.x);
    label(p.m.toFixed(2), Math.max(24, p.x), p.y - 6, "#2047b6");
  }
  lines.push('<circle visibility="hidden" class="marker" r="3.4" fill="#c73b21"/>');
  plot.innerHTML = lines.join("");
  plot.setAttribute(
    "aria-label",
    compounds[current].name + ". " + example.description + " Open data for the full table.",
  );
}
function readPeak(e) {
  if (!marks.length) return;
  const box = plot.getBoundingClientRect(),
    cursor = e.clientX - box.left;
  const distance = (p) => Math.abs(p.x - cursor);
  const near = marks.reduce((a, b) => (distance(a) < distance(b) ? a : b));
  clearPoint();
  if (distance(near) > 19) return;
  plot.querySelectorAll(".peak")[near.i]?.classList.add("hot");
  const dot = plot.querySelector(".marker");
  dot.setAttribute("cx", near.x);
  dot.setAttribute("cy", near.y);
  dot.setAttribute("visibility", "visible");
  const value = near.m.toFixed(4);
  point.textContent =
    [value + " ppm", "2θ " + value + "°", "m/z " + value][current] +
    " · " +
    near.v.toFixed(1) +
    "%";
  point.hidden = false;
  const margin = point.offsetWidth / 2;
  point.style.left = Math.max(margin, Math.min(box.width - margin, near.x)) + "px";
  point.style.top = near.y - 11 + "px";
}
plot.addEventListener("pointermove", readPeak);
plot.addEventListener("pointerdown", readPeak);
plot.addEventListener("pointerleave", clearPoint);
function switchTo(index) {
  current = index;
  const d = compounds[index],
    example = cases[index],
    path = "assets/figures/" + d.name.toLowerCase();
  model.src = path + ".webp";
  model.alt = "Calculated molecular model of " + d.name.toLowerCase();
  flat.src = path + ".svg";
  flat.alt = d.name + " skeletal formula";
  $("#caption").innerHTML =
    "<strong>" + d.name + "</strong><span>" + formula(d.formula) + "</span>";
  $("#data").innerHTML = example.kind + " " + icon("info");
  $("#data").setAttribute("aria-label", example.kind + " " + example.name + " data and source");
  $$("[data-example]").forEach((button, i) => button.setAttribute("aria-pressed", i === index));
  viewer.select(index);
  drawSpectrum();
}
$$("[data-example]").forEach((button, i) => (button.onclick = () => switchTo(i)));
$$("[data-dim]").forEach(
  (b) =>
    (b.onclick = () => {
      $$("[data-dim]").forEach((t) => t.setAttribute("aria-pressed", t === b));
      flat.hidden = b.dataset.dim !== "2D";
      model.hidden = !flat.hidden;
      viewer.select(current);
    }),
);
new ResizeObserver(drawSpectrum).observe(plot);
switchTo(0);

// Keep the publication links usable with scripts disabled.
const list = $$(".papers article"),
  more = $("#more");
let choice = "all",
  expanded = false;
list.forEach((el) => el.insertAdjacentHTML("beforeend", icon("out")));
function filter() {
  let total = 0,
    visible = 0;
  for (const row of list) {
    const match = choice === "all" || row.dataset.topics.split(" ").includes(choice);
    if (match) total++;
    row.hidden = !match || (!expanded && choice === "all" && total > 3);
    if (!row.hidden) visible++;
  }
  more.hidden = choice !== "all" || total <= 3;
  more.innerHTML =
    (expanded ? "Show fewer papers" : "Show all " + total + " papers") + icon("down");
  more.setAttribute("aria-expanded", expanded);
  $("#result").textContent = visible + " of " + list.length + " papers shown";
}
$$("[data-topic]").forEach(
  (button) =>
    (button.onclick = () => {
      $$("[data-topic]").forEach((b) => b.setAttribute("aria-pressed", button === b));
      choice = button.dataset.topic;
      filter();
    }),
);
more.onclick = () => {
  expanded = !expanded;
  filter();
  if (expanded) {
    list[3].querySelector("a").focus({ preventScroll: true });
    list[3].scrollIntoView({ block: "nearest" });
  } else $("#readings").scrollIntoView();
};
filter();

const dialog = $("#modal"),
  content = $("#body");
function openModal(title, html) {
  $("#title").textContent = title;
  content.innerHTML = html;
  dialog.showModal();
  dialog.scrollTop = 0;
}
$("#close").onclick = () => dialog.close();
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
const linkToRecord = (d) =>
  "https://raw.githubusercontent.com/MassBank/MassBank-data/main/" +
  d.source.split("-")[1] +
  "/" +
  d.source +
  ".txt";
const credit = (d) =>
  '<small><a href="' +
  linkToRecord(d) +
  '">' +
  d.source +
  "</a> · " +
  d.authors +
  "<br>" +
  d.rights +
  " · CC BY</small>";
// The prompts ask about the evidence in this record, without assigning fragment structures.
const questions = {
  Caffeine:
    "The precursor at m/z 195.09 is barely visible. Which peaks would you use to check a library match?",
  Aspirin:
    "The peaks at m/z 121.0282 and 121.0394 look like one line on this plot. What would a model lose by rounding both to 121?",
  Quercetin:
    "The strongest peak is at m/z 151.00. Which other peaks would you compare before ruling out an isomer?",
};
const nmCredit =
  '<a href="https://bmrb.io/metabolomics/mol_summary/show_data.php?id=bmse000206">BMRB bmse000206</a> · Qiu Cui et al. · ¹³C NMR, set 01';
const xrdCredit =
  '<a href="https://www.crystallography.net/cod/2104857.html">COD 2104857</a> · E. J. Chan et al. (2010) · <a href="https://www.crystallography.net/cod/2104857.cif">Crystal structure (CIF)</a>';
function peakTable(peaks, axis, term) {
  const rows = peaks
    .map(([m, v]) => "<tr><td>" + m.toFixed(4) + "</td><td>" + v.toFixed(1) + "</td></tr>")
    .join("");
  return (
    "<details><summary>View all " +
    peaks.length +
    " " +
    term +
    '</summary><table><thead><tr><th scope="col">' +
    axis +
    '</th><th scope="col">Relative intensity (%)</th></tr></thead><tbody>' +
    rows +
    "</tbody></table></details>"
  );
}
function msRecord(d) {
  return (
    "<p>" +
    formula(d.formula) +
    " · " +
    ion(d) +
    " · precursor m/z " +
    d.mz +
    "</p>" +
    '<p class="prompt">' +
    questions[d.name] +
    "</p>" +
    "<p>MassBank reports " +
    d.peaks.length +
    " peaks from a " +
    d.instrument +
    " at a collision energy of " +
    d.ce +
    ". The tallest peak sets the scale at 100%. The model shows one calculated conformation of the neutral molecule.</p>" +
    peakTable(
      d.peaks.map(([x, y]) => [x, (y * 100) / 999]),
      "m/z",
      "peaks",
    ) +
    credit(d)
  );
}
$("#data").onclick = () => {
  const d = compounds[current],
    example = cases[current];
  if (current === 2) {
    openModal("Quercetin MS/MS", msRecord(d));
    return;
  }
  const copy =
    current === 0
      ? '<p>¹³C NMR · D₂O · 298 K · pH 7.4</p><p class="prompt">Caffeine has three methyl groups. Why do their carbon atoms give three different signals?</p><p>The trace shows the measured spectrum from 170 to 20 ppm. The table lists shifts from the instrument’s peak list and relative heights from the processed spectrum. The largest peak is set to 100%.</p>'
      : '<p>Simulated powder X-ray diffraction · Form II</p><p class="prompt">Two crystals can contain the same molecule. Which peaks would tell you that the molecules pack differently?</p><p>We used pymatgen to calculate the pattern from the published crystal structure with Cu Kα₁ radiation (1.54056 Å). The plot shows reflections from 5° to 40° in 2θ with at least 0.1% relative intensity. We broadened each line to 0.18° at half height.</p><p>The model above shows a single molecule. The diffraction pattern depends on the whole crystal.</p>';
  openModal(
    d.name + " " + example.name,
    copy +
      peakTable(example.peaks, example.axis, current === 0 ? "signals" : "reflections") +
      "<small>" +
      (current === 0 ? nmCredit : xrdCredit) +
      '</small><details class="alternate"><summary>Compare with ' +
      d.name.toLowerCase() +
      " MS/MS</summary>" +
      msRecord(d) +
      "</details>",
  );
};
$("#credits").onclick = () =>
  openModal(
    "Data credits",
    "<p>The models show calculated conformations of neutral molecules. RDKit supplied the starting geometries and the 2D drawings.</p>" +
      "<p><b>Caffeine · Experimental NMR</b><small>" +
      nmCredit +
      "</small></p>" +
      "<p><b>Aspirin · Simulated powder diffraction</b><small>" +
      xrdCredit +
      "</small></p>" +
      "<p>MassBank provides the measured tandem mass spectra. Peak intensities are relative to the tallest peak in each record.</p>" +
      compounds.map((d) => "<p><b>" + d.name + " · MS/MS</b>" + credit(d) + "</p>").join(""),
  );
const address = "liuhx25@mit.edu";
const messages = {
  contact: [
    "Contact the organizers",
    "Write to Hongxuan Liu with questions about attending or presenting a paper.",
    "ML4Char reading group",
    "Hi Hongxuan,\n\n",
  ],
  join: [
    "Join the reading group",
    "Email Hongxuan to ask for the spring meeting dates. If there’s a paper you’d like to discuss, include a link.",
    "Joining ML4Char",
    "Hi Hongxuan,\n\nI’d like to join ML4Char. Could you send me the meeting dates when they’re available?\n\nThanks,\n",
  ],
  paper: [
    "Suggest a paper",
    "Send Hongxuan a link to the paper and a question you’d like the group to discuss. If you’d like to present it, say so in your email.",
    "Paper suggestion for ML4Char",
    "Hi Hongxuan,\n\nI’d like to suggest this paper for ML4Char.\n\nPaper link: \nDiscussion question: \n\nThanks,\n",
  ],
};
$$("[data-mail]").forEach((link) =>
  link.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const [title, intro, subject, body] = messages[link.dataset.mail];
    const url =
      "mailto:" +
      address +
      "?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(body);
    openModal(
      title,
      "<p>" +
        intro +
        '</p><a href="' +
        url +
        '" class="primary">Open email draft ' +
        icon("mail") +
        '</a><button class="copy">Copy ' +
        address +
        '</button><span class="notice" role="status"></span>',
    );
    $(".copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(address);
        $(".notice").textContent = "Copied";
      } catch {
        const field = document.createElement("input");
        field.readOnly = true;
        field.value = address;
        field.setAttribute("aria-label", "Contact email");
        $(".notice").replaceChildren(field);
        field.select();
      }
    };
  }),
);
