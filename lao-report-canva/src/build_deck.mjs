import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { Presentation, PresentationFile } from "@oai/artifact-tool";

const W = 1920;
const H = 1080;
const OUT = "output/output.pptx";
const PREVIEW_DIR = "scratch/previews";
const LAYOUT_DIR = "scratch/layouts";
const QA_PATH = "scratch/layout-check.json";

const FONT = "Noto Sans Lao";
const PALETTE = {
  ink: "#111214",
  soot: "#1D1E21",
  white: "#FFFFFF",
  paper: "#F7F4EB",
  mist: "#F3F7F8",
  lime: "#B7F35A",
  blue: "#1598FF",
  coral: "#FF6558",
  amber: "#FFC247",
  teal: "#35D0BA",
  violet: "#A78BFA",
  gray: "#6E747C",
  line: "#D8DEE4",
};

const presentation = Presentation.create({
  slideSize: { width: W, height: H },
});

await mkdir(PREVIEW_DIR, { recursive: true });
await mkdir(LAYOUT_DIR, { recursive: true });
await mkdir("output", { recursive: true });

function slide(bg = PALETTE.paper) {
  const s = presentation.slides.add();
  s.background.fill = bg;
  return s;
}

function rect(s, name, x, y, w, h, fill, options = {}) {
  const shape = s.shapes.add({
    geometry: options.geometry || "rect",
    position: {
      left: x,
      top: y,
      width: w,
      height: h,
      rotation: options.rotation || 0,
    },
    fill: fill ? { type: "solid", color: fill } : undefined,
    line: options.line
      ? { style: "solid", fill: options.line, width: options.lineWidth ?? 1 }
      : { style: "solid", fill: fill || PALETTE.paper, width: 0 },
  });
  shape.name = name;
  return shape;
}

function ellipse(s, name, x, y, w, h, fill, options = {}) {
  return rect(s, name, x, y, w, h, fill, { ...options, geometry: "ellipse" });
}

function txt(s, name, value, x, y, w, h, options = {}) {
  const shape = s.shapes.add({
    geometry: "rect",
    position: { left: x, top: y, width: w, height: h },
  });
  shape.name = name;
  shape.text = value;
  shape.text.typeface = options.typeface || FONT;
  shape.text.fontSize = options.size || 28;
  shape.text.color = options.color || PALETTE.ink;
  shape.text.bold = Boolean(options.bold);
  shape.text.italic = Boolean(options.italic);
  shape.text.alignment = options.align || "left";
  shape.text.verticalAlignment = options.vAlign || "top";
  shape.text.wrap = options.wrap ?? true;
  shape.text.insets = options.insets || { left: 0, right: 0, top: 0, bottom: 0 };
  if (options.lineSpacing) shape.text.lineSpacing = options.lineSpacing;
  return shape;
}

function pill(s, name, label, x, y, w, h, fill, color = PALETTE.ink) {
  rect(s, `${name}-bg`, x, y, w, h, fill, { geometry: "roundRect" });
  txt(s, name, label, x + 24, y + 10, w - 48, h - 16, {
    size: 24,
    color,
    bold: true,
    align: "center",
    vAlign: "middle",
  });
}

function footer(s, source = "ທີ່ມາ: ບົດລາຍງານ.docx") {
  txt(s, "footer-source", source, 92, 1010, 1180, 32, {
    size: 18,
    color: PALETTE.gray,
  });
}

function slideNo(s, n) {
  txt(s, `slide-no-${n}`, String(n).padStart(2, "0"), 1785, 998, 70, 40, {
    size: 24,
    color: PALETTE.gray,
    bold: true,
    align: "right",
  });
}

function titleBlock(s, kicker, title, subtitle, color = PALETTE.ink) {
  txt(s, "kicker", kicker, 92, 72, 660, 38, {
    size: 24,
    color: PALETTE.gray,
    bold: true,
  });
  txt(s, "slide-title", title, 92, 118, 1260, 152, {
    size: 58,
    color,
    bold: true,
  });
  if (subtitle) {
    txt(s, "slide-subtitle", subtitle, 92, 278, 1120, 78, {
      size: 29,
      color: color === PALETTE.white ? "#DCE5E4" : "#4C535A",
    });
  }
}

function bulletList(s, name, items, x, y, w, gap, options = {}) {
  const dotColor = options.dotColor || PALETTE.blue;
  const textColor = options.color || PALETTE.ink;
  items.forEach((item, i) => {
    const top = y + i * gap;
    ellipse(s, `${name}-dot-${i + 1}`, x, top + 10, 18, 18, dotColor);
    txt(s, `${name}-item-${i + 1}`, item, x + 36, top, w - 36, gap - 6, {
      size: options.size || 28,
      color: textColor,
      bold: options.bold || false,
    });
  });
}

