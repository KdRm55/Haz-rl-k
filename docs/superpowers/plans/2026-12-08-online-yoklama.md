# Online Ders Yoklaması — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Meet'le yapılan derslerde hoca kısa süreli kod paylaşır. Öğrenci kendi hesabıyla kodu girip
el yazısıyla numarasını yazar. Hoca gözden geçirip sonucu mevcut yoklamaya `kaynak: 'Online'` olarak kaydeder.

**Architecture:** Saf kurallar `online-yoklama-kurallari.ts` içinde, Vitest ile sınanır. İki yeni tablo
(`online_yoklamalar`, `online_katilimlar`) eklenir. Sunucu işlemleri `online-yoklama.ts` içindedir ve
`yoklamalar`a yazmak için `yoklama.ts`'teki `kaydetIc` çekirdeğini kullanır. Hoca ekranında yeni
`OnlineYoklama` bileşeni, öğrenci panelinde `OnlineYoklamaKarti` bulunur. Kod, sunucuyla aynı HMAC
hesabıyla hocanın tarayıcısında üretilir. Öğrenci kartı 15 sn'de bir sorgular.

**Tech Stack:** Next.js 16 Server Actions, Drizzle + pg, node:crypto HMAC, Vitest, React 19 (canvas).

**Spec:** `docs/superpowers/specs/2026-12-08-online-yoklama-design.md`

## Global Constraints

- Kod: 4 rakam, 30 sn'de bir değişir, o anki ve bir önceki dilimin kodu kabul edilir.
- Pencere süresi varsayılan 3 dk, ders saati başına (1 | 2) bir pencere. Uzatma ve erken kapatma var.
- Pencere başına öğrenci başına en çok 5 hatalı kod; sonra o pencere için kilit.
- Hiçbir şey kendiliğinden `yoklamalar`a yazılmaz; yalnızca hocanın "Kaydet"i yazar.
- `gizli` hiçbir öğrenci yanıtında yer almaz.
- Türkçe adlandırma; sunucu işlemleri `sar()` ile `Sonuc<T>`; öğrenci işlemleri `ogrenci-islemleri.ts` düzeninde (YetkiHatasi → "Oturumun kapanmış…").
- Yetki denetimi transaction'dan önce; transaction içinde yalnızca `tx`.
- Yeni CSS sınıflarında `.secili` kullanılmaz.
- **Commit / push yalnızca kullanıcı "commit ve push" dediğinde.** Aşağıdaki "Commit" adımları yerel değişikliği hazırlar; kullanıcı izin verene kadar `git commit` çalıştırılmaz.
- Canlı veritabanına migration yalnızca kullanıcının "Sen uygula" onayıyla. Sıra: önce migrate, sonra push.
- **Tasarımdan sapma (benim kararım):** El yazısı PNG yerine **çizgi koordinatları** (JSON) olarak saklanır ve hoca ekranında SVG ile çizilir. Daha küçük, sunucuda mürekkep denetimi yapılabilir, görüntü çözmek gerekmez.

## Review Focus

1. **Saat farkı:** hocanın bilgisayar saati birkaç dakika geri/ileri. Hoca ekranı sunucu saatine göre kod üretmeli (Task 4, `sunucuZamani` farkı; test: `kodUret` farklı `simdi` değerleriyle).
2. **Pencere bitişinde gönderim:** öğrenci son saniyede gönderir, istek pencere kapandıktan 1–2 sn sonra ulaşır. 5 sn tolerans ile kabul edilmeli (Task 1 testi `pencereAcik` sınırı).
3. **Hiç açılmamış ders saati:** hoca yalnızca 1. ders penceresini açtı. 2. ders için kimse yok yazılmamalı, gözden geçirmede uyarı çıkmalı (Task 1 `yokListeleri` testi).
4. **Sınıf değiştirmiş / listede olmayan öğrenci:** başka sınıfın öğrencisi kodu bilse de kabul edilmemeli (Task 3 testi).
5. **Aynı öğrencinin ikinci gönderimi:** ağ hatasında "Gönder"e iki kez basılır. İkincisi hata değil "zaten alındı" dönmeli ve kayıt değişmemeli (Task 3 testi).

---

### Task 1: Saf kurallar

**Files:**
- Create: `src/lib/online-yoklama-kurallari.ts`
- Test: `tests/online-yoklama.test.ts`

