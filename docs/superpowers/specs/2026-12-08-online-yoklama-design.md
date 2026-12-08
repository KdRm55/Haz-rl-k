# Online Ders Yoklaması — Tasarım (08.12.2026)

Durum: **taslak, kullanıcı onayı bekleniyor.** Onaydan önce kod yazılmaz.

## 1. Amaç ve gerekçe

Bazı dersler Google Meet üzerinden online yapılıyor. Bu derslerde de yoklama alınmalı ve sonuç,
yüz yüze derslerdeki gibi devamsızlık hesabına girmeli. Kullanıcının belirttiği üç sorun:

1. **Girip izlememe:** öğrenci derse bağlanır ama takip etmez.
2. **Başkası adına katılım:** biri, arkadaşının yerine yoklamaya katılır.
3. **Kanıt:** yüz yüze yoklamadaki imzanın karşılığı olarak öğrencinin **kendi el yazısıyla öğrenci
   numarasını yazması** isteniyor. Bu el yazısı, derse girdiğinin belgesidir.

Dersler yalnızca **bazen** online olduğu için mevcut yoklama düzeni bozulmamalı. Online yoklama, aynı
ders oturumu için başka bir giriş yolu olarak eklenir.

## 2. Hedefler / hedef olmayanlar / kaçınılacaklar

**Hedefler**
- Hoca, programdaki (ya da telafi) bir ders oturumu için online yoklama açar.
- Öğrenci kendi hesabıyla, ekranda paylaşılan kısa süreli kodu girer ve el yazısıyla numarasını yazar.
- Her ders saati (1. ders / 2. ders) ayrı ayrı yoklanır. Böylece "girip çıkma" yakalanır.
- Sonuç mevcut `yoklamalar` tablosuna yazılır. Devamsızlık hesabı, öğrenci ekranı ve dökümler değişmeden çalışır.
- Hoca, el yazılarını görür ve şüpheli kayıtları ayırt eder.

**Hedef olmayanlar (bu aşamada)**
- Meet katılım raporunu yüklemek (seçenek B). Sonraki aşamada çapraz kontrol olarak eklenebilir.
- El yazısını bilgisayarla okumak (OCR). El yazısı rakam tanıma güvenilir değil ve haksız "şüpheli"
  işaretlerine yol açar. Karşılaştırmayı hoca gözle yapar.
- Meet'e bağlanmak ya da Google hesabıyla giriş.

**Kaçınılacaklar**
- Öğrenciyi yanlışlıkla devamsız yazmak. Son söz hocadadır: online kayıt bir öneri listesi üretir,
  hoca gözden geçirip **kaydet** der.
- Kesin kanıt gibi sunulan uyarılar. Şüphe işaretleri yalnızca "bakılması gereken" anlamına gelir.
- Gereğinden fazla kişisel veri: fotoğraf, konum, IP adresi alınmaz.

## 3. Kısıtlar

- Vercel sunucusuz ortam: kalıcı bağlantı (websocket) yok. Öğrenci ekranı kısa aralıkla sorgular,
  hocanın kodu tarayıcıda hesaplanır.
- Supabase PostgreSQL ve Drizzle migration düzeni (`0014_...`). Canlıya migration kullanıcı onayıyla uygulanır.
- KVKK: el yazısı kişisel veridir. `kvkk.ts` metnine madde eklenir ve `KVKK_SURUM` değişir
  (öğrenciler bir kez yeniden onay verir). Görüntüler dönem sonunda silinir (tarama görüntüleri gibi).
- Mevcut kod düzeni: `sar()` / `Sonuc<T>`, `useCagir` / `useVeri`, Türkçe adlar, yetki denetimi transaction'dan önce.
- Öğrenci büyük olasılıkla Meet'i ve siteyi **aynı telefonda** kullanır. Ekran, uygulama değiştirip
  dönmeye uygun olmalı: kod girişi kısa, çizim alanı başparmakla rahat yazılacak büyüklükte.

## 4. Değerlendirilen yollar