function labelValue(s, name, label, value, x, y, w, color) {
  txt(s, `${name}-label`, label, x, y, w, 34, {
    size: 22,
    color: PALETTE.gray,
    bold: true,
  });
  txt(s, `${name}-value`, value, x, y + 38, w, 70, {
    size: 34,
    color,
    bold: true,
  });
}

function twoColTable(s, x, y, w, rowH, rows, leftHeader, rightHeader) {
  const colW = w / 2;
  rect(s, "comparison-table-top", x, y, w, 66, PALETTE.ink);
  txt(s, "comparison-left-header", leftHeader, x + 28, y + 18, colW - 56, 34, {
    size: 24,
    color: PALETTE.white,
    bold: true,
    align: "center",
  });
  txt(s, "comparison-right-header", rightHeader, x + colW + 28, y + 18, colW - 56, 34, {
    size: 24,
    color: PALETTE.lime,
    bold: true,
    align: "center",
  });
  rows.forEach((row, i) => {
    const top = y + 66 + i * rowH;
    const bg = i % 2 ? "#EEF4F3" : PALETTE.white;
    rect(s, `comparison-row-${i + 1}`, x, top, w, rowH, bg, { line: "#E0E6E8", lineWidth: 1 });
    rect(s, `comparison-row-label-${i + 1}`, x, top, 190, rowH, row.accent);
    txt(s, `comparison-row-label-text-${i + 1}`, row.label, x + 20, top + 18, 150, rowH - 28, {
      size: 23,
      color: PALETTE.ink,
      bold: true,
      align: "center",
      vAlign: "middle",
    });
    txt(s, `comparison-left-${i + 1}`, row.left, x + 220, top + 16, colW - 246, rowH - 24, {
      size: 24,
      color: "#34383D",
    });
    txt(s, `comparison-right-${i + 1}`, row.right, x + colW + 26, top + 16, colW - 54, rowH - 24, {
      size: 24,
      color: PALETTE.ink,
      bold: true,
    });
  });
}

function simpleMatrix(s, x, y, columns, rows, widths, rowH) {
  const totalW = widths.reduce((a, b) => a + b, 0);
  rect(s, "matrix-header-bg", x, y, totalW, 64, PALETTE.ink);
  let cx = x;
  columns.forEach((col, idx) => {
    txt(s, `matrix-header-${idx + 1}`, col, cx + 18, y + 16, widths[idx] - 36, 34, {
      size: 22,
      color: idx === 0 ? PALETTE.white : PALETTE.lime,
      bold: true,
      align: idx === 0 ? "left" : "center",
    });
    cx += widths[idx];
  });
  rows.forEach((row, i) => {
    const top = y + 64 + i * rowH;
    rect(s, `matrix-row-${i + 1}`, x, top, totalW, rowH, i % 2 ? "#EEF4F3" : PALETTE.white, {
      line: "#E0E6E8",
      lineWidth: 1,
    });
    let rx = x;
    row.forEach((cell, j) => {
      txt(s, `matrix-r${i + 1}-c${j + 1}`, cell, rx + 16, top + 14, widths[j] - 32, rowH - 22, {
        size: j === 0 ? 22 : 20,
        color: j === 0 ? PALETTE.ink : "#33383F",
        bold: j === 0,
        align: j === 0 ? "left" : "center",
        vAlign: "middle",
      });
      rx += widths[j];
    });
  });
}

function band(s, name, x, y, w, h, color, label, body, labelColor = PALETTE.ink) {
  rect(s, `${name}-stripe`, x, y, 16, h, color);
  txt(s, `${name}-label`, label, x + 42, y + 6, w - 44, 38, {
    size: 26,
    color: labelColor,
    bold: true,
  });
  txt(s, `${name}-body`, body, x + 42, y + 50, w - 44, h - 56, {
    size: 24,
    color: labelColor === PALETTE.white ? "#E8F0EF" : "#40464D",
  });
}