**Interfaces:**
- Produces:
  - `KOD_DILIM_SN = 30`, `PENCERE_DK = 3`, `HATA_SINIR = 5`, `TOLERANS_SN = 5`
  - `type Pencere = { saat: 1 | 2; bas: number; bit: number }` (ms epoch)
  - `type Cizgi = [number, number][]` (0–1000 arası tamsayı koordinat); `type Yazi = Cizgi[]`
  - `kodUret(gizli: string, simdi: number): string`: `HMAC-SHA256(gizli, String(floor(simdi/1000/30)))` → ilk 4 baytın uint32'si mod 10000, 4 haneye sıfırla doldurulur. Sunucu `node:crypto`, tarayıcı Web Crypto kullandığı için **iki uygulama** yazılır: `kodUret` (sunucu, senkron) ve `kodUretTarayici(gizli: string, simdi: number): Promise<string>` (`crypto.subtle`). Test ikisinin aynı sonucu verdiğini doğrular.
  - `kodGecerli(gizli: string, kod: string, simdi: number): { gecerli: boolean; gec: boolean }`: o anki dilim → `{true,false}`, bir önceki → `{true,true}`.
  - `acikPencere(pencereler: Pencere[], simdi: number): Pencere | null`: `bas <= simdi <= bit + TOLERANS_SN*1000`.
  - `yaziDenetle(y: unknown): Yazi`: biçim ve sınırlar; en az 2 çizgi **ya da** toplam uzunluk ≥ 600 birim; en çok 60 çizgi, 4000 nokta. Aksi hâlde `KullaniciHatasi('Numaranı el yazınla yaz…')`.
  - `yokListeleri(liste: string[], katilanlar: { no: string; saat: 1 | 2 }[], acilanSaatler: (1 | 2)[]): { yok1: string[]; yok2: string[]; uyarilar: string[] }`
  - `supheler(k: { no: string; saat: 1 | 2; cihaz: string; gec: boolean }[]): Record<string, string[]>` (anahtar `no`; "Aynı cihazdan başka öğrenci: 123" / "Geç kod")

- [ ] **Step 1: Testleri yaz** (`tests/online-yoklama.test.ts`)
  - `kodUret('s', 0) === kodUret('s', 29_999)`; `kodUret('s', 30_000)` farklı olabilir; hep `/^\d{4}$/`.
  - `await kodUretTarayici('s', t) === kodUret('s', t)` (t = 1_796_000_000_000).
  - `kodGecerli`: o anki → `{gecerli:true,gec:false}`; 30 sn önceki kod → `{true,true}`; 60 sn önceki → `{false,…}`.
  - `acikPencere([{saat:1,bas:1000,bit:2000}], 2000+4999)` → pencere; `2000+5001` → null; `999` → null.
  - `yaziDenetle([])` hata; tek kısa çizgi hata; 3 çizgi geçer; 61 çizgi hata; koordinat 1001 hata.
  - `yokListeleri(['1','2','3'], [{no:'1',saat:1},{no:'2',saat:1},{no:'1',saat:2}], [1,2])` → `yok1:['3'], yok2:['2','3']`.
  - `yokListeleri(['1','2'], [{no:'1',saat:1}], [1])` → `yok1:['2'], yok2:[]`, `uyarilar` "2. ders için yoklama açılmadı" içerir.
  - `supheler`: aynı `cihaz` + aynı `saat` iki numara → ikisine de işaret; farklı saatlerde aynı cihaz → işaret yok; `gec:true` → "Geç kod".
