/** Online ders yoklaması: hoca pencere açar ve kodu Meet'te paylaşır; öğrenci kod + el yazısıyla katılır; hoca gözden geçirip kaydeder. */
import 'server-only';
import { createHmac, randomBytes } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { vt, schema } from '@/db';
import { KullaniciHatasi, YetkiHatasi } from './hata';
import { aktifSiniflar } from './hoca';
import { ayarlarOku } from './ogrenci';
import { gorunum } from './ogrenci-kurallari';
import { islemKaydet, oturum, oturumGerekli, yetkiGerekli, type Oturum } from './oturum';
import {
  acikPencere, acilmayanSaatleriKoru, HATA_SINIR, onlineAcilabilir, kodGecerli, PENCERE_DK, supheler, yaziDenetle, yokListeleri, type Pencere, type Saat, type Yazi
} from './online-yoklama-kurallari';
import { bugunIso, onlineYoklamaYaz, oturumDenetle, yoklamaKaydiOku, type OturumGirdisi } from './yoklama';
import { isoTr, noListesi } from './yoklama-kurallari';

const CIHAZ_CEREZ = 'hz_cihaz';
const saatOku = (v: unknown): Saat => (Number(v) === 2 ? 2 : 1);
type Satir = typeof schema.onlineYoklamalar.$inferSelect;

/* ---------- Hoca ---------- */
async function hocaOturumu() { return oturumGerekli(['admin', 'hoca']); }

/** Kaydı getirir ve hocanın yetkisini yeniden denetler (her işlemde). */
async function kayitGetir(ot: Oturum, id: number) {
  const [r] = await vt().select().from(schema.onlineYoklamalar).where(eq(schema.onlineYoklamalar.id, Number(id) || 0));
  if (!r) throw new KullaniciHatasi('Online yoklama bulunamadı. Sayfayı yenileyin.');
  await oturumDenetle(ot, { iso: r.tarih, sinif: r.sinif, saat: r.saat, ders: r.ders, hoca: r.hoca, tur: r.tur });
  return r;
}

async function durum(r: Satir) {
  const [siniflar, sayilar] = await Promise.all([aktifSiniflar(),
    vt().select({ saat: schema.onlineKatilimlar.saat, n: sql<number>`count(*)::int` }).from(schema.onlineKatilimlar)
      .where(eq(schema.onlineKatilimlar.yoklamaId, r.id)).groupBy(schema.onlineKatilimlar.saat)]);
  const s = siniflar.find(x => x.ad === r.sinif);
  const n = (k: Saat) => sayilar.find(x => x.saat === k)?.n ?? 0;
  return {
    id: r.id, gizli: r.gizli, sunucuZamani: Date.now(), pencereler: r.pencereler, kapandi: r.kapandi,
    katilan: { 1: n(1), 2: n(2) }, toplam: s?.ogrenciler.length ?? 0,
    oturum: { iso: r.tarih, tarih: isoTr(r.tarih), saat: r.saat, ders: r.ders, sinif: r.sinif, hoca: r.hoca, tur: r.tur }
  };
}
export type OnlineDurum = Awaited<ReturnType<typeof durum>>;

/**
 * Bir ders oturumu için online yoklamayı açar (varsa olanı döndürür). Bugünkü ders ya da yoklaması girilmemiş /
 * "yapılmadı" işaretli geçmiş ders (online telafi; sonuç dersin kendi tarihine yazılır).
 */
export async function onlineAc(o: OturumGirdisi) {
  const ot = await hocaOturumu();
  const d = await oturumDenetle(ot, o ?? {} as OturumGirdisi);
  const db = vt();
  const [var_] = await db.select().from(schema.onlineYoklamalar).where(eq(schema.onlineYoklamalar.anahtar, d.anahtar));
  const engel = onlineAcilabilir(o.iso, bugunIso(), await yoklamaKaydiOku(d.anahtar), !!var_);
  if (engel) throw new KullaniciHatasi(engel);
  if (var_) return durum(var_);
  const [r] = await db.insert(schema.onlineYoklamalar).values({
    anahtar: d.anahtar, tarih: o.iso, saat: d.saat, ders: d.ders, sinif: d.sinif.ad, hoca: d.hoca, tur: d.tur,
    gizli: randomBytes(32).toString('hex'), olusturan: ot.adSoyad || ot.eposta
  }).onConflictDoNothing().returning();
  return durum(r ?? (await db.select().from(schema.onlineYoklamalar).where(eq(schema.onlineYoklamalar.anahtar, d.anahtar)))[0]);
}