// 1. Cover
{
  const s = slide(PALETTE.ink);
  rect(s, "cover-lime-plane", 1290, 0, 520, 1080, PALETTE.lime, { rotation: -8 });
  rect(s, "cover-coral-plane", 1660, 0, 230, 1080, PALETTE.coral, { rotation: -8 });
  rect(s, "cover-blue-bar", 1040, 820, 840, 42, PALETTE.blue, { rotation: -8 });
  txt(s, "cover-kicker", "ບົດລາຍງານ", 92, 86, 540, 42, {
    size: 30,
    color: PALETTE.lime,
    bold: true,
  });
  txt(s, "cover-title-main", "Grok AI", 92, 178, 820, 132, {
    size: 104,
    color: PALETTE.white,
    bold: true,
  });
  txt(
    s,
    "cover-title-lao",
    "ການນໍາໃຊ້ໃນການຄົ້ນຫາຂ່າວ\nແລະ ຕິດຕາມກະແສແບບ Real-Time",
    92,
    325,
    1020,
    210,
    { size: 54, color: PALETTE.white, bold: true },
  );
  txt(s, "cover-real-time", "REAL\nTIME", 1228, 300, 560, 360, {
    size: 100,
    color: PALETTE.ink,
    bold: true,
    align: "center",
    vAlign: "middle",
  });
  txt(
    s,
    "cover-authors",
    "ຄະນະວິທະຍາສາດທໍາມະຊາດ · ພາກວິຊາວິທະຍາສາດຄອມພິວເຕີ້\nຜູ້ຈັດທໍາ: ທ້າວ ສຸກສະຫວັນ ວົງແສງຈັນ · ສນ ສຸດສະໜຸດ ບຸດຄໍາມ່ວນ",
    92,
    890,
    1180,
    92,
    { size: 25, color: "#D8E2E0" },
  );
  slideNo(s, 1);
}

// 2. Report overview
{
  const s = slide(PALETTE.paper);
  titleBlock(
    s,
    "ພາບລວມ",
    "ເລື່ອງນີ້ກ່ຽວກັບຫຍັງ?",
    "ບົດລາຍງານອະທິບາຍບົດບາດຂອງ Grok AI ໃນການດຶງຂ່າວ, ຕິດຕາມ Trend ແລະຊ່ວຍວຽກ Developer.",
  );
  const beats = [
    ["01", "ຂ່າວໄຫຼໄວ", "ຜູ້ໃຊ້ຕ້ອງຮູ້ກະແສໂລກແບບທັນທີ"],
    ["02", "Grok + X", "ຈຸດເດັ່ນຢູ່ທີ່ການດຶງຂໍ້ມູນຈາກ X ແບບ Real-Time"],
    ["03", "ໂອກາດ ແລະ ຄວາມສ່ຽງ", "ຊ່ວຍຄົ້ນຄ້ວາ/Debug ແຕ່ຕ້ອງ Verify ແລະລະວັງ Privacy"],
    ["04", "Developer ຕ້ອງ Adapt", "AI ບໍ່ໄດ້ລຶບອາຊີບ ແຕ່ປ່ຽນວິທີເຮັດວຽກ"],
  ];
  beats.forEach(([n, head, body], i) => {
    const y = 430 + i * 118;
    ellipse(s, `overview-dot-${i + 1}`, 130, y + 8, 72, 72, [PALETTE.lime, PALETTE.blue, PALETTE.coral, PALETTE.amber][i]);
    txt(s, `overview-num-${i + 1}`, n, 142, y + 24, 48, 28, {
      size: 23,
      color: PALETTE.ink,
      bold: true,
      align: "center",
    });
    txt(s, `overview-head-${i + 1}`, head, 235, y, 500, 38, {
      size: 32,
      color: PALETTE.ink,
      bold: true,
    });
    txt(s, `overview-body-${i + 1}`, body, 235, y + 44, 1220, 56, {
      size: 26,
      color: "#43494F",
    });
    if (i < beats.length - 1) rect(s, `overview-line-${i + 1}`, 164, y + 82, 8, 68, "#CAD4D6");
  });
  footer(s);
  slideNo(s, 2);
}