- [ ] **Step 2:** `npx vitest run tests/online-yoklama.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** Fonksiyonları yaz.
- [ ] **Step 4:** Aynı komut → PASS; `npm test` → tüm testler geçer.
- [ ] **Step 5: Commit (kullanıcı izniyle)**

### Task 2: Şema ve migration

**Files:**
- Modify: `src/db/schema.ts` (Yoklama bölümünün sonuna)
- Modify: `src/lib/yoklama-kurallari.ts:15` → `YokKaynak = 'Manuel' | 'Tarama' | 'Karma' | 'Online'`
- Modify: `src/lib/yedek-kurallari.ts:15` → listeye `s.onlineYoklamalar, s.onlineKatilimlar`
- Create: `drizzle/0014_online_yoklama.sql` (+ meta), `npx drizzle-kit generate --name online_yoklama` ile

**Interfaces:**
- Produces:
  - `onlineYoklamalar`: `id serial pk`, `anahtar text unique notNull`, `tarih`, `saat`, `ders`, `sinif`, `hoca`, `tur` (default 'Program'), `gizli text notNull`, `pencereler jsonb $type<Pencere[]> default []`, `kapandi boolean default false`, `olusturan text`, `zaman timestamptz defaultNow`. `.enableRLS()`, index `tarih`.
  - `onlineKatilimlar`: `id serial pk`, `yoklamaId integer notNull → onlineYoklamalar.id on delete cascade`, `saat integer notNull`, `no text notNull`, `zaman timestamptz defaultNow`, `yazi jsonb $type<Yazi> notNull`, `cihaz text notNull default ''`, `gec boolean default false`. Tekil `(yoklamaId, saat, no)`. `.enableRLS()`.
  - `onlineHatalar`: `(yoklamaId, saat, no)` pk, `sayi integer default 0` (hatalı kod sayacı).

- [ ] **Step 1:** Tabloları ekle, migration üret. `drizzle/meta/_journal.json`'da `0013`'ün `when` değerine dokunulmadığını doğrula (`1796476831461`).
- [ ] **Step 2:** Yerel PostgreSQL'e (port 54329, `DOTENV_CONFIG_PATH=.env.local`) `npm run db:migrate` → hatasız.
- [ ] **Step 3:** `npx tsc --noEmit` ve `npm test` → geçer (yedek testleri yeni tabloları tanır).
- [ ] **Step 4: Commit (kullanıcı izniyle)**

### Task 3: Sunucu işlemleri

**Files:**
- Create: `src/lib/online-yoklama.ts` (`'server-only'`)
- Modify: `src/lib/yoklama.ts`: `kaydetIc` kaynak tipi `'Manuel' | 'Tarama' | 'Online'`; yeni dışa açık `onlineYoklamaYaz(ot: Oturum, p: KayitGirdisi)` (`aktifSiniflar`+`program` alıp `kaydetIc(ot, p, 'Online', true, …)` çağırır). Ayrıca `dersYetkisi`'ni dışa aç (`export`).
- Modify: `src/app/hoca/islemler.ts`, `src/app/ogrenci-islemleri.ts`
- Test: `tests/online-yoklama.test.ts` (saf kısımlar) + Task 7'deki uçtan uca deneme

**Interfaces:**
- Consumes: Task 1 kuralları, Task 2 tabloları, `oturumGerekli`, `hocaKapsami`, `dersYetkisi`, `aktifSiniflar`, `program`, `islemKaydet`, `tc-ozeti.ts`'teki HMAC yardımcısı (yoksa aynı `VERI_ANAHTARI` ile yeni `cihazOzeti(ham: string): string`).
- Produces (hoca, `oturumGerekli(['admin','hoca'])` + `hocaKapsami` + `dersYetkisi`):
  - `onlineAc(o: OturumGirdisi): Promise<OnlineDurum>`: oturum için kayıt yoksa oluşturur (`gizli` = 32 bayt hex), varsa döndürür. Bugünden başka tarihte açılamaz.
  - `type OnlineDurum = { id: number; gizli: string; sunucuZamani: number; pencereler: Pencere[]; kapandi: boolean; katilan: { 1: number; 2: number }; liste: OgrenciSatiri[] }`
  - `pencereBaslat(id: number, saat: 1 | 2, dakika?: number): Promise<OnlineDurum>`: o saat için pencereyi (yeniden) `simdi..simdi+dakika` yapar; aynı anda yalnızca bir açık pencere.
  - `pencereKapat(id: number): Promise<OnlineDurum>`: açık pencerenin `bit`'ini şimdiye çeker.
  - `onlineDurum(id: number): Promise<OnlineDurum>`: sayaç için.
  - `onlineGozden(id: number): Promise<{ satirlar: { no: string; adi: string; soyadi: string; s1: boolean; s2: boolean; yazi1?: Yazi; yazi2?: Yazi; supheler: string[] }[]; uyarilar: string[]; yok1: string[]; yok2: string[]; mevcutSurum: number }>`
  - `onlineKaydet(id: number, p: { yok1: string[]; yok2: string[]; oncekiSurum: number }): Promise<…kaydetIc sonucu>`: `onlineYoklamaYaz` ile yazar, `kapandi = true`.
  - `onlineYaziGecmisi(no: string): Promise<{ tarih: string; ders: string; saat: 1 | 2; yazi: Yazi }[]>`: son 10 kayıt.
  - `onlineYazilariSil(): Promise<{ silinen: number }>`: yalnızca admin; bütün `online_katilimlar` ve `online_yoklamalar`.
- Produces (öğrenci; `oturumGerekli(['ogrenci'])`, `kvkkOnayli` ve `!sifreDegistirmeli` değilse `YetkiHatasi`):
  - `ogrenciOnlinePencere(): Promise<null | { id: number; ders: string; sinif: string; saat: 1 | 2; kalanSn: number; alindi: boolean; kilitli: boolean }>`: öğrencinin `aktifSiniflar` içindeki sınıfı için bugünkü açık pencere.
  - `ogrenciOnlineKatil(p: { id: number; kod: string; yazi: unknown }): Promise<{ ok: true; mesaj: string } | { ok: false; mesaj: string }>`: sıra: pencere açık mı → listede mi → zaten alındı mı (ok:true, "zaten alındı") → kilitli mi → kod (hatalıysa sayaç++, "Kod yanlış, N hakkın kaldı") → `yaziDenetle` → kayıt. Cihaz: `hz_cihaz` çerezi yoksa 16 bayt rastgele üretip `httpOnly, sameSite lax, 1 yıl` yazar; `cihaz = cihazOzeti(cerez)`.
- Sarmalayıcılar: `hoca/islemler.ts`'e `onlineAcIslemi`, `pencereBaslatIslemi`, `pencereKapatIslemi`, `onlineDurumIslemi`, `onlineGozdenIslemi`, `onlineKaydetIslemi`, `onlineYaziGecmisiIslemi` (`sar()`); `yonetim/islemler.ts`'e `onlineYazilariSilIslemi`; `ogrenci-islemleri.ts`'e `onlinePencereIslemi`, `onlineKatilIslemi` (dosyadaki try/catch düzeniyle).

- [ ] **Step 1:** `onlineYoklamaYaz` ve `dersYetkisi` dışa açılımı; `npx tsc --noEmit` geçer.
- [ ] **Step 2:** Hoca işlemlerini yaz.
- [ ] **Step 3:** Öğrenci işlemlerini yaz; Review Focus 4 ve 5 burada uygulanır.
- [ ] **Step 4:** Sarmalayıcılar; `npm run lint` ve `npm test` geçer.
- [ ] **Step 5: Commit (kullanıcı izniyle)**

### Task 4: Hoca ekranı

**Files:**
- Create: `src/components/yoklama/OnlineYoklama.tsx`
- Create: `src/components/yoklama/YaziGorunumu.tsx` (`Yazi` → `<svg viewBox="0 0 1000 375">` polyline; hoca ve gözden geçirme ortak)
- Modify: `src/components/yoklama/YoklamaHoca.tsx` (oturum seçiliyken ve tarih bugünse **"Online yoklama"** düğmesi; açınca `OnlineYoklama` gösterilir, "Geri" ile döner)
- Modify: `src/components/yoklama/stil.ts` (`YOKLAMA_HOCA_CSS` backtick şablonuna `.oy-…` sınıfları)

**Interfaces:**
- Consumes: Task 3 hoca işlemleri, Task 1 `kodUretTarayici`, `acikPencere`.
- Bileşen: `OnlineYoklama({ oturum, onKaydedildi, onGeri }: { oturum: OturumGirdisi; onKaydedildi: () => void; onGeri: () => void })`

Davranış:
- Açılınca `onlineAcIslemi`. `fark = sunucuZamani - Date.now()`; kod her 1 sn'de `kodUretTarayici(gizli, Date.now()+fark)` ile güncellenir (Review Focus 1).
- Düğmeler: "1. ders yoklamasını başlat", "2. ders yoklamasını başlat", açıkken "+1 dk", "Kapat".
- Açık pencerede **tam ekran kod görünümü** (`.oy-kod`: rakamlar ekran genişliğinin ~%25'i, yüksek karşıtlık, altında küçük geri sayım ve "Katılan: N"). `onlineDurumIslemi` 5 sn'de bir.
- "Gözden geçir ve kaydet": tablo (No, Ad Soyad, 1. ders ☑, 2. ders ☑, el yazısı küçük resimleri, şüphe rozetleri), satırdaki "Önceki yazıları" `onlineYaziGecmisiIslemi` ile yan yana gösterir. İşaretler değiştirilebilir. Uyarılar üstte. "Kaydet" → `onlineKaydetIslemi`.

- [ ] **Step 1:** Bileşenleri yaz.
- [ ] **Step 2:** `npm run build` (güvenlik uyarısında bir kez daha) → hatasız.
- [ ] **Step 3: Commit (kullanıcı izniyle)**

### Task 5: Öğrenci kartı

**Files:**
- Create: `src/components/ogrenci/OnlineYoklamaKarti.tsx`
- Modify: `src/components/ogrenci/OgrenciPaneli.tsx` (menünün üstünde kart; `gorunum` anahtarı kapalıysa gösterilmez)
- Modify: `src/lib/ayar-tanimlari.ts` (yeni satır `{ ad: 'online', anahtar: 'OGRENCI_GOSTER_ONLINE_YOKLAMA', baslik: 'Online yoklama', aciklama: 'Online derste hocanın açtığı yoklama kartı (kod + el yazısıyla öğrenci numarası).' }`; varsayılan açık)
- Modify: `src/app/ogrenci.css` (`.oyk-…` sınıfları)

Davranış:
- `onlinePencereIslemi` açılışta, 15 sn'de bir ve sekme görünür olunca (`visibilitychange`) çağrılır; `null` ise kart yok.
- Sıra: başlık (ders · sınıf · N. ders · kalan süre) → **çizim alanı** (canvas, `touch-action: none`, pointer olayları, 1000×375 koordinata ölçekleme, "Temizle") → **kod kutusu** (`inputMode="numeric"`, 4 hane) → "Gönder".
- Gönderim sonrası: başarıda "Katılımın alındı ✓ (N. ders)" ve kart kilitlenir; hatada mesaj, çizim korunur.
- `alindi` ise yalnızca onay satırı; `kilitli` ise "Çok fazla hatalı kod. Hocana bildir."

- [ ] **Step 1:** Kart ve panel bağlantısı.
- [ ] **Step 2:** `npm run build` → hatasız.
- [ ] **Step 3: Commit (kullanıcı izniyle)**

### Task 6: KVKK ve temizlik

**Files:**
- Modify: `src/lib/kvkk.ts`: işlenen veriler listesine "Online derslerde yoklama için ekrana el yazısıyla yazdığın öğrenci numarası ve cihazına özgü, seni tanımlamayan bir kimlik (dönem sonunda silinir)." `KVKK_SURUM = '2026-12-08'`.
- Modify: `src/components/yonetim/YoklamaSekmesi.tsx`: tarama arşivi silme düğmesinin yanına "Online yoklama el yazılarını sil" (onay penceresiyle, `onlineYazilariSilIslemi`).

- [ ] **Step 1:** Değişiklikler; `npm test` geçer (KVKK sürümüne bağlı test varsa güncellenir).
- [ ] **Step 2: Commit (kullanıcı izniyle)**

### Task 7: Uçtan uca deneme (yerel)

- [ ] **Step 1:** Yerel PostgreSQL 16 (scratchpad, port 54329, `-A trust`), `.env.local`, migrate, yerel tohum (1 hoca, aynı sınıftan 2 öğrenci, başka sınıftan 1 öğrenci).
- [ ] **Step 2:** `npm run build` → preview "hazirlik" (3100).
- [ ] **Step 3:** Hoca: bugünkü oturum → Online yoklama → 1. ders penceresi. Öğrenci A (telefon görünümü 375 px): yazı + doğru kod → "alındı". Öğrenci B: yanlış kod ×5 → kilit. Başka sınıftan öğrenci: kart görünmez / reddedilir. A ikinci kez gönderir → "zaten alındı".
- [ ] **Step 4:** Hoca: 2. ders penceresini açmadan gözden geçir → uyarı, `yok2` boş. Kaydet → yoklama listesinde kaynak "Online", öğrenci B'nin "Devamsızlık" ekranında 1 saat.
- [ ] **Step 5:** Bilgisayar saatini taklit: hoca ekranında `fark` ile üretilen kod sunucunun kabul ettiği kodla aynı (konsoldan `Date.now` kaydırarak).
- [ ] **Step 6:** Temizlik: sunucuları durdur, `.env.local` ve `.next` sil.
- [ ] **Step 7:** Kullanıcıya rapor; canlı migration için "Sen uygula" onayı iste, sonra "commit ve push" iznini bekle.
