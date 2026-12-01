import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { checkReport } from "./check-report";

const valid = `# 05 · Item ayrıntısı

> **🟡 Kısmi**
>
> Kabul için tarayıcı senaryoları bekleniyor.

---

## Neler yapıldı?

**Bir Item'ı açabilirsin.**

---

## Nasıl test edilir?

### 1. Bir Item kaydet

1. **Content** alanına yapıştır:

   \`\`\`text
   Toolbar
   \`\`\`

2. **Save** düğmesini seç.

   > **Görmelisin**
   >
   > - Başlık, yapıştırdığın metinle aynı

---

## Doğrulama

- **Integration.** Geçti.
`;

const check = (markdown: string, uiText?: string) =>
  checkReport(markdown, { reportDir: "/report", exists: () => true, uiText });
const messages = (markdown: string, uiText?: string) =>
  check(markdown, uiText).map((finding) => finding.message);

describe("checkReport", () => {
  test("accepts a report that follows the contract", () => {
    expect(
      check(valid, "<Button>Save</Button> <Label>Content</Label>")
    ).toEqual([]);
  });

  test("keeps the repository example valid", () => {
    const reportDir = path.join(import.meta.dir, "../docs/specs");
    const example = path.join(reportDir, "report-example.md");
    const findings = checkReport(readFileSync(example, "utf-8"), {
      reportDir,
      exists: existsSync,
    });
    expect(findings).toEqual([]);
  });

  test("rejects the legacy check-mark result lines", () => {
    const legacy = valid.replace(
      "   > **Görmelisin**\n   >\n   > - Başlık, yapıştırdığın metinle aynı",
      "   > ✓ Başlık<br>\n   > ✓ Adres"
    );
    expect(messages(legacy)).toContain(
      "Sonuç bloğu `> **Görmelisin**` ile başlamalı."
    );
  });

  test("limits result items and their length", () => {
    const long = valid.replace(
      "   > - Başlık, yapıştırdığın metinle aynı",
      [
        "   > - Bir",
        "   > - İki",
        "   > - Üç",
        "   > - Bu madde on kelimeden çok daha uzun olduğu için kabul edilmemeli",
      ].join("\n")
    );
    expect(messages(long)).toEqual([
      "Bir sonuç bloğunda en fazla 3 madde olabilir.",
      "Sonuç maddesi 11 kelime; en fazla 10.",
    ]);
  });

  test("requires step blocks to align with the item text", () => {
    const flush = valid
      .replace("   ```text\n   Toolbar\n   ```", "```text\nToolbar\n```")
      .replace(
        "   > **Görmelisin**\n   >\n   > - ",
        "> **Görmelisin**\n>\n> - "
      );
    expect(messages(flush)).toEqual([
      "Adımdaki kod bloğu madde metniyle aynı hizada (üç boşluk) olmalı.",
      "Paragraf “2.” ile başlıyor; görüntüleyici bunu 2'den başlayan liste yapar.",
      "Sonuç bloğu onu doğuran adımın altında, üç boşluk girintili olmalı.",
    ]);
  });

  test("flags a paragraph the viewer would turn into a numbered list", () => {
    const report = valid.replace(
      "### 1. Bir Item kaydet\n",
      "### 1. Bir Item kaydet\n\n2. denemedeki kayıtla devam et.\n"
    );
    expect(messages(report)).toContain(
      "Paragraf “2.” ile başlıyor; görüntüleyici bunu 2'den başlayan liste yapar."
    );
  });

  test("flags leftovers, inline alert markers and broken structure", () => {
    const report = valid
      .replace("**🟡 Kısmi**", "**Bitti**")
      .replace("**Bir Item'ı açabilirsin.**", "[Kalın cümle] <!-- not -->")
      .replace(
        "\n---\n\n## Neler yapıldı?",
        "\n> [!WARNING] Migration uygula.\n\n## Neler yapıldı?"
      )
      .replace("## Doğrulama", "#### Doğrulama");
    expect(messages(report)).toEqual([
      "Durum etiketi şunlardan biri olmalı: ❌ Engelli / 🟡 Kısmi / 🟡 Uygulandı, doğrulama bekliyor / ✅ Tamamlandı",
      "`> [!WARNING]` kendi satırında durmalı; aksi halde kutu oluşmaz.",
      "Ana bölümden önce `---` ayracı olmalı.",
      "`<!-- -->` notu kaldırılmalı.",
      "Yer tutucu kalmış: [Kalın cümle]",
      "`---` yalnız ana bölüm başlığından önce gelir.",
      "`####` görüntüleyicide gövde metniyle aynı boyda; kullanma.",
      "Zorunlu bölüm eksik: Doğrulama",
    ]);
  });

  test("reports missing local links but ignores web links", () => {
    const report = `${valid}\n[Spec](missing.md:12) · [PR](https://github.com/o/r/pull/1)\n`;
    const findings = checkReport(report, {
      reportDir: "/report",
      exists: (file) => file !== "/report/missing.md",
    });
    expect(findings.map((finding) => finding.message)).toEqual([
      "Yerel bağlantı veya görsel yok: missing.md:12",
    ]);
  });

  test("checks bold labels against visible UI text", () => {
    const findings = check(
      valid,
      '<Label>Content</Label> <Button aria-label="Save">x</Button>'
    );
    expect(findings).toEqual([
      {
        line: 25,
        level: "error",
        message:
          "**Save** yalnız aria-label içinde; ekranda görünen metni kullan.",
      },
    ]);
    expect(check(valid, "<Label>Content</Label>")).toEqual([
      {
        line: 25,
        level: "warning",
        message:
          "**Save** kaynakta bulunamadı; görünen metni bileşende doğrula.",
      },
    ]);
  });
});
