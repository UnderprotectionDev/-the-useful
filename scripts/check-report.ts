// Checks an implementation report against the mechanical rules of docs/specs/IMPLEMENTATION-REPORT.md.
// Usage: bun scripts/check-report.ts <implementation.md> [--src <dir>]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export interface Finding {
  line: number;
  level: "error" | "warning";
  message: string;
}

export interface CheckOptions {
  reportDir: string;
  exists: (file: string) => boolean;
  /** Concatenated UI source, used to confirm bold labels in the test guide. */
  uiText?: string;
}

const SECTIONS = [
  "Neler yapıldı?",
  "Nasıl test edilir?",
  "Teknik değişiklikler",
  "Doğrulama",
  "Açık kalanlar",
];
const REQUIRED_SECTIONS = ["Neler yapıldı?", "Nasıl test edilir?", "Doğrulama"];
const TEST_SECTION = "Nasıl test edilir?";
const TECHNICAL_SECTION = "Teknik değişiklikler";
const VERIFICATION_SECTION = "Doğrulama";
const OPEN_WORK_SECTION = "Açık kalanlar";
const COMPLETE_STATUS = "✅ Tamamlandı";
const PENDING_VERIFICATION_STATUS = "🟡 Uygulandı, doğrulama bekliyor";
const STATUSES = [
  "❌ Engelli",
  "🟡 Kısmi",
  PENDING_VERIFICATION_STATUS,
  COMPLETE_STATUS,
];
const OUTCOMES = ["Geçti", "Başarısız", "Atlandı", "Sınanmadı", "Kayıt yok"];
const OUTCOME = new RegExp(
  `\\*\\*[^*]+ · (?:${OUTCOMES.join("|")})\\.\\*\\*`,
  "u"
);
const ALERTS = new Set(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);
const RESULT_HEADING = "**Görmelisin**";
const MAX_RESULT_ITEMS = 3;
const MAX_RESULT_WORDS = 10;
const STEP_INDENT = "   ";

const FENCE = /^(?<indent>\s*)(?<marker>`{3,}|~{3,})/u;
const ORDERED_ITEM = /^(?<number>\d+)\.\s/u;
const ACCEPTANCE_BOX = /^\s*[-*+]\s+\[(?<checked>[ xX])\](?:\s|$)/u;
const ALERT = /^\s*>\s*\[!(?<kind>\w+)\](?<rest>.*)$/u;
const QUOTE = /^(?<indent>\s*)>\s?(?<content>.*)$/u;
const LINK_TARGET = /\]\((?<target>[^)\s]+)\)/gu;
const PLACEHOLDER = /(?<![!\]])\[(?<inner>[^\]\n]*)\](?![([])/gu;
const BOLD = /\*\*(?<label>[^*]+)\*\*/gu;
const UI_LABEL = /^[A-Za-z][\w .·'’,!?&()/-]*$/u;
const ARIA_LABEL = /aria-label=(?:"[^"]*"|\{[^}]*\})/gu;
const NUMBERED_LABEL = /^(?<prefix>.*\S) \d+$/u;
const URL_SCHEME = /^[a-z][a-z\d+-]*:/iu;

interface ResultBlock {
  line: number;
  items: number;
  headed: boolean;
}

interface Context {
  lines: string[];
  options: CheckOptions;
  uiVisible: string | undefined;
  findings: Finding[];
  fence: string | undefined;
  section: string | undefined;
  sectionIndex: number;
  inSteps: boolean;
  status: string | undefined;
  openAcceptanceBox: boolean;
  warnings: number;
  result: ResultBlock | undefined;
  seenSections: Set<string>;
}

const report = (
  context: Context,
  line: number,
  level: Finding["level"],
  message: string
) => {
  context.findings.push({ line, level, message });
};

const stripInlineCode = (line: string) => line.replaceAll(/`[^`]*`/gu, "");

const wordCount = (text: string) =>
  text.replaceAll(/[*`]/gu, "").trim().split(/\s+/u).filter(Boolean).length;

const neighbour = (lines: string[], index: number, step: 1 | -1) => {
  for (let i = index + step; i >= 0 && i < lines.length; i += step) {
    const line = lines[i] ?? "";
    if (line.trim() !== "") {
      return line;
    }
  }
  return "";
};

const localTarget = (target: string, reportDir: string) => {
  if (URL_SCHEME.test(target) || target.startsWith("#")) {
    return null;
  }
  const file = decodeURIComponent(target.replace(/#.*$/u, "")).replace(
    /:\d+(?::\d+)?$/u,
    ""
  );
  return path.isAbsolute(file) ? file : path.join(reportDir, file);
};

/** Tracks fenced code; returns true when the line belongs to a fence. */
const checkFence = (context: Context, line: string, number: number) => {
  const match = FENCE.exec(line);
  if (context.fence !== undefined) {
    if (match?.groups?.marker?.startsWith(context.fence) === true) {
      context.fence = undefined;
    }
    return true;
  }
  if (match?.groups?.marker === undefined) {
    return false;
  }
  context.fence = match.groups.marker;
  if (
    context.section === TEST_SECTION &&
    context.inSteps &&
    match.groups.indent !== STEP_INDENT
  ) {
    report(
      context,
      number,
      "error",
      "Adımdaki kod bloğu madde metniyle aynı hizada (üç boşluk) olmalı."
    );
  }
  return true;
};

const closeResult = (context: Context) => {
  if (context.result?.items === 0) {
    report(
      context,
      context.result.line,
      "error",
      "`Görmelisin` bloğunda madde yok."
    );
  }
  context.result = undefined;
};

const checkLeftovers = (context: Context, text: string, number: number) => {
  if (text.includes("<!--")) {
    report(context, number, "error", "`<!-- -->` notu kaldırılmalı.");
  }
  for (const match of text.matchAll(PLACEHOLDER)) {
    const inner = match.groups?.inner ?? "";
    if (!/^[ xX]$/u.test(inner) && !inner.startsWith("!")) {
      report(context, number, "error", `Yer tutucu kalmış: [${inner}]`);
    }
  }
  if (text.startsWith("####")) {
    report(
      context,
      number,
      "error",
      "`####` görüntüleyicide gövde metniyle aynı boyda; kullanma."
    );
  }
};

