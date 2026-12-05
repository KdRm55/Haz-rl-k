/**
 * Ödevler: dersin öğretim elemanı kendi derslerinin sınıflarına ödev verir, işaret ya da puan girer; yönetim hepsini yönetir.
 * Öğrenci kendi ödevlerini ve notlarını görür. "Ödev Defteri" uygulamasının Excel çıktısı da içe aktarılabilir.
 */
import 'server-only';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { vt, schema } from '@/db';
import { satirlariTemizle } from './aktarim-kurallari';
import { KullaniciHatasi } from './hata';
import { basNorm, subeEslestir } from './metin';
import { odevDefterAktarIc, type DefterAktarimi } from './odev-aktarim';
import { defterSayfasiOku, dersTahmini, odevDegerOku, odevOzeti, type DefterSayfasi, type OdevTuru } from './odev-kurallari';
import { dersAtanmis, islemKaydet, kimAdi, oturumGerekli } from './oturum';
import { alfabetik } from './siniflandirma-kurallari';
import type { OdevBilgisi } from './tipler';

type Vt = ReturnType<typeof vt>;
type Db = Vt | Parameters<Parameters<Vt['transaction']>[0]>[0];
const anahtar = (ders: string, sinif: string) => basNorm(ders) + '|' + sinif;

/* ---------- Yetki kapsamı ---------- */
/** Ödev verilebilecek ders + sınıf çiftleri: öğretim elemanı için ders programındaki (atanmış) dersleri, yönetim için hepsi. */
type Grup = { ders: string; sinif: string; hocalar: string[] };
async function kapsam(db: Db) {
  const ot = await oturumGerekli(['admin', 'hoca']);
  const admin = ot.tur === 'admin', hn = basNorm(ot.hocaAdi);
  if (!admin && !hn) throw new KullaniciHatasi('Hesabınız ders programındaki bir adla eşleştirilmemiş. Yöneticiden hesabınızı düzenlemesini isteyin.');
  const [p, siniflar, mevcut] = await Promise.all([
    db.select({ hoca: schema.hocaProgrami.hoca, ders: schema.hocaProgrami.ders, sube: schema.hocaProgrami.sube }).from(schema.hocaProgrami).orderBy(asc(schema.hocaProgrami.sira)),
    db.select({ ad: schema.siniflar.ad, anahtar: schema.siniflar.anahtar, aktif: schema.siniflar.aktif }).from(schema.siniflar),
    admin ? db.selectDistinct({ ders: schema.odevler.ders, sinif: schema.odevler.sinif }).from(schema.odevler) : Promise.resolve([])
  ]);
  const gruplar = new Map<string, Grup>();
  const ekle = (ders: string, sinif: string, hoca: string) => {
    const k = anahtar(ders, sinif);
    if (!gruplar.has(k)) gruplar.set(k, { ders: ders.trim(), sinif, hocalar: [] });
    const g = gruplar.get(k)!;
    if (hoca && !g.hocalar.includes(hoca)) g.hocalar.push(hoca);
  };
  for (const x of p) {
    if (!x.ders.trim() || (!admin && (basNorm(x.hoca) !== hn || !dersAtanmis(ot, x.ders)))) continue;
    const s = subeEslestir(x.sube, siniflar);
    if (s?.aktif) ekle(x.ders, s.ad, x.hoca.trim());
  }
  // Yönetim, programdan kalkmış ders ya da sınıfların eski ödevlerini de görür
  for (const x of mevcut) ekle(x.ders, x.sinif, '');
  const liste = [...gruplar.values()].sort((a, b) => a.ders.localeCompare(b.ders, 'tr') || a.sinif.localeCompare(b.sinif, 'tr'));
  return { ot, admin, gruplar: liste, siniflar };
}
type Kapsam = Awaited<ReturnType<typeof kapsam>>;
function grupGerekli(k: Kapsam, ders: string, sinif: string) {
  const g = k.gruplar.find(x => anahtar(x.ders, x.sinif) === anahtar(ders, sinif));
  if (!g) throw new KullaniciHatasi(`${sinif} · ${ders} dersinin ödevleri size ait değil.`);
  return g;
}