// 3. What is Grok
{
  const s = slide(PALETTE.mist);
  titleBlock(s, "ພື້ນຖານ", "Grok AI ແມ່ນຫຍັງ?", "AI ຈາກ xAI ທີ່ເນັ້ນການຮັບຮູ້ຂ່າວ ແລະກະແສຈາກ X ແບບໄວ.");
  rect(s, "grok-big-x-bg", 94, 430, 610, 430, PALETTE.ink);
  txt(s, "grok-big-x", "X", 166, 418, 470, 300, {
    size: 260,
    color: PALETTE.white,
    bold: true,
    align: "center",
    vAlign: "middle",
  });
  txt(s, "grok-big-x-label", "Real-Time social signal", 167, 720, 470, 58, {
    size: 30,
    color: PALETTE.lime,
    bold: true,
    align: "center",
  });
  labelValue(s, "fact-dev", "ຜູ້ພັດທະນາ", "xAI", 790, 420, 260, PALETTE.ink);
  labelValue(s, "fact-launch", "ເປີດໃຊ້ Beta", "ພະຈິກ 2023", 1130, 420, 360, PALETTE.blue);
  labelValue(s, "fact-platform", "ຈຸດພິເສດ", "ເຊື່ອມກັບ X", 790, 565, 360, PALETTE.coral);
  labelValue(s, "fact-version", "ໃນບົດລາຍງານ", "Grok-3 / Think Mode", 1130, 565, 520, PALETTE.ink);
  rect(s, "current-note-bg", 788, 742, 880, 104, PALETTE.white, { line: "#D7E1E3", lineWidth: 1 });
  txt(
    s,
    "current-note",
    "ຫມາຍເຫດ 2026: ປັດຈຸບັນ xAI ມີຮຸ່ນ Grok 4.x ໃໝ່ກວ່າແລ້ວ; slide ນີ້ສະຫຼຸບແກນຫຼັກຕາມເອກະສານທີ່ໃຫ້ມາ.",
    814,
    767,
    820,
    54,
    { size: 23, color: "#41484F" },
  );
  footer(s, "ທີ່ມາ: ບົດລາຍງານ.docx; xAI official site/news");
  slideNo(s, 3);
}

// 4. Access channels
{
  const s = slide(PALETTE.white);
  titleBlock(s, "ການນໍາໃຊ້", "ເຂົ້າໃຊ້ Grok ໄດ້ຈາກຫຼາຍຊ່ອງທາງ", "ເອກະສານລະບຸທັງການໃຊ້ຜ່ານ X, ເວັບ, API ແລະ Mobile app.");
  const channels = [
    ["X", "sidebar ໃນ app X\nສໍາລັບ Premium/Premium+"],
    ["Grok.com", "ເວັບ standalone\nສໍາລັບຜູ້ໃຊ້ທົ່ວໄປ"],
    ["xAI API", "Developer ຝັງ Grok\nໃນ App ຫຼື Service"],
    ["Mobile", "iOS / Android app\nດາວໂຫຼດໃຊ້ໂດຍກົງ"],
  ];
  channels.forEach(([head, body], i) => {
    const x = 100 + i * 445;
    rect(s, `channel-top-${i + 1}`, x, 430, 360, 26, [PALETTE.lime, PALETTE.blue, PALETTE.coral, PALETTE.amber][i]);
    txt(s, `channel-title-${i + 1}`, head, x, 490, 360, 56, {
      size: 40,
      color: PALETTE.ink,
      bold: true,
      align: "center",
    });
    txt(s, `channel-body-${i + 1}`, body, x + 20, 570, 320, 110, {
      size: 25,
      color: "#42484F",
      align: "center",
    });
  });
  txt(s, "usecase-lead", "ໃຊ້ເພື່ອ:", 100, 775, 180, 40, {
    size: 28,
    color: PALETTE.gray,
    bold: true,
  });
  const chips = [
    ["ຂ່າວດ່ວນ", PALETTE.lime],
    ["Q&A", PALETTE.blue],
    ["Code / Debug", PALETTE.coral],
    ["Image Gen", PALETTE.amber],
    ["PDF / Document", PALETTE.teal],
    ["DeepSearch", PALETTE.violet],
  ];
  chips.forEach(([label, color], i) => {
    const x = 285 + (i % 3) * 440;
    const y = 760 + Math.floor(i / 3) * 84;
    pill(s, `use-chip-${i + 1}`, label, x, y, 365, 60, color);
  });
  footer(s);
  slideNo(s, 4);
}

// 5. Core capabilities
{
  const s = slide(PALETTE.ink);
  titleBlock(
    s,
    "ຄວາມສາມາດ",
    "ຈຸດເດັ່ນຂອງ Grok ຢູ່ທີ່ຂໍ້ມູນສົດ",
    "ບົດລາຍງານເນັ້ນ 4 ກຸ່ມຄວາມສາມາດທີ່ທໍາໃຫ້ Grok ແຕກຕ່າງ.",
    PALETTE.white,
  );
  ellipse(s, "cap-center", 710, 410, 500, 300, PALETTE.lime);
  txt(s, "cap-center-text", "Real-Time\nX Data", 790, 472, 340, 160, {
    size: 55,
    color: PALETTE.ink,
    bold: true,
    align: "center",
    vAlign: "middle",
  });
  const nodes = [
    ["DeepSearch", "ຄົ້ນຄ້ວາລຶກ\nຈາກຫຼາຍແຫຼ່ງ", 165, 430, PALETTE.blue],
    ["Think Mode", "ເໝາະກັບ STEM\nແລະ Logic", 1250, 410, PALETTE.coral],
    ["Multimodal", "Text, ຮູບພາບ,\nເອກະສານ", 300, 720, PALETTE.amber],
    ["Code Helper", "ຂຽນ Code\nແລະ Debug", 1185, 720, PALETTE.teal],
  ];
  nodes.forEach(([head, body, x, y, color], i) => {
    rect(s, `cap-line-${i + 1}`, x + 250, y + 64, 250, 8, color);
    ellipse(s, `cap-node-${i + 1}`, x, y, 330, 160, color);
    txt(s, `cap-head-${i + 1}`, head, x + 34, y + 24, 260, 38, {
      size: 31,
      color: PALETTE.ink,
      bold: true,
      align: "center",
    });
    txt(s, `cap-body-${i + 1}`, body, x + 35, y + 72, 260, 60, {
      size: 23,
      color: PALETTE.ink,
      align: "center",
    });
  });
  footer(s);
  slideNo(s, 5);
}