const checkAlert = (context: Context, line: string, number: number) => {
  const groups = ALERT.exec(line)?.groups;
  if (groups === undefined) {
    return;
  }
  const { kind = "", rest = "" } = groups;
  if (!ALERTS.has(kind)) {
    report(context, number, "error", `Bilinmeyen uyarı türü: [!${kind}]`);
  }
  if (rest.trim() !== "") {
    report(
      context,
      number,
      "error",
      `\`> [!${kind}]\` kendi satırında durmalı; aksi halde kutu oluşmaz.`
    );
  }
  if (kind === "WARNING") {
    context.warnings += 1;
    if (context.warnings > 1) {
      report(
        context,
        number,
        "error",
        "En fazla bir `[!WARNING]` kutusu olabilir."
      );
    }
  }
};

const checkStatus = (context: Context, line: string, number: number) => {
  if (context.status !== undefined || !line.startsWith("> **")) {
    return;
  }
  context.status = line.slice(4, -2);
  if (!STATUSES.some((status) => line === `> **${status}**`)) {
    report(
      context,
      number,
      "error",
      `Durum etiketi şunlardan biri olmalı: ${STATUSES.join(" / ")}`
    );
  }
};

const checkAcceptanceBox = (context: Context, line: string, number: number) => {
  if (context.section !== OPEN_WORK_SECTION) {
    return;
  }
  const checked = ACCEPTANCE_BOX.exec(line)?.groups?.checked;
  if (checked === undefined) {
    return;
  }
  if (checked !== " ") {
    report(
      context,
      number,
      "error",
      "Açık kalanlar bölümünde yalnız açık kabul kutuları (- [ ]) kullanılır."
    );
    return;
  }
  context.openAcceptanceBox = true;
  if (context.status === COMPLETE_STATUS) {
    report(
      context,
      number,
      "error",
      "✅ Tamamlandı durumunda açık kabul kutusu olamaz."
    );
  }
};

/** Checks separators and section headings; returns true for a heading line. */
const checkStructure = (context: Context, line: string, index: number) => {
  const number = index + 1;
  if (line === "---" && !neighbour(context.lines, index, 1).startsWith("## ")) {
    report(
      context,
      number,
      "error",
      "`---` yalnız ana bölüm başlığından önce gelir."
    );
  }
  if (line.startsWith("### ")) {
    context.inSteps = false;
    if (context.section === TECHNICAL_SECTION && line.startsWith("### ![")) {
      report(
        context,
        number,
        "error",
        "Teknik başlık kararla başlar; ikonu ve teknoloji adını başlığın altındaki satıra taşı."
      );
    }
    return true;
  }
  if (!line.startsWith("## ")) {
    return false;
  }
  const section = line.slice(3).trim();
  context.section = section;
  context.inSteps = false;
  const position = SECTIONS.indexOf(section);
  if (position === -1) {
    report(context, number, "error", `Bilinmeyen bölüm: ${section}`);
  } else if (position <= context.sectionIndex) {
    report(context, number, "error", `Bölüm sırası bozuk: ${section}`);
  } else {
    context.sectionIndex = position;
    context.seenSections.add(section);
  }
  if (neighbour(context.lines, index, -1) !== "---") {
    report(context, number, "error", "Ana bölümden önce `---` ayracı olmalı.");
  }
  return true;
};