async function pencereYaz(r: Satir, pencereler: Pencere[], ek: { kapandi?: boolean } = {}) {
  const [y] = await vt().update(schema.onlineYoklamalar).set({ pencereler, ...ek }).where(eq(schema.onlineYoklamalar.id, r.id)).returning();
  return durum(y);
}

/** Bir ders saati için pencereyi (yeniden) açar; aynı anda yalnızca bir pencere açık kalır. */
export async function pencereBaslat(id: number, saatHam: number, dakika = PENCERE_DK) {
  const ot = await hocaOturumu();
  const r = await kayitGetir(ot, id);
  const saat = saatOku(saatHam), simdi = Date.now();
  const dk = Math.min(30, Math.max(1, Number(dakika) || PENCERE_DK));
  const digerleri = r.pencereler.filter(p => p.saat !== saat).map(p => (p.bit > simdi ? { ...p, bit: simdi } : p));
  // Kaydedildikten sonra yeniden açılabilir (geç gelenler için); hoca yeniden kaydeder
  return pencereYaz(r, [...digerleri, { saat, bas: simdi, bit: simdi + dk * 60_000 }].sort((a, b) => a.saat - b.saat), { kapandi: false });
}

/** Açık pencereyi uzatır (dakika > 0) ya da hemen kapatır. */
export async function pencereDegistir(id: number, ekDakika: number) {
  const ot = await hocaOturumu();
  const r = await kayitGetir(ot, id);
  const simdi = Date.now(), ek = Number(ekDakika) || 0;
  return pencereYaz(r, r.pencereler.map(p => (p.bit < simdi ? p : { ...p, bit: ek > 0 ? p.bit + Math.min(ek, 10) * 60_000 : simdi })));
}

export async function onlineDurum(id: number) {
  const ot = await hocaOturumu();
  return durum(await kayitGetir(ot, id));
}

async function katilimlar(id: number) {
  return vt().select().from(schema.onlineKatilimlar).where(eq(schema.onlineKatilimlar.yoklamaId, id));
}

/** Gözden geçirme: öğrenci başına katılım, el yazıları, şüpheler ve önerilen yok listeleri. */
export async function onlineGozden(id: number) {
  const ot = await hocaOturumu();
  const r = await kayitGetir(ot, id);
  const [siniflar, k] = await Promise.all([aktifSiniflar(), katilimlar(r.id)]);
  const s = siniflar.find(x => x.ad === r.sinif);
  const liste = s?.ogrenciler ?? [];
  const acilan = [...new Set(r.pencereler.map(p => p.saat))] as Saat[];
  const ks = k.map(x => ({ no: x.no, saat: saatOku(x.saat), cihaz: x.cihaz, gec: x.gec }));
  const oneri = yokListeleri(liste.map(x => x.no), ks, acilan);
  const mevcut = await yoklamaKaydiOku(r.anahtar);
  const yok = acilmayanSaatleriKoru(oneri, acilan, mevcut, liste.map(x => x.no));
  const sup = supheler(ks);
  const yazi = (no: string, sa: Saat) => k.find(x => x.no === no && x.saat === sa)?.yazi as Yazi | undefined;
  return {
    oturum: (await durum(r)).oturum, acilan, yok1: yok.yok1, yok2: yok.yok2, mevcutSurum: mevcut?.surum ?? 0,
    uyarilar: oneri.uyarilar.map(u => (mevcut ? u.replace('kimse yok yazılmadı', 'kayıtlı yoklama korunuyor') : u)),
    satirlar: liste.map(o => ({ no: o.no, adi: o.adi, soyadi: o.soyadi, s1: ks.some(x => x.no === o.no && x.saat === 1),
      s2: ks.some(x => x.no === o.no && x.saat === 2), yazi1: yazi(o.no, 1), yazi2: yazi(o.no, 2), supheler: sup[o.no] ?? [] })),
    // Sınıf listesinde olmayan (ör. sonradan sınıf değiştiren) katılımlar bilgi olarak
    disari: [...new Set(ks.filter(x => !liste.some(o => o.no === x.no)).map(x => x.no))]
  };
}
export type OnlineGozden = Awaited<ReturnType<typeof onlineGozden>>;

