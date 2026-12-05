/**
 * "Ödev Defteri" Excel aktarımının veritabanı adımı. Oturum denetimi yapmaz ve 'server-only' değildir:
 * panel (odev.ts, yetkiyi denetledikten sonra) ve bilgisayardaki aktarım betiği (scripts/odev-defteri-aktar.ts) kullanır.
 */
import { eq, inArray, sql } from 'drizzle-orm';
import { schema, type vt } from '@/db';
import { basNorm } from './metin';
import type { DefterSayfasi } from './odev-kurallari';

type Vt = ReturnType<typeof vt>;

export type DefterAktarimi = { sayfa: DefterSayfasi; ders: string; sinif: string };
/**
 * Birleştirerek çalışır: ödev ad + tarih + türle eşleşir, yoksa eklenir; dosyadaki dolu hücre yazılır, boş hücre mevcut notu silmez.
 */
export async function odevDefterAktarIc(db: Vt, aktarimlar: DefterAktarimi[], olusturan: string) {
  const nolar = [...new Set(aktarimlar.flatMap(a => a.sayfa.ogrenciler.map(o => o.no)).filter(Boolean))];
  const var_ = new Set(nolar.length ? (await db.select({ no: schema.ogrenciler.no }).from(schema.ogrenciler).where(inArray(schema.ogrenciler.no, nolar))).map(o => o.no) : []);
  return db.transaction(async tx => {
    const s = { yeniOdev: 0, mevcutOdev: 0, yazilan: 0, ayni: 0, bulunamayan: 0 };
    for (const a of aktarimlar) {
      const mevcut = (await tx.select().from(schema.odevler).where(eq(schema.odevler.sinif, a.sinif))).filter(o => basNorm(o.ders) === basNorm(a.ders));
      const ids: number[] = [];
      for (const o of a.sayfa.odevler) {
        let x = mevcut.find(m => basNorm(m.baslik) === basNorm(o.baslik) && m.tarih === o.tarih && m.tur === o.tur);
        if (x) s.mevcutOdev++;
        else {
          [x] = await tx.insert(schema.odevler).values({ ders: a.ders, sinif: a.sinif, baslik: o.baslik.slice(0, 200), tarih: o.tarih, tur: o.tur, max: o.tur === 'not' ? o.max || 100 : 100, olusturan }).returning();
          mevcut.push(x); s.yeniOdev++;
        }
        ids.push(x.id);
      }
      const eski = new Map((ids.length ? await tx.select().from(schema.odevNotlari).where(inArray(schema.odevNotlari.odevId, ids)) : []).map(n => [n.odevId + '|' + n.no, n.deger]));
      const yaz: { odevId: number; no: string; deger: string }[] = [];
      for (const ogr of a.sayfa.ogrenciler) {
        if (!var_.has(ogr.no)) { s.bulunamayan++; continue; }
        ogr.degerler.forEach((d, i) => {
          if (!d) return;
          if (eski.get(ids[i] + '|' + ogr.no) === d) { s.ayni++; return; }
          yaz.push({ odevId: ids[i], no: ogr.no, deger: d });
        });
      }
      if (yaz.length) await tx.insert(schema.odevNotlari).values(yaz)
        .onConflictDoUpdate({ target: [schema.odevNotlari.odevId, schema.odevNotlari.no], set: { deger: sql`excluded.deger`, zaman: sql`now()` } });
      s.yazilan += yaz.length;
    }
    return s;
  });
}