const checkOrderedStart = (context: Context, line: string, index: number) => {
  const start = ORDERED_ITEM.exec(line)?.groups?.number;
  if (start === undefined) {
    return;
  }
  const previous = neighbour(context.lines, index, -1);
  const continuesList =
    ORDERED_ITEM.test(previous) || previous.startsWith(STEP_INDENT);
  if (start !== "1" && !continuesList) {
    report(
      context,
      index + 1,
      "error",
      `Paragraf “${start}.” ile başlıyor; görüntüleyici bunu ${start}'den başlayan liste yapar.`
    );
  }
  context.inSteps = true;
};

const checkLinks = (context: Context, line: string, number: number) => {
  for (const match of line.matchAll(LINK_TARGET)) {
    const target = match.groups?.target ?? "";
    const file = localTarget(target, context.options.reportDir);
    if (file !== null && !context.options.exists(file)) {
      report(
        context,
        number,
        "error",
        `Yerel bağlantı veya görsel yok: ${target}`
      );
    }
  }
};

const openResult = (
  context: Context,
  indent: string,
  content: string,
  number: number
) => {
  context.result = {
    line: number,
    items: 0,
    headed: content === RESULT_HEADING,
  };
  if (indent !== STEP_INDENT) {
    report(
      context,
      number,
      "error",
      "Sonuç bloğu onu doğuran adımın altında, üç boşluk girintili olmalı."
    );
  }
  if (!context.result.headed) {
    report(
      context,
      number,
      "error",
      "Sonuç bloğu `> **Görmelisin**` ile başlamalı."
    );
  }
};

const checkResultItem = (
  context: Context,
  result: ResultBlock,
  content: string,
  number: number
) => {
  if (!content.startsWith("- ")) {
    if (content.trim() !== "" && result.headed) {
      report(
        context,
        number,
        "error",
        "Sonuç bloğunda yalnız `- ` maddeleri olur."
      );
    }
    return;
  }
  result.items += 1;
  if (result.items === MAX_RESULT_ITEMS + 1) {
    report(
      context,
      number,
      "error",
      `Bir sonuç bloğunda en fazla ${MAX_RESULT_ITEMS} madde olabilir.`
    );
  }
  const words = wordCount(content.slice(2));
  if (words > MAX_RESULT_WORDS) {
    report(
      context,
      number,
      "error",
      `Sonuç maddesi ${words} kelime; en fazla ${MAX_RESULT_WORDS}.`
    );
  }
};

const checkResult = (context: Context, line: string, number: number) => {
  if (line.includes("✓") || line.includes("<br>")) {
    report(
      context,
      number,
      "error",
      "Eski `✓`/`<br>` biçimi; sonucu `> **Görmelisin**` ve `> - ` maddeleriyle yaz."
    );
  }
  const groups = QUOTE.exec(line)?.groups;
  if (groups === undefined) {
    return;
  }
  if (context.result === undefined) {
    openResult(context, groups.indent ?? "", groups.content ?? "", number);
  } else {
    checkResultItem(context, context.result, groups.content ?? "", number);
  }
};

const checkOutcome = (context: Context, line: string, number: number) => {
  if (
    context.section === VERIFICATION_SECTION &&
    line.startsWith("- ") &&
    !OUTCOME.test(line)
  ) {
    report(
      context,
      number,
      "error",
      `Doğrulama maddesi \`**Grup · Sonuç.**\` içermeli; sonuç: ${OUTCOMES.join(" / ")}`
    );
  }
};

/** Matches a numbered label ("Code 2") to source that renders its prefix before an expression. */
const rendersNumbered = (visible: string, label: string) => {
  const prefix = NUMBERED_LABEL.exec(label)?.groups?.prefix;
  return (
    prefix !== undefined &&
    [`${prefix} \${`, `${prefix} {`].some((start) => {
      const at = visible.indexOf(start);
      return at !== -1 && /\w/u.test(visible[at + start.length] ?? "");
    })
  );
};