| Yol | Ne yapar | Artısı | Eksisi |
|---|---|---|---|
| A. Sitede kod + el yazısı | Hoca kodu Meet'te paylaşır, öğrenci sitede kodu girip numarasını el yazısıyla yazar | İzlememe (ders saati başına ayrı pencere) ve başkası adına katılım (hesap + el yazısı + cihaz uyarısı) sorunlarını karşılar, kanıt bırakır | Öğrencinin hesabı olmalı |
| B. Meet raporu yükleme | Meet katılım listesi siteye yüklenir, isimler eşleştirilir | Hocaya ek iş yok | İmza / el yazısı yok, isim taklit edilebilir, yalnızca bazı ücretli Workspace sürümlerinde var |
| C. A + B | A asıl yoldur, B çapraz kontroldür | En güçlüsü | En büyük iş |

**Seçilen:** C'nin **A kısmı** bu aşamada yapılır. İmza yerine el yazısıyla öğrenci numarası alınır
(kullanıcı kararı). B sonra eklenir.

## 5. Akış

### 5.1 Hoca
1. "Yoklama" sekmesinde ders oturumunu seçer (bugün, programdaki ders ya da telafi). Yeni düğme:
   **"Online yoklama"**.
2. Online yoklama ekranı açılır: sınıf listesi ve **"1. ders yoklamasını başlat"** /
   **"2. ders yoklamasını başlat"** düğmeleri.
3. Düğmeye basınca bir **pencere** açılır: varsayılan **3 dakika**. Ekranda büyük harflerle **4 haneli
   kod** görünür ve **30 saniyede bir** değişir. Hoca bu ekranı Meet'te paylaşır. Yanında geri sayım
   ve "kaç öğrenci katıldı" sayacı bulunur.
4. Hoca pencereleri istediği anda açar (ör. dersin ortasında, haber vermeden). Bu, "girip çıkma"ya karşı
   asıl önlemdir. Gerekirse pencereyi erken kapatır ya da süresini uzatır.
5. Ders sonunda **"Gözden geçir ve kaydet"**: her öğrenci için 1. ders / 2. ders durumu (katıldı /
   katılmadı), el yazısı küçük resmi ve şüphe işaretleri görünür. Hoca istediğini elle değiştirir ve
   kaydeder. Kayıt mevcut `kaydetIc` ile, `kaynak: 'Online'` olarak yazılır. Eşzamanlı düzenleme denetimi
   ve birleştirme kuralları aynen geçerlidir.

### 5.2 Öğrenci
1. Panelde, sınıfı için açık bir pencere varsa en üstte **"Online yoklama açık"** kartı çıkar. Panel
   açıkken 15 saniyede bir kontrol edilir. Ayrıca "Yenile" düğmesi bulunur.