/** Hocanın son hâlini yoklamaya kaydeder; online yoklama kapanır. */
export async function onlineKaydet(id: number, p: { yok1: string[]; yok2: string[]; oncekiSurum: number }) {
  const ot = await hocaOturumu();
  const r = await kayitGetir(ot, id);
  const s = (await aktifSiniflar()).find(x => x.ad === r.sinif);
  const liste = (s?.ogrenciler ?? []).map(x => x.no);
  const mevcut = await yoklamaKaydiOku(r.anahtar);
  // İzinli işaretleri online yoklamada değişmez (yönetici kaydederken de korunur)
  const sonuc = await onlineYoklamaYaz(ot, { iso: r.tarih, sinif: r.sinif, saat: r.saat, ders: r.ders, hoca: r.hoca, tur: r.tur,
    liste, yok1: noListesi(p?.yok1), yok2: noListesi(p?.yok2), izinli: mevcut?.izinli ?? [], oncekiSurum: Number(p?.oncekiSurum) || 0 });
  await vt().update(schema.onlineYoklamalar).set({ kapandi: true, pencereler: r.pencereler.map(x => ({ ...x, bit: Math.min(x.bit, Date.now()) })) })
    .where(eq(schema.onlineYoklamalar.id, r.id));
  return sonuc;
}

/** Bir öğrencinin önceki online derslerdeki el yazıları (karşılaştırma için, en yeni 10). */
export async function onlineYaziGecmisi(noHam: string) {
  const ot = await hocaOturumu();
  const no = String(noHam ?? '').trim();
  if (!no) throw new KullaniciHatasi('Öğrenci seçilmedi.');
  const k = schema.onlineKatilimlar, y = schema.onlineYoklamalar;
  const satirlar = await vt().select({ tarih: y.tarih, ders: y.ders, sinif: y.sinif, saatAd: y.saat, hoca: y.hoca, tur: y.tur, saat: k.saat, yazi: k.yazi })
    .from(k).innerJoin(y, eq(k.yoklamaId, y.id)).where(eq(k.no, no)).orderBy(desc(k.zaman)).limit(40);
  // Hoca yalnızca kendi derslerindeki yazıları görür
  const izinli: typeof satirlar = [];
  for (const x of satirlar) {
    if (izinli.length >= 10) break;
    try { await oturumDenetle(ot, { iso: x.tarih, sinif: x.sinif, saat: x.saatAd, ders: x.ders, hoca: x.hoca, tur: x.tur }); izinli.push(x); } catch { /* başka hocanın dersi */ }
  }
  return izinli.map(x => ({ tarih: isoTr(x.tarih), ders: x.ders, saat: saatOku(x.saat), yazi: x.yazi as Yazi }));
}

/** Dönem sonu: bütün online yoklama kayıtları ve el yazıları silinir (yalnızca yönetim; yoklama sonuçları kalır). */
export async function onlineYazilariSil() {
  await yetkiGerekli(['admin']);
  const silinen = (await vt().delete(schema.onlineKatilimlar).returning({ no: schema.onlineKatilimlar.no })).length;
  await vt().delete(schema.onlineYoklamalar);
  await islemKaydet('Yoklama', `Online yoklama el yazıları silindi (${silinen} kayıt)`);
  return { silinen };
}

/* ---------- Öğrenci ---------- */
async function ogrenciOturumu() {
  const o = await oturum();
  if (!o || o.tur !== 'ogrenci' || o.sifreDegistirmeli || !o.kvkkOnayli) throw new YetkiHatasi();
  return o;
}

/** Öğrencinin sınıfı için şu an açık pencere (yoksa null); geçmiş bir dersin online telafisi de olabilir. */
async function acikOlan(no: string) {
  if (!gorunum(await ayarlarOku()).online) return null;
  const s = (await aktifSiniflar()).find(x => x.ogrenciler.some(o => o.no === no));
  if (!s) return null;
  const simdi = Date.now();
  const satirlar = await vt().select().from(schema.onlineYoklamalar)
    .where(and(eq(schema.onlineYoklamalar.sinif, s.ad), eq(schema.onlineYoklamalar.kapandi, false)));
  for (const r of satirlar) {
    const p = acikPencere(r.pencereler, simdi);
    if (p) return { r, p };
  }
  return null;
}

async function hataSayisi(id: number, saat: Saat, no: string) {
  const h = schema.onlineHatalar;
  const [x] = await vt().select({ sayi: h.sayi }).from(h).where(and(eq(h.yoklamaId, id), eq(h.saat, saat), eq(h.no, no)));
  return x?.sayi ?? 0;
}