/* ---------- Okuma ---------- */
export async function odevDurum() {
  const db = vt();
  const k = await kapsam(db);
  const sayilar = await db.select({ ders: schema.odevler.ders, sinif: schema.odevler.sinif, n: sql<number>`count(*)::int` })
    .from(schema.odevler).groupBy(schema.odevler.ders, schema.odevler.sinif);
  const sayi = new Map(sayilar.map(x => [anahtar(x.ders, x.sinif), x.n]));
  return {
    rol: (k.admin ? 'admin' : 'hoca') as 'admin' | 'hoca',
    gruplar: k.gruplar.map(g => ({ ...g, odev: sayi.get(anahtar(g.ders, g.sinif)) ?? 0 }))
  };
}
export type OdevDurum = Awaited<ReturnType<typeof odevDurum>>;

/**
 * Dersin o sınıftaki ödevleri ve öğrencileri. Sınıftan ayrılmış ama ödev notu olan öğrenci de listelenir
 * (yeni sınıfıyla); notları numarasına bağlı kaldığı için öğrenci onları görmeye devam eder.
 */
async function defter(db: Db, ders: string, sinif: string) {
  const odevler = (await db.select().from(schema.odevler).where(and(eq(schema.odevler.sinif, sinif))))
    .filter(o => basNorm(o.ders) === basNorm(ders))
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || a.id - b.id);
  const ids = odevler.map(o => o.id);
  const [notlar, [s], siniflar] = await Promise.all([
    ids.length ? db.select().from(schema.odevNotlari).where(inArray(schema.odevNotlari.odevId, ids)) : Promise.resolve([]),
    db.select({ id: schema.siniflar.id }).from(schema.siniflar).where(eq(schema.siniflar.ad, sinif)),
    db.select({ id: schema.siniflar.id, ad: schema.siniflar.ad }).from(schema.siniflar)
  ]);
  const notluNo = [...new Set(notlar.map(n => n.no))];
  const ogr = await db.select({ no: schema.ogrenciler.no, adi: schema.ogrenciler.adi, soyadi: schema.ogrenciler.soyadi, sinifId: schema.ogrenciler.sinifId, durum: schema.ogrenciler.durum })
    .from(schema.ogrenciler)
    .where(s ? (notluNo.length ? or(eq(schema.ogrenciler.sinifId, s.id), inArray(schema.ogrenciler.no, notluNo)) : eq(schema.ogrenciler.sinifId, s.id)) : (notluNo.length ? inArray(schema.ogrenciler.no, notluNo) : sql`false`));
  const sinifAd = new Map(siniflar.map(x => [x.id, x.ad]));
  const ogrenciler = ogr
    .filter(o => o.durum !== 'silindi' && (o.sinifId === s?.id || notluNo.includes(o.no)))
    .sort(alfabetik)
    .map(o => ({ no: o.no, adi: o.adi, soyadi: o.soyadi, baska: o.sinifId === s?.id ? '' : (o.sinifId != null ? sinifAd.get(o.sinifId) ?? '' : '') || 'sınıfı yok' }));
  return {
    ders, sinif, ogrenciler,
    odevler: odevler.map(o => ({
      id: o.id, baslik: o.baslik, tarih: o.tarih, tur: o.tur as OdevTuru, max: o.max,
      notlar: Object.fromEntries(notlar.filter(n => n.odevId === o.id).map(n => [n.no, n.deger])) as Record<string, string>
    }))
  };
}
export type OdevDefteri = Awaited<ReturnType<typeof defter>>;

export async function odevDefteri(ders: string, sinif: string) {
  const db = vt();
  const g = grupGerekli(await kapsam(db), ders, sinif);
  return defter(db, g.ders, g.sinif);
}

/* ---------- Ödev ekleme, düzenleme, silme ---------- */
export type OdevGirdisi = { id?: number; ders: string; siniflar: string[]; baslik: string; tarih: string; tur: OdevTuru; max: number };

