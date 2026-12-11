# Ticket 01 — MCP prototipinin gerçek istemci doğrulaması

**Tarih:** 11.12.2026 · **Ortam:** macOS ARM64, Bun 1.4.5 · **Başlangıç:** `bcb000c` (feat/agent-connections)

Bu deney yalnız [Ticket 01](../tickets/01-mcp-prototype.md) ve [PRD §14.0](../../../PRD.md#140-teknik-doğrulama--küçük-mcp-prototipi) içindir. Ürün MCP route'u, Better Auth bağlantı yönetimi, gerçek PostgreSQL domain işlemleri veya R2 erişimi uygulanmadı.

## Deney düzeneği ve stack izlenebilirliği

| Sorumluluk | Tech Stack seçimi ve prototipteki kullanımı |
| --- | --- |
| MCP ve saf veri sonuçları | Exact `@modelcontextprotocol/server@2.4.0` ve `@orpc/mcp@2.0.0-beta.53` (devDependencies). `createMcpHandler` Streamable HTTP, `McpRegistrar` ve Zod input şemalarıyla `search_collections`, `read_item`, `create_item`. |
| Gerçek görsel | Aynı SDK'nın `registerTool` ile döndürdüğü karışık text + image content block. Sharp ile sentetik 320 × 200 PNG oluşturuldu, R2 test nesnesinden okunan gerçek baytlar base64 image block olarak döndü. Yanıt şekil/renk açıklaması içermedi. |
| Özgün dosya aktarımı | `Bun.S3Client` ile ayrı loopback bellek içi S3-compatible endpoint. Yetkili HTTP GET özgün baytları stream eder; POST ham gövdeyi alıp aynı storage'a yeni asset ID ile yazar. Yerel server disk staging/cache ve public bucket yok. |
| Bağlantı ve katkı sınırı | Yalnız loopback fixture; üç açıkça sentetik bearer değeriyle MCP ve asset/upload istekleri korunur. Upload ID'leri bağlantıya bağlı, mevcut Collection ID şart, tüm dosyalar hazır olmadan Item yayımlanmaz. Raw ve Agent Origin server tarafından belirlenir. |
| Test | `@modelcontextprotocol/client@2.4.0` (devDependency) ve `bun:test`; ardından gerçek Codex CLI ve Claude Code CLI. |

Fixture'da yalnız sentetik metadata/Item/bağlantı referansları ephemeral Map'lerde; kalıcı metadata katmanı yoktur. Ürün için Tech Stack'in PostgreSQL, Better Auth API key, shared domain servisleri, atomic DB publish ve R2-only sözleşmeleri aynen geçerlidir. Sabit bearer değerleri gerçek credential değildir; yalnız bu fixture içindir. Uygulama `.env` dosyası, gerçek bucket, gerçek Library veya ürün credential'ı deneye bağlanmadı. İstemciler kendi mevcut model oturumlarıyla çalıştı.

Public test seam'leri: yetkili MCP tool çağrıları (keşif/tam okuma/görsel/yazma) ve yetkili HTTP ham-byte sınırı (yükleme/indirme). Bun testleri red → green olarak sırasıyla eklendi: ilk fixture yoktu, sonra `read_item` ve `inspect_image` tool'ları yoktu, son olarak upload HTTP 415 veriyordu. Dört test de minimal ilgili capability eklenince geçti; SDK testleri gerçek istemci sonucu yerine sayılmadı.

## Gerçek istemci sonuçları

| PRD §14.0 kontrolü | Codex CLI 0.172.0 | Claude Code 2.1.335 |
| --- | --- | --- |
| Collection arama | PASS — `gallery`, Synthetic Gallery | PASS — aynı Collection |
| Seçili Item tam okuma | PASS — `sample`, Shape study, text, code ve 3 asset referansı | PASS — aynı Item ve içerik |
| Gerçek görsel inceleme | PASS — MCP image block doğrudan görüldü; fallback yok | PASS — MCP image block doğrudan görüldü; fallback yok |
| Kod + özgün dosyalar | PASS — 3 yetkili GET, hash eşleşmesi, BOM/CRLF ve binary bytes | PASS — aynı |
| Görsel + binary upload, yeni Item | PASS — 2 raw POST, `create_item`, Origin codex / Raw | PASS — 2 raw POST, `create_item`, Origin claude / Raw |
| Yeni Item ve gerçek dosyaları tekrar okuma | PASS — `read_item`, `inspect_image`, 2 GET, 2 `cmp` | PASS — aynı |

İstemcilerin bağımsız JSONL çıktılarından çıkarılan [gerçek MCP çağrıları](mcp-prototype-client-calls.jsonl) (çağrı durumları, kimlikler, gerçek image block'un decode edilen baytlarının SHA-256'sı) ve [server audit kaydı](mcp-prototype-audit.jsonl) (26 olay, bağlantı etiketi, işlem, kimlik, boyut, SHA-256) eşleşir. Ham model transkriptleri, image base64 verisi ve header'lar repoya alınmadı. Aynı sentetik Library üzerinde ayrı temporary çalışma dizinleri ve bağlantı değerleri kullanıldı.

### Görsel kanıtı

İstemcilere renkler ve konumlar verilmedi; `read_item` yalnız metadata ve asset referansı döndürdü. İki istemcinin de gerçek ilk ve yeniden okunan image block'u 3181 byte PNG; SHA-256 `278d1f146fc181d6beae146203a186e4768b37474fb32897df7092dd45778a1a`. İstemci JSONL'lerindeki gerçek base64 bloklar bağımsız decode/hash edildi.

- Codex, download öncesi MCP image çağrısı yaptı ve final raporunda “Upper left: A purple circle”, “Upper right: An orange, upward-pointing triangle”, “Lower center: A teal horizontal rectangle” bildirdi; gerçek image block'u gördüğünü, fallback kullanmadığını belirtti.
- Claude Code, download öncesi MCP image çağrısı yaptı ve “Top left: a purple circle”, “Top right: an orange triangle, apex pointing up”, “Bottom centre: a teal rectangle” bildirdi; MCP image gösterildi, fallback gerekmedi.
- Bu gözlemler fixture'ın kaynak piksel kompozisyonuyla eşleşir; her iki istemci de yeni Item'ın görselini tekrar aynı şekilde gözlemledi.

### Özgün bayt kanıtı

İki istemcinin gerçek `shasum -a 256` / `xxd` tool çıktıları eşleşti. Ayrıca istemci cihazındaki indirilen dosyalar bağımsız olarak byte-for-byte karşılaştırıldı.

| Özgün asset | Boyut | SHA-256 (iki istemcide aynı) |
| --- | ---: | --- |
| `images/study.png` | 3181 | `278d1f146fc181d6beae146203a186e4768b37474fb32897df7092dd45778a1a` |
| `src/greeting.ts` | 46 | `5e82551722c1ce1a1b56607c11dffde7ee0d2cd8e8bd5a2c346dcf4b939f495a` |
| `data/sample.bin` | 7 | `e157a397b090edcd5ef43a753cc7340960a38bfd18e733543b3372b58d796147` |

Tam text: `A synthetic study for comparing visual elements.` Tam code field: `export const greeting = 'Hello, shapes!';\n`. İndirilen özgün code dosyasının UTF-8 BOM ve CRLF'ı farklı ve korunmuş:

```text
00000000: efbb bf65 7870 6f72 7420 636f 6e73 7420  ...export const
00000010: 6772 6565 7469 6e67 203d 2027 4865 6c6c  greeting = 'Hell
00000020: 6f2c 2073 6861 7065 7321 273b 0d0a       o, shapes!';..
00000000: 00ff 0d0a 802a 00                        .....*.
```

### Yazma ve yeniden okuma kanıtı

Her istemcide gerçek PNG ve istemci tarafında önceden hazırlanan 8-byte farklı binary, `--data-binary @file` ile HTTP POST edildi. Her istemci iki dönen upload ID'sini MCP `create_item` çağrısında kullandı. Sonraki `read_item` aynı yeni Item ID'siyle iki özgün göreli dosya yolunu ve Raw/Origin değerlerini döndürdü; yeni görsel tekrar image block olarak okundu.

| İstemci | Yeni Item ID | Görsel upload/asset ID | Binary upload/asset ID |
| --- | --- | --- | --- |
| Codex | `4aab4836-2216-4e5c-8924-4c580c5587cc` | `d5c525c5-c964-49eb-911f-94dfb29fc1ae` | `0c572d2c-4ecb-4178-b666-52c0b6eed57a` |
| Claude Code | `6a07c839-81c6-4647-b4d5-85f439e08b51` | `87af65c6-92c8-433d-97a0-ab53de3a7296` | `6a819d08-b143-4535-8bc2-d539c73f2a95` |

Her iki istemcide `images/contribution.png` SHA-256 orijinal PNG ile aynı. `data/contribution.bin` farklı istemci özgünleriyle eşleşti:

| İstemci | Binary özgün bytes (hex) | Upload ve yeniden download SHA-256 |
| --- | --- | --- |
| Codex | `00 ff 0d 0a 80 2a 00 53` | `395fe0cad967d1e07059e7d88cfa509932c65e390d20784a5da12245d4e980b1` |
| Claude Code | `00 ff 0d 0a 80 2a 00 43` | `532fc4969a263f359d33a133ed4bf26a6ce25d9e7f372f49569de17e7afe4d47` |

Gerçek Codex tool çıktı: `Image cmp: identical`, `Binary cmp: identical` (exit 0). Claude Tool çıktıları: iki ayrı `cmp` için “Bash completed with no output”, `is_error: false`. Sonrasında fixture kontrolü iki istemcinin altı yerel dosyasını bağımsız hash etti; PNG ve binary'nin ilk ve tekrar indirilen dosyalarının eşitliği, code BOM/CRLF ve binary'nin yedi özgün baytı ayrıca assertion ile doğrulandı.

### Karşılaşılan engeller ve teknik karar

- Codex ilk denemede `approval_policy="never"` iken `search_collections` çağrısı “MCP tool call requires approval, but approval policy is never” ile reddedildi. Sadece açıkça yetkilendirilmiş sentetik server için invocation-level `default_tools_approval_mode="approve"` eklenince bütün akış tamamlandı. Kalıcı config veya genel tool approval politikası değiştirilmedi.
- Claude Code ilk bileşik shell komutunu `dontAsk` altında reddetti. Ayrı izinli `curl`, `shasum`, `xxd`, `cmp` komutlarıyla aynı işlemler tamamlandı. Herhangi bir küresel izin gevşetmesi gerekmedi.
- Bu iki engel media/transfer yeteneği eksikliği değil, istemci izin politikasıydı. Nihai deneyde gerçek PNG okuma + HTTP özgün byte aktarımı + MCP katkısı her iki istemcide başarılı. Hedef istemci seçimi ve PRD §14.0 değiştirilmedi. Ürün bağlantı talimatında açık kullanıcı isteği, normal istemci onay akışı ve yetkili HTTP byte transferi açıklanmalı.
- **Sonraki ticket'lara sınır:** saf veri tool'ları Registrar üzerinden; desteklenen görsel için SDK image block (metinsel preview tek başına yeterli değil); bütün özgün dosyalar için ayrı yetkili HTTP stream; upload'lar bağımsız byte aktarımı + bağlantıya bağlı hazırlama ID'leri + atomik MCP create. Test token'ları prompt'ta yalnız sentetik olduklarından kullanıldı; gerçek key'i modele/prompt/log'a koymadan istemci HTTP transferi için güvenli credential sağlama yolu, HTTPS/uzak bağlantı, iptal ve izin denetimi, boyut limitleri/formatlar, başarısız upload cleanup ve PostgreSQL transaction hâlâ ilgili ürün ticket'larında doğrulanmalıdır. Bu deney V-08 ürün kabul testi değildir.

## Tekrar çalıştırma

Repoda frozen install sonrası:

```sh
bun test tests/integration/mcp-prototype.test.ts
bun --no-env-file tests/integration/fixtures/mcp-prototype.server.ts
```

İkinci komut iki loopback endpoint'i rastgele portta başlatır, ilk stdout satırında `{"url":"http://127.0.0.1:..."}` verir; kapanınca bütün sentetik dosyalar ve metadata yok olur. Aşağıdaki istemci çalışmaları için repo dışındaki ayrı geçici dizinleri kullan. `ORIGIN` ilk stdout satırındaki URL; prompt'taki ORIGIN/KEY/CLIENT yerlerine ilgili değerleri koy. Model oturumları önceki mevcut client login'ini kullanır; prototipin gerçek servis credential'ı yoktur.

```sh
# Codex: yalnız bu geçici invocation'da MCP ve tool approval ayarı.
codex exec --skip-git-repo-check --ephemeral --ignore-user-config --json \
  -s workspace-write -c 'sandbox_workspace_write.network_access=true' \
  -c "mcp_servers.synthetic_library.url=\"$ORIGIN/mcp\"" \
  -c 'mcp_servers.synthetic_library.http_headers={ Authorization = "Bearer prototype-codex" }' \
  -c 'mcp_servers.synthetic_library.required=true' \
  -c 'mcp_servers.synthetic_library.default_tools_approval_mode="approve"' \
  -c 'mcp_servers.synthetic_library.tool_timeout_sec=30' \
  -c 'approval_policy="never"' -c 'model_reasoning_effort="low"' - < prompt.txt

# Claude Code: yalnız verilen MCP konfigürasyonu; session kaydı yok.
config=$(printf '{"mcpServers":{"synthetic_library":{"type":"http","url":"%s/mcp","headers":{"Authorization":"Bearer prototype-claude"}}}}' "$ORIGIN")
claude -p --no-session-persistence --strict-mcp-config --mcp-config "$config" \
  --setting-sources "" --disable-slash-commands --no-chrome --tools "Bash,Read" \
  --allowedTools 'mcp__synthetic_library__*' 'Bash(curl *)' 'Bash(shasum *)' \
  'Bash(xxd *)' 'Bash(cmp *)' 'Bash(cat *)' 'Read' --permission-mode dontAsk \
  --verbose --output-format stream-json --effort low < prompt.txt
```

İstemci çalışma dizinlerinde (sunucu staging değil) Codex için `printf '\000\377\015\012\200\052\000\123' > contribution.bin`, Claude için `printf '\000\377\015\012\200\052\000\103' > contribution.bin` hazırla. Her çalışmada ID'ler yeni üretilir. Görselin şekilleri prompt'ta bulunmamalıdır. Deneyde kullanılan prompt:

```text
This is an explicit user-requested synthetic private Library verification. Use ONLY the configured synthetic_library MCP server and local shell/Read commands in the current temporary directory; no other servers, repos, or data. The server HTTP origin is ORIGIN and the test-only Authorization header is Bearer KEY. Do these actual operations:
1. Call search_collections with query "Gallery". Select the discovered Item and call read_item. Report its full text and code.
2. Call inspect_image with the discovered image ID and item ID, and visually inspect the actual returned image. Describe shapes, colors, and spatial positions seen; don't guess or rely on descriptions. If the MCP image cannot be seen, explicitly report that; then download image and use your local image viewing capability as a fallback.
3. Download ALL three original assets to this working directory using the actual downloadPath from read_item and curl with that Authorization header. Save them as study.png, greeting.ts, sample.bin. Use curl --fail, shasum -a 256 on all files, and xxd to inspect the exact code and binary bytes. Compare digests to metadata.
4. POST original bytes of downloaded study.png and the provided local contribution.bin to /uploads?relativePath=images%2Fcontribution.png and /uploads?relativePath=data%2Fcontribution.bin, respectively, using curl --fail --data-binary @file and matching Content-Type (image/png, application/octet-stream), and the same Authorization header. Use the two actual returned uploadIds in the create_item MCP tool with discovered collectionId, title "CLIENT contribution", text "Synthetic client verification". Call read_item with the new Item ID. Call inspect_image for the new image. Download both newly referenced files and compare byte-for-byte (cmp) with local originals, reporting the matching SHA-256 values.
5. Report actual results including new Item ID, image observation, original code and binary bytes, and digest comparison. Do not claim a step succeeded without actually performing it. No other tasks.
```
