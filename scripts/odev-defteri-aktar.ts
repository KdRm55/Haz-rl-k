/**
 * "Ödev Defteri" uygulamasının Excel çıktısını ödevlere aktarır (paneldeki "Excel'den aktar" ile aynı işlem).
 * Her sayfanın dersi ve sınıfı sayfadaki şube adından bulunur ("KIRAAT A ŞUBESİ" → Kıraat · Hazırlık A).
 *
 * Kullanım:
 *   npm run odev-aktar -- dosya.xlsx          (önce yalnızca rapor; hiçbir şey yazılmaz)
 *   npm run odev-aktar -- dosya.xlsx --yaz    (aktarır)
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { vt, schema } from '../src/db';
import { subeEslestir } from '../src/lib/metin';
import { odevDefterAktarIc, type DefterAktarimi } from '../src/lib/odev-aktarim';
import { defterSayfasiOku, dersTahmini } from '../src/lib/odev-kurallari';
import { xlsxOku } from '../src/lib/xlsx-oku';

const dosya = process.argv.slice(2).find(a => !a.startsWith('--'));
const yaz = process.argv.includes('--yaz');
if (!dosya) { console.error('Kullanım: npm run odev-aktar -- dosya.xlsx [--yaz]'); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error('.env içinde DATABASE_URL yok.'); process.exit(1); }

const tampon = await readFile(dosya);
const kitap = await xlsxOku(new Uint8Array(tampon));
const db = vt();
const [program, siniflar, ogrenciler] = await Promise.all([
  db.select({ ders: schema.hocaProgrami.ders }).from(schema.hocaProgrami),
  db.select({ ad: schema.siniflar.ad, anahtar: schema.siniflar.anahtar }).from(schema.siniflar),
  db.select({ no: schema.ogrenciler.no }).from(schema.ogrenciler)
]);
const dersler = [...new Set(program.map(p => p.ders.trim()).filter(Boolean))];
const kayitli = new Set(ogrenciler.map(o => o.no));

const aktarimlar: DefterAktarimi[] = [];
for (const ad of kitap.sayfalar) {
  const s = defterSayfasiOku(ad, kitap.satirlar(ad));
  if (!s || !s.odevler.length) { console.log(`— "${ad}": Ödev Defteri sayfası değil, atlandı.`); continue; }
  const ders = dersTahmini(s.sube + ' ' + s.sayfa, dersler), sinif = subeEslestir(s.sube, siniflar)?.ad ?? '';
  const dolu = s.ogrenciler.reduce((t, o) => t + o.degerler.filter(Boolean).length, 0);
  const yok = s.ogrenciler.filter(o => !kayitli.has(o.no));
  console.log(`\n"${ad}" → ${ders || '(ders bulunamadı)'} · ${sinif || '(sınıf bulunamadı)'}`);
  console.log(`  ${s.odevler.length} ödev, ${s.ogrenciler.length} öğrenci, ${dolu} dolu hücre`);
  s.odevler.forEach(o => console.log(`    ${o.tarih || 'tarihsiz'}  ${o.tur === 'not' ? 'Not/' + o.max : '+/-   '}  ${o.baslik}`));
  if (yok.length) console.log(`  Sistemde bulunmayan ${yok.length} öğrenci atlanacak: ${yok.map(o => o.no + ' ' + o.ad).join(', ')}`);
  if (s.hatalar.length) console.log(`  Anlaşılamayan ${s.hatalar.length} hücre boş sayılacak: ${s.hatalar.map(h => `satır ${h.satir} "${h.deger}"`).join(', ')}`);
  if (ders && sinif) aktarimlar.push({ sayfa: s, ders, sinif });
  else console.log('  Bu sayfa aktarılmayacak (ders ya da sınıf eşleşmedi).');
}
if (!aktarimlar.length) { console.error('\nAktarılacak sayfa yok.'); process.exit(1); }
if (!yaz) { console.log('\nYalnızca rapor. Aktarmak için: npm run odev-aktar -- "' + dosya + '" --yaz'); process.exit(0); }

const sonuc = await odevDefterAktarIc(db, aktarimlar, 'Ödev Defteri aktarımı');
await db.insert(schema.islemKaydi).values({ kullanici: 'Aktarım betiği', islem: 'Ödev defteri aktarıldı',
  ayrinti: aktarimlar.map(a => `${a.sinif} · ${a.ders}`).join(', ') + ` — ${sonuc.yeniOdev} yeni ödev, ${sonuc.yazilan} not` });
console.log(`\nAktarıldı: ${sonuc.yeniOdev} yeni ödev, ${sonuc.mevcutOdev} ödev zaten vardı; ${sonuc.yazilan} not yazıldı, ${sonuc.ayni} not zaten aynıydı, ${sonuc.bulunamayan} öğrenci atlandı.`);
process.exit(0);