function girdiDogrula(v: OdevGirdisi) {
  const baslik = String(v.baslik ?? '').trim().replace(/\s+/g, ' ');
  if (!baslik) throw new KullaniciHatasi('Ödevin adını yazın.');
  if (baslik.length > 200) throw new KullaniciHatasi('Ödev adı en fazla 200 karakter olabilir.');
  const tarih = String(v.tarih ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new KullaniciHatasi('Ödevin tarihini seçin.');
  if (v.tur !== 'arti' && v.tur !== 'not') throw new KullaniciHatasi('Ödev türünü seçin.');
  const max = v.tur === 'not' ? Math.round(Number(v.max) || 100) : 100;
  if (max < 1 || max > 1000) throw new KullaniciHatasi('En yüksek puan 1 ile 1000 arasında olmalı.');
  return { baslik, tarih, tur: v.tur, max };
}

export async function odevKaydet(v: OdevGirdisi) {
  const db = vt();
  const k = await kapsam(db);
  const d = girdiDogrula(v);
  if (v.id) {
    const [o] = await db.select().from(schema.odevler).where(eq(schema.odevler.id, Number(v.id)));
    if (!o) throw new KullaniciHatasi('Ödev bulunamadı. Sayfayı yenileyin.');
    grupGerekli(k, o.ders, o.sinif);
    const turDegisti = o.tur !== d.tur;
    if (!turDegisti && d.tur === 'not' && d.max < o.max) {
      const asan = (await db.select().from(schema.odevNotlari).where(eq(schema.odevNotlari.odevId, o.id))).filter(n => Number(n.deger) > d.max);
      if (asan.length) throw new KullaniciHatasi(`${asan.length} öğrencinin puanı ${d.max}'ün üzerinde. Önce o puanları düzeltin.`);
    }
    await db.transaction(async tx => {
      await tx.update(schema.odevler).set(d).where(eq(schema.odevler.id, o.id));
      // Tür değişince eski işaretler yeni türe uymaz
      if (turDegisti) await tx.delete(schema.odevNotlari).where(eq(schema.odevNotlari.odevId, o.id));
    });
    await islemKaydet('Ödev düzenlendi', `${o.sinif} · ${o.ders}: ${d.baslik}${turDegisti ? ' (tür değişti, işaretler silindi)' : ''}`);
    return { eklenen: 0, turDegisti };
  }
  const siniflar = [...new Set((v.siniflar ?? []).map(String))];
  if (!siniflar.length) throw new KullaniciHatasi('En az bir sınıf seçin.');
  const gruplar = siniflar.map(s => grupGerekli(k, v.ders, s));
  const olusturan = kimAdi(k.ot);
  await db.insert(schema.odevler).values(gruplar.map(g => ({ ...d, ders: g.ders, sinif: g.sinif, olusturan })));
  await islemKaydet('Ödev eklendi', `${gruplar[0].ders} · ${siniflar.join(', ')}: ${d.baslik}`);
  return { eklenen: gruplar.length, turDegisti: false };
}

export async function odevSil(idsHam: number[]) {
  const db = vt();
  const k = await kapsam(db);
  const ids = [...new Set((idsHam ?? []).map(Number).filter(Number.isInteger))];
  if (!ids.length) throw new KullaniciHatasi('Silinecek ödev seçin.');
  const liste = await db.select().from(schema.odevler).where(inArray(schema.odevler.id, ids));
  liste.forEach(o => grupGerekli(k, o.ders, o.sinif));
  await db.delete(schema.odevler).where(inArray(schema.odevler.id, liste.map(o => o.id)));
  await islemKaydet('Ödev silindi', liste.map(o => `${o.sinif} · ${o.ders}: ${o.baslik}`).join(' | ').slice(0, 900));
  return { silinen: liste.length };
}

/* ---------- İşaret ve puan girişi ---------- */
/** deger boşsa kayıt silinir. Bütün değişiklikler birlikte denetlenir; biri hatalıysa hiçbiri yazılmaz. */
export async function odevNotKaydet(degisiklikler: { odevId: number; no: string; deger: string }[]) {
  const db = vt();
  const k = await kapsam(db);
  if (!Array.isArray(degisiklikler) || !degisiklikler.length) throw new KullaniciHatasi('Kaydedilecek değişiklik yok.');
  const ids = [...new Set(degisiklikler.map(d => Number(d.odevId)))];
  const odevler = new Map((await db.select().from(schema.odevler).where(inArray(schema.odevler.id, ids))).map(o => [o.id, o]));
  for (const o of odevler.values()) grupGerekli(k, o.ders, o.sinif);
  const nolar = [...new Set(degisiklikler.map(d => String(d.no)))];
  const var_ = new Set((await db.select({ no: schema.ogrenciler.no }).from(schema.ogrenciler).where(inArray(schema.ogrenciler.no, nolar))).map(o => o.no));
  const hatalar: string[] = [], yaz: { odevId: number; no: string; deger: string }[] = [], sil: { odevId: number; no: string }[] = [];
  for (const d of degisiklikler) {
    const o = odevler.get(Number(d.odevId));
    if (!o) { hatalar.push('Ödev bulunamadı; sayfayı yenileyin.'); continue; }
    if (!var_.has(String(d.no))) { hatalar.push(`${d.no}: öğrenci bulunamadı.`); continue; }
    const m = odevDegerOku(d.deger, o.tur as OdevTuru, o.max);
    if (m === null) { hatalar.push(`${d.no} · ${o.baslik}: "${d.deger}" anlaşılamadı (${o.tur === 'arti' ? '+, Y ya da -' : `0–${o.max} arası puan`}).`); continue; }
    if (m) yaz.push({ odevId: o.id, no: String(d.no), deger: m }); else sil.push({ odevId: o.id, no: String(d.no) });
  }
  if (hatalar.length) throw new KullaniciHatasi('Hiçbir değişiklik kaydedilmedi:\n' + [...new Set(hatalar)].slice(0, 20).join('\n'));
  await db.transaction(async tx => {
    for (const x of sil) await tx.delete(schema.odevNotlari).where(and(eq(schema.odevNotlari.odevId, x.odevId), eq(schema.odevNotlari.no, x.no)));
    if (yaz.length) await tx.insert(schema.odevNotlari).values(yaz)
      .onConflictDoUpdate({ target: [schema.odevNotlari.odevId, schema.odevNotlari.no], set: { deger: sql`excluded.deger`, zaman: sql`now()` } });
  });
  const ilk = odevler.values().next().value!;
  await islemKaydet('Ödev notu girişi', `${ilk.sinif} · ${ilk.ders}: ${yaz.length} not, ${sil.length} silme`);
  return { yazilan: yaz.length, silinen: sil.length };
}

/* ---------- "Ödev Defteri" Excel dosyasından aktarım ---------- */
type SayfaGirdisi = { ad: string; satirlar: unknown };
function sayfalariOku(sayfalar: SayfaGirdisi[]) {
  if (!Array.isArray(sayfalar)) throw new KullaniciHatasi('Dosya okunamadı.');
  const out = sayfalar.map(s => defterSayfasiOku(String(s.ad), satirlariTemizle(s.satirlar))).filter((x): x is DefterSayfasi => !!x && x.odevler.length > 0);
  if (!out.length) throw new KullaniciHatasi('Dosyada Ödev Defteri sayfası bulunamadı. Her sayfanın ilk sütununda sırayla "Ödev", "Tarih", "Tür", "No" yazmalı.');
  return out;
}

/** Sayfaları okur; her sayfa için ders ve sınıfı tahmin eder (sayfadaki şube adından). */
export async function odevDefterOnizle(sayfalar: SayfaGirdisi[]) {
  const db = vt();
  const k = await kapsam(db);
  const okunan = sayfalariOku(sayfalar);
  const dersler = [...new Set(k.gruplar.map(g => g.ders))];
  const nolar = [...new Set(okunan.flatMap(s => s.ogrenciler.map(o => o.no)).filter(Boolean))];
  const var_ = new Set(nolar.length ? (await db.select({ no: schema.ogrenciler.no }).from(schema.ogrenciler).where(inArray(schema.ogrenciler.no, nolar))).map(o => o.no) : []);
  return {
    gruplar: k.gruplar.map(g => ({ ders: g.ders, sinif: g.sinif })),
    sayfalar: okunan.map(s => {
      const ders = dersTahmini(s.sube + ' ' + s.sayfa, dersler);
      const sinif = subeEslestir(s.sube, k.siniflar)?.ad ?? subeEslestir(s.sayfa, k.siniflar)?.ad ?? '';
      const uygun = k.gruplar.some(g => anahtar(g.ders, g.sinif) === anahtar(ders, sinif));
      return {
        sayfa: s.sayfa, sube: s.sube, ders: uygun ? ders : '', sinif: uygun ? sinif : '',
        odevler: s.odevler.map(o => ({ baslik: o.baslik, tarih: o.tarih, tur: o.tur, max: o.max })),
        ogrenci: s.ogrenciler.length, deger: s.ogrenciler.reduce((t, o) => t + o.degerler.filter(Boolean).length, 0),
        bulunamayan: s.ogrenciler.filter(o => !var_.has(o.no)).map(o => ({ satir: o.satir, no: o.no, ad: o.ad })),
        hatalar: s.hatalar
      };
    })
  };
}

export async function odevDefterAktar(sayfalar: (SayfaGirdisi & { ders: string; sinif: string })[]) {
  const db = vt();
  const k = await kapsam(db);
  const okunan = sayfalariOku(sayfalar);
  const aktarimlar: DefterAktarimi[] = [];
  for (const s of sayfalar) {
    const sayfa = okunan.find(x => x.sayfa === String(s.ad));
    if (!sayfa || !s.ders || !s.sinif) continue;   // ders ya da sınıfı seçilmeyen sayfa atlanır
    const g = grupGerekli(k, s.ders, s.sinif);
    aktarimlar.push({ sayfa, ders: g.ders, sinif: g.sinif });
  }
  if (!aktarimlar.length) throw new KullaniciHatasi('Aktarılacak sayfa yok: her sayfa için ders ve sınıf seçin.');
  const sonuc = await odevDefterAktarIc(db, aktarimlar, kimAdi(k.ot));
  await islemKaydet('Ödev defteri aktarıldı', aktarimlar.map(a => `${a.sinif} · ${a.ders}`).join(', ') + ` — ${sonuc.yeniOdev} yeni ödev, ${sonuc.yazilan} not`);
  return sonuc;
}

/* ---------- Öğrenci ekranı ---------- */
const tarihTR = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4) : '');