// 6. Strengths
{
  const s = slide(PALETTE.paper);
  titleBlock(s, "ຂໍ້ດີ", "ເຫດຜົນທີ່ Grok ນ່າໃຊ້", "ຈຸດແຂງສໍາຄັນຄືການຮັບຮູ້ກະແສໄວ ແລະການຊ່ວຍວຽກຄົ້ນຄ້ວາ/Developer.");
  rect(s, "strength-stage", 1030, 360, 710, 450, PALETTE.ink);
  txt(s, "strength-big", "ໄວ\nສົດ\nທັນກະແສ", 1110, 420, 550, 250, {
    size: 82,
    color: PALETTE.lime,
    bold: true,
    align: "center",
    vAlign: "middle",
  });
  txt(s, "strength-small", "ສໍາລັບຂ່າວ, Trend ແລະ Social Listening", 1090, 700, 590, 50, {
    size: 27,
    color: "#E9F2F0",
    align: "center",
  });
  bulletList(
    s,
    "strengths",
    [
      "ຮູ້ຂ່າວ ແລະ Trending Topics ຈາກ X ໃນເວລາຈິງ",
      "DeepSearch ຊ່ວຍລວບລວມຂໍ້ມູນແບບລຶກ",
      "Think Mode ຊ່ວຍຄໍາຖາມທີ່ຕ້ອງ Reasoning",
      "ຊ່ວຍຂຽນ Code, Unit Test, Refactor ແລະ Debug",
      "ມີ Free tier ແລະຮວມໃນ X ສໍາລັບຄົນທີ່ໃຊ້ X ຢູ່ແລ້ວ",
    ],
    112,
    418,
    820,
    82,
    { dotColor: PALETTE.lime, size: 27 },
  );
  footer(s);
  slideNo(s, 6);
}

// 7. Limits and risks
{
  const s = slide(PALETTE.white);
  rect(s, "warning-left", 0, 0, 430, H, PALETTE.coral);
  txt(s, "warning-word", "VERIFY", 60, 142, 310, 86, {
    size: 56,
    color: PALETTE.ink,
    bold: true,
    align: "center",
  });
  txt(s, "warning-sub", "ກ່ອນ Share\nກ່ອນນໍາໃຊ້\nກ່ອນຕັດສິນໃຈ", 78, 292, 280, 180, {
    size: 36,
    color: PALETTE.ink,
    bold: true,
    align: "center",
  });
  txt(s, "warning-kicker", "ຂໍ້ຈໍາກັດ", 555, 72, 420, 38, {
    size: 24,
    color: PALETTE.gray,
    bold: true,
  });
  txt(
    s,
    "warning-title",
    "Real-Time ບໍ່ໄດ້ໝາຍວ່າຖືກຕ້ອງ 100%",
    555,
    126,
    1210,
    90,
    { size: 52, color: PALETTE.ink, bold: true },
  );
  txt(
    s,
    "warning-subtitle",
    "ຂໍ້ມູນຈາກ X ອາດມີ Bias, Fake News ຫຼືຄໍາຕອບທີ່ບໍ່ສະເໝີ.",
    555,
    242,
    1120,
    58,
    { size: 29, color: "#4C535A" },
  );
  const risks = [
    ["Hallucination", "AI ອາດຄິດເອງ ແລະຕ້ອງກວດທານທຸກຄັ້ງ"],
    ["X Bias / Misinformation", "ແຫຼ່ງຂໍ້ມູນສົດອາດມີການປ່ອຍຂ່າວປອມ"],
    ["Language Quality", "ພາສາທ້ອງຖິ່ນ ລວມທັງລາວ ອາດຍັງບໍ່ສົມບູນ"],
    ["Privacy", "ຢ່າໃສ່ຂໍ້ມູນ Sensitive ໃນ Prompt"],
    ["Medical / Legal", "ບໍ່ຄວນໃຊ້ແທນຜູ້ຊ່ຽວຊານ"],
  ];
  risks.forEach(([head, body], i) => {
    const x = 555 + (i % 2) * 580;
    const y = 410 + Math.floor(i / 2) * 162;
    band(s, `risk-${i + 1}`, x, y, i === 4 ? 1160 : 500, 112, i === 4 ? PALETTE.ink : [PALETTE.coral, PALETTE.amber, PALETTE.blue, PALETTE.violet][i], head, body, PALETTE.ink);
  });
  txt(s, "footer-source", "ທີ່ມາ: ບົດລາຍງານ.docx", 555, 1010, 900, 32, {
    size: 18,
    color: PALETTE.gray,
  });
  slideNo(s, 7);
}