const checkLabels = (context: Context, text: string, number: number) => {
  const { uiText } = context.options;
  if (uiText === undefined || context.uiVisible === undefined) {
    return;
  }
  for (const match of text.matchAll(BOLD)) {
    const label = match.groups?.label?.trim() ?? "";
    if (
      UI_LABEL.test(label) &&
      !context.uiVisible.includes(label) &&
      !rendersNumbered(context.uiVisible, label)
    ) {
      report(
        context,
        number,
        uiText.includes(label) ? "error" : "warning",
        uiText.includes(label)
          ? `**${label}** yalnız aria-label içinde; ekranda görünen metni kullan.`
          : `**${label}** kaynakta bulunamadı; görünen metni bileşende doğrula.`
      );
    }
  }
};

const checkLine = (context: Context, line: string, index: number) => {
  const number = index + 1;
  if (checkFence(context, line, number)) {
    return;
  }
  if (context.result !== undefined && !QUOTE.test(line)) {
    closeResult(context);
  }
  const text = stripInlineCode(line);
  checkLeftovers(context, text, number);
  checkAlert(context, line, number);
  checkStatus(context, line, number);
  if (checkStructure(context, line, index)) {
    return;
  }
  checkOrderedStart(context, line, index);
  checkLinks(context, line, number);
  checkAcceptanceBox(context, line, number);
  checkOutcome(context, line, number);
  if (context.section === TEST_SECTION) {
    checkResult(context, line, number);
    checkLabels(context, text, number);
  }
};

export const checkReport = (markdown: string, options: CheckOptions) => {
  const lines = markdown.split("\n");
  const context: Context = {
    lines,
    options,
    uiVisible: options.uiText?.replaceAll(ARIA_LABEL, ""),
    findings: [],
    fence: undefined,
    section: undefined,
    sectionIndex: -1,
    inSteps: false,
    status: undefined,
    openAcceptanceBox: false,
    warnings: 0,
    result: undefined,
    seenSections: new Set(),
  };
  if (!/^# \d{2}[a-z]? · \S/u.test(lines[0] ?? "")) {
    report(
      context,
      1,
      "error",
      "İlk satır `# NN · [Spec adı]` biçiminde olmalı."
    );
  }
  for (const [index, line] of lines.entries()) {
    checkLine(context, line, index);
  }
  closeResult(context);
  if (context.status === undefined) {
    report(context, 1, "error", "Özet kutusunda durum etiketi yok.");
  }
  if (
    context.status === PENDING_VERIFICATION_STATUS &&
    !context.openAcceptanceBox
  ) {
    report(
      context,
      1,
      "error",
      "Doğrulama bekleyen teslimde en az bir açık kabul kutusu olmalı."
    );
  }
  for (const required of REQUIRED_SECTIONS) {
    if (!context.seenSections.has(required)) {
      report(
        context,
        lines.length,
        "error",
        `Zorunlu bölüm eksik: ${required}`
      );
    }
  }
  return context.findings;
};

const readUiText = (directory: string) =>
  readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.tsx?$/u.test(entry.name) &&
        !/\.test\.tsx?$/u.test(entry.name)
    )
    .map((entry) =>
      readFileSync(path.join(entry.parentPath, entry.name), "utf-8")
    )
    .join("\n");

if (import.meta.main) {
  const [file, ...rest] = process.argv.slice(2);
  if (file === undefined) {
    throw new Error(
      "Usage: bun scripts/check-report.ts <implementation.md> [--src <dir>]"
    );
  }
  const srcFlag = rest.indexOf("--src");
  const src = srcFlag === -1 ? "src" : (rest[srcFlag + 1] ?? "src");
  const findings = checkReport(readFileSync(file, "utf-8"), {
    reportDir: path.dirname(path.resolve(file)),
    exists: existsSync,
    uiText: existsSync(src) ? readUiText(src) : undefined,
  });
  for (const finding of findings) {
    process.stdout.write(
      `${file}:${finding.line}: ${finding.level}: ${finding.message}\n`
    );
  }
  const errors = findings.filter((finding) => finding.level === "error");
  process.stdout.write(
    `${errors.length} error, ${findings.length - errors.length} warning\n`
  );
  if (errors.length > 0) {
    process.exitCode = 1;
  }
}