async function katildi(id: number, saat: Saat, no: string) {
  const k = schema.onlineKatilimlar;
  const [x] = await vt().select({ no: k.no }).from(k).where(and(eq(k.yoklamaId, id), eq(k.saat, saat), eq(k.no, no)));
  return !!x;
}

export async function ogrenciOnlinePencere() {
  const o = await ogrenciOturumu();
  const a = await acikOlan(o.ogrenciNo);
  if (!a) return null;
  const saat = a.p.saat;
  return {
    id: a.r.id, ders: a.r.ders, sinif: a.r.sinif, saat,
    gecmisTarih: a.r.tarih < bugunIso() ? isoTr(a.r.tarih) : '',   // geçmiş dersin online telafisi
    kalanSn: Math.max(0, Math.round((a.p.bit - Date.now()) / 1000)),
    alindi: await katildi(a.r.id, saat, o.ogrenciNo), kilitli: (await hataSayisi(a.r.id, saat, o.ogrenciNo)) >= HATA_SINIR
  };
}
export type OgrenciOnlinePencere = Awaited<ReturnType<typeof ogrenciOnlinePencere>>;

/** Cihaz çerezinin özeti (çerez yoksa oluşturulur). Kişiyi tanımlamaz; yalnızca aynı pencerede çakışmayı bulmak için. */
async function cihazOzeti() {
  const c = await cookies();
  let v = c.get(CIHAZ_CEREZ)?.value ?? '';
  if (!/^[0-9a-f]{32}$/.test(v)) {
    v = randomBytes(16).toString('hex');
    c.set(CIHAZ_CEREZ, v, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 365 * 24 * 3600 });
  }
  const k = process.env.VERI_ANAHTARI || process.env.SESSION_SECRET || '';
  return createHmac('sha256', k).update('cihaz:' + v).digest('base64url').slice(0, 22);
}

export async function ogrenciOnlineKatil(p: { id: number; kod: string; yazi: unknown }) {
  const o = await ogrenciOturumu();
  const no = o.ogrenciNo;
  const a = await acikOlan(no);
  if (!a || a.r.id !== Number(p?.id)) throw new KullaniciHatasi('Yoklamanın süresi doldu. Hocan yeniden açarsa tekrar dene.');
  const saat = a.p.saat, id = a.r.id;
  if (await katildi(id, saat, no)) return { mesaj: `Katılımın zaten alındı (${saat}. ders).` };
  const yazi = yaziDenetle(p?.yazi);
  // Deneme hakkı kod denetlenmeden önce tek sorguyla düşülür: aynı anda gönderilen çok sayıda istek sınırı aşamaz
  const h = schema.onlineHatalar, hakAnahtari = and(eq(h.yoklamaId, id), eq(h.saat, saat), eq(h.no, no));
  const [deneme] = await vt().insert(h).values({ yoklamaId: id, saat, no, sayi: 1 })
    .onConflictDoUpdate({ target: [h.yoklamaId, h.saat, h.no], set: { sayi: sql`${h.sayi} + 1` } }).returning({ sayi: h.sayi });
  if (deneme.sayi > HATA_SINIR) throw new KullaniciHatasi('Çok fazla hatalı kod girdin. Hocana bildir.');
  const kod = await kodGecerli(a.r.gizli, String(p?.kod ?? ''), Date.now());
  if (!kod.gecerli) {
    const kalan = HATA_SINIR - deneme.sayi;
    throw new KullaniciHatasi(kalan > 0 ? `Kod yanlış ya da değişti. Ekrandaki güncel kodu yaz (${kalan} hakkın kaldı).` : 'Çok fazla hatalı kod girdin. Hocana bildir.');
  }
  await vt().update(h).set({ sayi: sql`greatest(${h.sayi} - 1, 0)` }).where(hakAnahtari);   // doğru kod hak tüketmez
  await vt().insert(schema.onlineKatilimlar).values({ yoklamaId: id, saat, no, yazi, cihaz: await cihazOzeti(), gec: kod.gec }).onConflictDoNothing();
  return { mesaj: `Katılımın alındı ✓ (${saat}. ders)` };
}

/** Yönetim dökümleri için: silinecek kayıt sayısı. */
export async function onlineKayitSayisi() {
  await yetkiGerekli(['admin']);
  const [x] = await vt().select({ n: sql<number>`count(*)::int` }).from(schema.onlineKatilimlar);
  return x?.n ?? 0;
}

