/**
 * Online ders yoklaması kuralları (saf, test edilebilir; sunucuda ve tarayıcıda çalışır).
 * - Hoca bir ders saati (1 | 2) için kısa bir pencere açar; ekranında 30 sn'de bir değişen 4 haneli kod görünür.
 * - Kod, oturumun gizli anahtarıyla HMAC-SHA256'dan türetilir (Web Crypto: hocanın tarayıcısı ve sunucu aynı hesabı yapar).
 * - Öğrenci kodu ve el yazısıyla öğrenci numarasını gönderir; el yazısı çizgi koordinatları olarak (0–1000) saklanır.
 */
import { KullaniciHatasi } from './hata';
import { noListesi } from './yoklama-kurallari';

export const KOD_DILIM_SN = 30;
export const PENCERE_DK = 3;
export const HATA_SINIR = 5;
export const TOLERANS_SN = 5;
export const YAZI_EN = 1000, YAZI_BOY = 375;

export type Saat = 1 | 2;
export type Pencere = { saat: Saat; bas: number; bit: number };   // ms (epoch)
export type Cizgi = [number, number][];
export type Yazi = Cizgi[];

const dilim = (simdi: number) => Math.floor(simdi / 1000 / KOD_DILIM_SN);

async function dilimKodu(gizli: string, d: number) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(gizli), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const imza = new DataView(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(String(d))));
  return String(imza.getUint32(0) % 10000).padStart(4, '0');
}

/** Verilen andaki kod. */
export const kodUret = (gizli: string, simdi: number) => dilimKodu(gizli, dilim(simdi));

/** O anki dilimin kodu geçerli; bir önceki dilimin kodu da kabul edilir ("geç"). */
export async function kodGecerli(gizli: string, kod: string, simdi: number) {
  const k = String(kod ?? '').trim();
  if (!/^\d{4}$/.test(k)) return { gecerli: false, gec: false };
  const d = dilim(simdi);
  if (k === await dilimKodu(gizli, d)) return { gecerli: true, gec: false };
  if (k === await dilimKodu(gizli, d - 1)) return { gecerli: true, gec: true };
  return { gecerli: false, gec: false };
}

/** Şu an açık pencere; yoksa bitişinin üzerinden kısa tolerans geçmemiş olanı (en son açılan önce). */
export function acikPencere(pencereler: Pencere[], simdi: number): Pencere | null {
  const sirali = [...pencereler].sort((a, b) => b.bas - a.bas);
  return sirali.find(p => p.bas <= simdi && simdi <= p.bit)
    ?? sirali.find(p => p.bas <= simdi && simdi <= p.bit + TOLERANS_SN * 1000) ?? null;
}

/** Hoca ekranı için: tolerans olmadan şu an açık pencere. */
export const suAnAcik = (pencereler: Pencere[], simdi: number) => pencereler.find(p => p.bas <= simdi && simdi <= p.bit) ?? null;

/** El yazısını denetler: biçim, sınırlar ve yeterli mürekkep. */
export function yaziDenetle(y: unknown): Yazi {
  const hata = () => new KullaniciHatasi('Numaranı kutuya kendi el yazınla yaz, sonra tekrar gönder.');
  if (!Array.isArray(y) || !y.length || y.length > 60) throw hata();
  let nokta = 0, uzunluk = 0;
  const out: Yazi = y.map(c => {
    if (!Array.isArray(c) || !c.length) throw hata();
    return c.map((n, i) => {
      if (!Array.isArray(n) || n.length !== 2) throw hata();
      const x = Math.round(Number(n[0])), yy = Math.round(Number(n[1]));
      if (!Number.isFinite(x) || !Number.isFinite(yy) || x < 0 || x > YAZI_EN || yy < 0 || yy > YAZI_BOY) throw hata();
      if (++nokta > 4000) throw hata();
      if (i) { const o = c[i - 1] as number[]; uzunluk += Math.hypot(Number(o[0]) - x, Number(o[1]) - yy); }
      return [x, yy] as [number, number];
    });
  });
  if (out.length < 2 && uzunluk < 600) throw hata();
  return out;
}

/** Katılımlardan 1. ve 2. ders yok listeleri; açılmamış ders saati için kimse yok yazılmaz. */
export function yokListeleri(liste: string[], katilanlar: { no: string; saat: Saat }[], acilanSaatler: Saat[]) {
  const l = noListesi(liste);
  const yok = (s: Saat) => {
    if (!acilanSaatler.includes(s)) return [];
    const var_ = new Set(katilanlar.filter(k => k.saat === s).map(k => k.no));
    return l.filter(n => !var_.has(n));
  };
  const uyarilar = ([1, 2] as Saat[]).filter(s => !acilanSaatler.includes(s))
    .map(s => `${s}. ders için yoklama açılmadı; bu saatte kimse yok yazılmadı.`);
  return { yok1: yok(1), yok2: yok(2), uyarilar };
}

/** Hiç açılmamış ders saatinde kayıtlı yoklamadaki yok listesi korunur (sınıf listesindekiler). */
export function acilmayanSaatleriKoru(oneri: { yok1: string[]; yok2: string[] }, acilanSaatler: Saat[],
  mevcut: { yok1: string[]; yok2: string[] } | null, liste: string[]) {
  const l = new Set(liste);
  const sec = (s: Saat, o: string[], m: string[] | undefined) => (acilanSaatler.includes(s) ? o : (m ?? []).filter(n => l.has(n)));
  return { yok1: sec(1, oneri.yok1, mevcut?.yok1), yok2: sec(2, oneri.yok2, mevcut?.yok2) };
}

/**
 * Online yoklama açılabilir mi? (null: evet, metin: neden açılamadığı)
 * Bugünkü ders her zaman; geçmişteki ders yalnızca yoklaması girilmemişse ya da "yapılmadı" işaretliyse (online telafi;
 * sonuç dersin kendi tarihine yazılır). Daha önce online açılmış bir ders, kaydedildikten sonra da yeniden açılabilir.
 */
export function onlineAcilabilir(iso: string, bugun: string, kayit: { durum: string } | null, onlineVar: boolean): string | null {
  if (iso > bugun) return 'İleri tarihli bir ders için online yoklama açılamaz.';
  if (iso === bugun || onlineVar || !kayit || kayit.durum === 'Yapılmadı') return null;
  return 'Bu dersin yoklaması daha önce girilmiş. Online yoklama yalnızca yoklaması girilmemiş ya da "ders yapılmadı" işaretli geçmiş derslere açılabilir.';
}

/** Uyarı işaretleri (kesin kanıt değil): aynı cihazdan aynı ders saatinde başka öğrenci, geç kod. */
export function supheler(k: { no: string; saat: Saat; cihaz: string; gec: boolean }[]) {
  const out: Record<string, string[]> = {};
  const ekle = (no: string, m: string) => { const a = (out[no] ??= []); if (!a.includes(m)) a.push(m); };
  for (const a of k) {
    if (a.gec) ekle(a.no, `Geç kod (${a.saat}. ders)`);
    if (!a.cihaz) continue;
    for (const b of k) if (b !== a && b.saat === a.saat && b.cihaz === a.cihaz && b.no !== a.no) ekle(a.no, `Aynı cihazdan başka öğrenci: ${b.no} (${a.saat}. ders)`);
  }
  return out;
}