// 8. Difference from general AI
{
  const s = slide(PALETTE.mist);
  titleBlock(
    s,
    "ປຽບທຽບ",
    "Grok ຕ່າງຈາກ AI ທົ່ວໄປຈຸດໃດ?",
    "ຈຸດຕ່າງຫຼັກຢູ່ທີ່ Real-Time X Data ແລະການເຊື່ອມກັບ Social media ໂດຍກົງ.",
  );
  twoColTable(
    s,
    150,
    420,
    1620,
    92,
    [
      { label: "ຂໍ້ມູນ", left: "Knowledge cutoff ຫຼືຕ້ອງເພິ່ງ web search", right: "Real-Time ຈາກ X Platform", accent: PALETTE.lime },
      { label: "Trend", left: "ບໍ່ຮູ້ຂ່າວໃໝ່ຖ້າບໍ່ Search", right: "ຕິດຕາມ Hashtag ແລະ Top posts ໄດ້ໄວ", accent: PALETTE.blue },
      { label: "Social", left: "ບໍ່ລັອກກັບ Social platform", right: "ເຊື່ອມກັບ X ໂດຍກົງ", accent: PALETTE.coral },
      { label: "Style", left: "ລະວັງ ແລະຕອບແບບກາງໆ", right: "ກ້າຕອບ, ຕົກລົກ ແລະ Filter ໜ້ອຍກວ່າ", accent: PALETTE.amber },
      { label: "Open", left: "ສ່ວນໃຫຍ່ Closed model", right: "Grok-1 weights ເຄີຍເຜີຍແຜ່ສາທາລະນະ", accent: PALETTE.teal },
    ],
    "AI ທົ່ວໄປ",
    "Grok AI",
  );
  footer(s);
  slideNo(s, 8);
}

// 9. Use cases
{
  const s = slide(PALETTE.paper);
  titleBlock(s, "ຕົວຢ່າງ", "4 ສະຖານະການການນໍາໃຊ້", "ຕົວຢ່າງໃນເອກະສານສະແດງວ່າ Grok ເໝາະກັບວຽກທີ່ຕ້ອງໄວ ແລະມີ Context ສົດ.");
  const uses = [
    ["Trending News", "ຖາມວ່າ Trend ໃນ X ມື້ນີ້ແມ່ນຫຍັງ", "Social Media Manager ຮູ້ Trend ໄວ"],
    ["Sentiment Analysis", "Scan posts ໃນ 24 ຊົ່ວໂມງ", "Brand ຕິດຕາມ Reputation"],
    ["Breaking News Context", "ດຶງ Historical context + posts ສົດ", "ນັກຂ່າວມີ Background ທັນທີ"],
    ["Developer Debug", "ວາງ Error message ແລະຖາມວິທີແກ້", "ໄດ້ Explanation + Code snippet"],
  ];
  uses.forEach(([head, prompt, outcome], i) => {
    const y = 410 + i * 130;
    rect(s, `use-color-${i + 1}`, 118, y, 18, 92, [PALETTE.lime, PALETTE.blue, PALETTE.coral, PALETTE.amber][i]);
    txt(s, `use-head-${i + 1}`, head, 166, y, 360, 36, {
      size: 30,
      color: PALETTE.ink,
      bold: true,
    });
    txt(s, `use-prompt-${i + 1}`, prompt, 570, y, 540, 42, {
      size: 25,
      color: "#454B52",
    });
    txt(s, `use-outcome-${i + 1}`, outcome, 1200, y, 500, 50, {
      size: 25,
      color: PALETTE.ink,
      bold: true,
    });
    rect(s, `use-rule-${i + 1}`, 166, y + 82, 1530, 2, "#D8DEE4");
  });
  pill(s, "use-label-1", "Prompt", 570, 350, 180, 52, PALETTE.ink, PALETTE.white);
  pill(s, "use-label-2", "ຜົນທີ່ໄດ້", 1200, 350, 230, 52, PALETTE.lime);
  footer(s);
  slideNo(s, 9);
}