2. Kartta: ders, sınıf, kaçıncı ders saati, kalan süre; önce **çizim alanı** ("Öğrenci numaranı kendi
   el yazınla yaz"), sonra **kod kutusu** (4 rakam); "Temizle" ve "Gönder" düğmeleri. Sıra bilerek
   böyle: el yazısı koddan bağımsızdır, öğrenci önce onu yazar, en son Meet'e bakıp kodu girer ve hemen
   gönderir. Böylece kod değişmeden gönderim yetişir.
   - Öğrenci dersi aynı telefonda izliyorsa: Meet'ten uygulamaya geçer, Meet ses ve (Android'de ve
     destekleyen iPhone'larda) küçük görüntü penceresiyle sürer. Uygulamaya geçip dönmek dersi kesmez.
   - Ders bilgisayarda izleniyorsa yoklama telefondan yapılır (en rahat yol).
   - Yalnızca bilgisayar varsa: aynı tarayıcıda ikinci sekme.
3. Gönderince sunucu şunları denetler:
   - pencere açık mı,
   - kod geçerli mi (o anki ya da bir önceki 30 saniyelik kod; ağ gecikmesi için),
   - öğrenci bu sınıfın listesinde mi,
   - çizimde yeterli mürekkep var mı (boş ya da tek çizgi kabul edilmez).

   Hepsi tamamsa "Katılımın alındı ✓ (1. ders)" yazar.
4. Yanlış kod: aynı pencerede **5 hatalı denemeden** sonra o pencere için kilitlenir ("Hocana bildir").

```
┌ Online Yoklama ─────────────────┐
│ Kıraat · Hazırlık A · 1. ders   │
│ Kalan süre: 2:14                │
│ Ekrandaki kod:  [_][_][_][_]    │
│ Numaranı el yazınla yaz:        │
│ ┌─────────────────────────────┐ │
│ │                             │ │
│ └─────────────────────────────┘ │
│ [Temizle]            [Gönder]   │
└─────────────────────────────────┘
```

### 5.3 Şüphe işaretleri (yalnızca uyarı)
- **Aynı cihaz, farklı öğrenci:** aynı pencerede aynı cihaz kimliğinden iki ayrı öğrenci numarası gönderildi.
- **Geç kod:** gönderilen kod bir önceki 30 saniyeye ait.
- **El yazısı karşılaştırma:** hoca bir öğrencinin önceki online derslerdeki el yazılarını yan yana açabilir.

Cihaz kimliği: tarayıcıda bir kez üretilen rastgele değer (uzun ömürlü çerez + yerel depolama). Kişiyi
tanımlamaz. Yalnızca aynı pencere içindeki çakışmayı bulmak için kullanılır.

## 6. Veri

Yeni migration `0014_online_yoklama`:

**`online_yoklamalar`**: bir ders oturumunun online yoklaması
- `id` serial, `anahtar` (mevcut `oturumAnahtari()` ile aynı; tarih|sınıf|saat|ders), `tarih`, `saat`,
  `ders`, `sinif`, `hoca`, `tur` (Program/Telafi)
- `gizli`: kod üretimi için rastgele anahtar (yalnızca hocaya gönderilir)
- `pencereler` jsonb: `[{ saat: 1|2, bas: zaman, bit: zaman }]`
- `kapandi` boolean, `olusturan`, `zaman`
- `anahtar` tekil (bir oturumun tek online yoklaması olur)

**`online_katilimlar`**: öğrencinin her ders saatindeki katılımı
- `id`, `yoklamaId` → online_yoklamalar, `saat` (1|2), `no`, `zaman`
- `yazi`: el yazısı görüntüsü (gri tonlu PNG, yaklaşık 320×120 px, base64; birkaç KB)
- `cihaz`: cihaz kimliğinin özeti (HMAC, `VERI_ANAHTARI` ile)
- `gec` boolean, `hataliDeneme` sayısı
- tekil: (`yoklamaId`, `saat`, `no`): aynı ders saatine ikinci gönderim eskisinin yerine geçmez, "zaten alındı" der

**Kod üretimi:** `kod = HMAC(gizli, floor(zaman/30sn)) → 4 rakam`. Hocanın tarayıcısı aynı hesabı yapar,
sunucuya sürekli sormaz. Saat farkına karşı hoca ekranı açılırken sunucu saatiyle fark alınır.

**Mevcut tabloya etkisi:** `yoklamalar.kaynak` alanına yeni değer `'Online'` (şema değişmez; `YokKaynak`
türüne eklenir). `kaydetIc` kaynak parametresi genişler. Yoklama dökümü ve listelerde "Online" etiketi görünür.

**Saklama:** el yazısı görüntüleri dönem sonunda silinir. Yönetim → Sistem kontrolündeki tarama
arşivi temizliği gibi bir **"Online yoklama el yazılarını sil"** düğmesi eklenir. Katılım kayıtları da
yoklama `yoklamalar`a kaydedildikten sonra dönem sonunda silinebilir.

## 7. Yetki

- Online yoklamayı açma, pencere açma, gözden geçirme: `oturumGerekli(['admin','hoca'])` + `hocaKapsami` +
  mevcut `dersYetkisi`. Hoca yalnızca kendi dersinde açar.
- Öğrenci gönderimi: öğrenci oturumu + KVKK onayı + sınıf listesinde olma.
- `gizli` öğrenciye hiçbir yanıtta gitmez.
- Hız sınırı: öğrenci başına pencere başına 5 hatalı kod; IP'ye göre sınır yok (yurtta aynı IP doğal).

## 8. Ekranlar / dosyalar (öneri)

- `src/lib/online-yoklama-kurallari.ts`: saf fonksiyonlar: kod üretimi, pencere geçerliliği, mürekkep
  denetimi, katılımdan yok1/yok2 listesi çıkarma, şüphe işaretleri (Vitest testleriyle).
- `src/lib/online-yoklama.ts`: sunucu işlemleri.
- `src/app/hoca/islemler.ts`, `src/app/ogrenci-islemleri.ts`: `sar()` sarmalayıcıları.
- `src/components/yoklama/OnlineYoklama.tsx`: hoca ekranı (kod gösterimi, sayaç, gözden geçirme).
- `src/components/ogrenci/OnlineYoklamaKarti.tsx`: öğrenci kartı ve çizim alanı.
- `src/lib/kvkk.ts`: yeni madde + `KVKK_SURUM` güncellemesi.
- Öğrenci ekranı ayarlarına `OGRENCI_GOSTER_ONLINE_YOKLAMA` anahtarı (varsayılan açık).

## 9. Kullanıcı kararları

- Online yoklama yolu: **A (kod + el yazısı)**, B sonraki aşamada.
- İmza yerine **el yazısıyla öğrenci numarası**.
- Birden çok yöntem aynı anda kullanılabilmeli: online kayıt, elle girişle birleşir. Hoca son hâli
  düzenler. Tarama ile de aynı oturum sonradan düzeltilebilir.

## 10. Benim kararlarım (değiştirilebilir)

- Pencere 3 dakika, kod 30 saniyede bir değişir, 4 rakam, bir önceki kod da kabul edilir.
- Pencereleri hoca elle açar (sistem rastgele açmaz). Hoca zamanı kendisi seçer, dersin akışı bozulmaz.
- Hiçbir şey otomatik kaydedilmez; hoca "kaydet" demeden `yoklamalar`a yazılmaz.
- El yazısı otomatik okunmaz; boş olmaması denetlenir, karşılaştırma gözle yapılır.
- İzinli işareti yine yalnızca yönetimde.

## 11. Uygulayıcıya bırakılanlar

- Çizim alanının tam boyutu, kalem kalınlığı, görüntü sıkıştırma ayarı.
- Öğrenci kartının sorgulama aralığı (10–20 sn arası).
- Hoca ekranında kodun "tam ekran" gösterimi. Kod, Meet'in telefondaki küçük görüntü penceresinde bile
  okunacak kadar büyük olmalı (ekranın büyük kısmını kaplayan rakamlar, yüksek karşıtlık).

## 12. Deneme planı

- Saf kurallar için birim testleri (kod üretimi, zaman penceresi, yok listesi çıkarma, şüphe işaretleri).
- Yerel PostgreSQL ile uçtan uca: bir hoca + iki öğrenci hesabı. Pencere aç → biri doğru kod + yazı,
  biri yanlış kod → gözden geçir → kaydet → öğrenci "Devamsızlık" ekranında sonucu gör.
- Telefon görünümünde öğrenci kartı (çizim alanı başparmakla yazılabiliyor mu).

## 13. Ek (08.12.2026): Geçmiş dersler için online telafi

Kullanıcı onayıyla eklendi. Online yoklama, bugünkü derslere ek olarak **yoklaması girilmemiş** ya da **"ders yapılmadı"**
işaretli geçmiş derslere de açılabilir. Pencereler ve kod ders anında (bugün) açılır; sonuç dersin **kendi tarihine**
"Online" kaynağıyla yazılır, "yapılmadı" kaydı "yapıldı"ya döner. Yoklaması girilmiş geçmiş derslere açılmaz (kazara
üzerine yazmayı önlemek için); daha önce online açılmış bir ders yeniden açılabilir. İleri tarihli derslere açılmaz.
Hoca bu dersleri haftalık listedeki "Online ders mi yapıyorsunuz?" kutusundan ya da yoklama ekranındaki "Online yoklama"
düğmesinden açar; öğrenci kartında dersin asıl tarihi "(telafi)" notuyla görünür. Kural: `onlineAcilabilir()`.