/** Öğrencinin sınıfının ödevleri ve (sınıf değiştirdiyse) notu olan eski ödevleri, ders ders. */
export async function odevOgrenci(db: Db, no: string, sinif: string): Promise<OdevBilgisi> {
  const notlar = await db.select().from(schema.odevNotlari).where(eq(schema.odevNotlari.no, no));
  const notluIds = notlar.map(n => n.odevId);
  const odevler = await db.select().from(schema.odevler)
    .where(notluIds.length ? or(eq(schema.odevler.sinif, sinif), inArray(schema.odevler.id, notluIds)) : eq(schema.odevler.sinif, sinif));
  const deger = new Map(notlar.map(n => [n.odevId, n.deger]));
  // Sınıf değiştiren öğrencide aynı ödev iki sınıfta da olabilir: notlu olan kalır, yeni sınıftaki boş kopyası gösterilmez
  const ayni = (o: (typeof odevler)[number]) => [basNorm(o.ders), basNorm(o.baslik), o.tarih, o.tur].join('|');
  const notlu = new Set(odevler.filter(o => deger.has(o.id)).map(ayni));
  const dersler = new Map<string, typeof odevler>();
  for (const o of odevler.filter(x => deger.has(x.id) || !notlu.has(ayni(x)))) {
    const k = basNorm(o.ders);
    if (!dersler.has(k)) dersler.set(k, []);
    dersler.get(k)!.push(o);
  }
  return {
    dersler: [...dersler.values()].map(l => {
      const liste = l.map(o => ({ baslik: o.baslik, iso: o.tarih, tarih: tarihTR(o.tarih), tur: o.tur as OdevTuru, max: o.max, deger: deger.get(o.id) ?? '' }))
        .sort((a, b) => b.iso.localeCompare(a.iso) || a.baslik.localeCompare(b.baslik, 'tr'));
      const oz = odevOzeti(liste);
      return { ders: l[0].ders, yapti: oz.yapti, artiSayi: oz.artiSayi, notOrt: oz.notOrt, notSayi: oz.notSayi, odevler: liste };
    }).sort((a, b) => a.ders.localeCompare(b.ders, 'tr'))
  };
}