// 10. Developer impact
{
  const s = slide(PALETTE.ink);
  titleBlock(s, "Developer", "AI ເພີ່ມຄວາມໄວ ແຕ່ເພີ່ມພາລະ Review", "ບົດລາຍງານມອງທັງດ້ານບວກ ແລະດ້ານລົບຕໍ່ Programmer/Developer.", PALETTE.white);
  rect(s, "dev-good-bg", 95, 400, 810, 405, "#F5FAF3");
  rect(s, "dev-risk-bg", 1015, 400, 810, 405, "#FFF4F2");
  txt(s, "dev-good-title", "ດ້ານບວກ", 135, 436, 320, 50, {
    size: 36,
    color: PALETTE.ink,
    bold: true,
  });
  txt(s, "dev-risk-title", "ດ້ານລົບ", 1055, 436, 320, 50, {
    size: 36,
    color: PALETTE.ink,
    bold: true,
  });
  bulletList(
    s,
    "dev-good",
    ["ຂຽນ Boilerplate code ໄດ້ໄວ", "Generate Unit tests ແລະ Refactor", "Debug 24/7 ໂດຍບໍ່ຕ້ອງລໍ Senior", "ຮຽນ Framework/Library ໃໝ່ໄດ້ໄວ", "Startup ນ້ອຍ Output ໄດ້ຫຼາຍຂຶ້ນ"],
    142,
    535,
    700,
    50,
    { dotColor: PALETTE.lime, size: 23 },
  );
  bulletList(
    s,
    "dev-risk",
    ["Overrely ໂດຍບໍ່ເຂົ້າໃຈ Logic", "AI code ອາດມີ Security vulnerabilities", "IP/Copyright risk ຈາກ code ທີ່ Generate", "Junior routine jobs ອາດຫຼຸດລົງ", "Senior Dev ຕ້ອງ Review ຫຼາຍຂຶ້ນ"],
    1062,
    535,
    700,
    50,
    { dotColor: PALETTE.coral, size: 23 },
  );
  txt(s, "dev-landing", "ຂໍ້ສະຫຼຸບ: Developer ທີ່ຢູ່ລອດຄືຜູ້ທີ່ໃຊ້ AI ເປັນ Partner ແລະກວດທານຜົນລັບດ້ວຍ Critical Thinking.", 190, 860, 1540, 58, {
    size: 30,
    color: PALETTE.lime,
    bold: true,
    align: "center",
  });
  footer(s);
  slideNo(s, 10);
}

// 11. Future skills
{
  const s = slide(PALETTE.white);
  titleBlock(s, "ທັກສະ", "Developer ຄວນ Level Up ອະໄຫຼ່ໃດ?", "ເມື່ອ AI ທໍາ routine tasks ໄດ້, ມູນຄ່າຈະຢູ່ທີ່ທັກສະທີ່ AI ຍັງຂາດ Context.");
  const skills = [
    ["System Design", "ອອກແບບ Architecture ລະດັບສູງ", PALETTE.lime],
    ["Security", "Audit AI code ແລະ OWASP Top 10", PALETTE.coral],
    ["Domain Knowledge", "ເຂົ້າໃຈ Business context ລຶກ", PALETTE.amber],
    ["Communication", "ສື່ສານ Requirements ແລະ Prompting", PALETTE.blue],
    ["Critical Thinking", "ກວດວ່າ Output correct/efficient", PALETTE.teal],
    ["Ethics / Compliance", "ຮູ້ Data privacy ແລະ AI ethics", PALETTE.violet],
  ];
  skills.forEach(([head, body, color], i) => {
    const x = 135 + (i % 3) * 565;
    const y = 430 + Math.floor(i / 3) * 215;
    rect(s, `skill-bg-${i + 1}`, x, y, 480, 150, i % 2 ? "#F5F7F7" : "#FBFAF5", { line: "#E0E6E8", lineWidth: 1 });
    rect(s, `skill-tab-${i + 1}`, x, y, 480, 18, color);
    txt(s, `skill-head-${i + 1}`, head, x + 32, y + 42, 420, 38, {
      size: 30,
      color: PALETTE.ink,
      bold: true,
    });
    txt(s, `skill-body-${i + 1}`, body, x + 32, y + 88, 420, 42, {
      size: 23,
      color: "#454B52",
    });
  });
  footer(s);
  slideNo(s, 11);
}

// 12. Closing
{
  const s = slide(PALETTE.paper);
  rect(s, "close-signal", 0, 0, W, 220, PALETTE.ink);
  txt(s, "close-kicker", "ບົດສະຫຼຸບ", 92, 80, 420, 40, {
    size: 28,
    color: PALETTE.lime,
    bold: true,
  });
  txt(s, "close-title", "Grok AI ແຂງໃນຂໍ້ມູນສົດ; ຜູ້ໃຊ້ຕ້ອງແຂງໃນການກວດທານ", 92, 136, 1500, 70, {
    size: 42,
    color: PALETTE.white,
    bold: true,
  });
  const takeaways = [
    ["01", "ຈຸດເດັ່ນ", "ເໝາະກັບການຕິດຕາມຂ່າວ, Social trend ແລະ Real-Time signal ຈາກ X."],
    ["02", "ວິທີໃຊ້ທີ່ປອດໄພ", "ຕ້ອງ Fact-check, ບໍ່ໃສ່ Sensitive data ແລະບໍ່ໃຊ້ແທນຜູ້ຊ່ຽວຊານ."],
    ["03", "ສໍາລັບ Developer", "AI ບໍ່ແມ່ນ Threat ໂດຍຕົງ; ມັນເປັນ Partner ທີ່ຕ້ອງມີ Critical Thinking ຄູ່ກັນ."],
  ];
  takeaways.forEach(([n, head, body], i) => {
    const y = 330 + i * 185;
    txt(s, `take-num-${i + 1}`, n, 122, y, 110, 62, {
      size: 52,
      color: [PALETTE.blue, PALETTE.coral, PALETTE.lime][i],
      bold: true,
      align: "center",
    });
    txt(s, `take-head-${i + 1}`, head, 280, y + 4, 340, 42, {
      size: 34,
      color: PALETTE.ink,
      bold: true,
    });
    txt(s, `take-body-${i + 1}`, body, 650, y, 1020, 78, {
      size: 27,
      color: "#43494F",
    });
    rect(s, `take-rule-${i + 1}`, 280, y + 110, 1390, 2, "#D8DEE4");
  });
  txt(s, "close-final", "ຄໍາຖາມທ້າຍ: ຈະໃຊ້ AI ຢ່າງໃດໃຫ້ Effective ທີ່ສຸດ?", 210, 912, 1500, 60, {
    size: 36,
    color: PALETTE.ink,
    bold: true,
    align: "center",
  });
  footer(s, "ທີ່ມາ: ບົດລາຍງານ.docx; References ຕາມເອກະສານຕົ້ນສະບັບ");
  slideNo(s, 12);
}

const pptx = await PresentationFile.exportPptx(presentation);
await pptx.save(OUT);

const layoutReport = {
  slideCount: presentation.slides.count,
  previews: [],
  layouts: [],
  checks: [],
};

for (let i = 0; i < presentation.slides.count; i += 1) {
  const s = presentation.slides.getItem(i);
  const index = String(i + 1).padStart(2, "0");
  const previewPath = `${PREVIEW_DIR}/slide-${index}.png`;
  const layoutPath = `${LAYOUT_DIR}/slide-${index}.layout.json`;
  const png = await s.export({ format: "png", scale: 1 });
  await writeFile(previewPath, Buffer.from(await png.arrayBuffer()));
  const layoutBlob = await s.export({ format: "layout" });
  const layoutText = await layoutBlob.text();
  await writeFile(layoutPath, layoutText, "utf8");
  layoutReport.previews.push(previewPath);
  layoutReport.layouts.push(layoutPath);

  const layout = JSON.parse(layoutText);
  for (const element of layout.elements || []) {
    const bbox = element.bbox;
    if (!bbox) continue;
    const [x, y, w, h] = bbox;
    const outside = x < -2 || y < -2 || x + w > W + 2 || y + h > H + 2;
    if (outside) {
      layoutReport.checks.push({
        slide: i + 1,
        severity: "fail",
        name: element.name,
        issue: "element outside slide bounds",
        bbox,
      });
    }
    if (element.textLayout && element.name?.includes("chip") && element.textLayout.lineCount > 1) {
      layoutReport.checks.push({
        slide: i + 1,
        severity: "warn",
        name: element.name,
        issue: "chip/pill text wrapped",
        lineCount: element.textLayout.lineCount,
      });
    }
  }
}

await writeFile(QA_PATH, `${JSON.stringify(layoutReport, null, 2)}\n`, "utf8");

if (!existsSync(OUT)) {
  throw new Error(`Missing expected output: ${OUT}`);
}

console.log(JSON.stringify({ pptx: path.resolve(OUT), previews: layoutReport.previews.length, layoutReport: path.resolve(QA_PATH) }, null, 2));
