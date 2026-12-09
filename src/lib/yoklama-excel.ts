/** Ders ders yoklama Excel'inin tarayıcıda yazılması (hoca ekranı ve yönetim paneli ortak). */
import type { YoklamaExcel } from './yoklama';
import { blobIndir, dosyaAdi } from './yazdirma/ortak';

const ACIKLAMA = [
  ['Yoklama Excel\'i — açıklama'],
  [''],
  ['Her sayfa bir sınıfın bir dersidir; sütunlar ders oturumlarıdır (bir oturum 2 ders saati).'],
  ['0: geldi · 1 ya da 2: o oturumda gelinmeyen ders saati · İ: izinli (devamsızlığa sayılmaz)'],
  ['Boş hücre: öğrenci o gün listede yoktu ya da ders yapılmadı ("Yapılmadı" sütunu).'],
  ['Hafta numarası dönem başlangıcının haftasından sayılır.'],
  ['"Not" sütunu: o derste yoklaması olup şu an başka sınıfta olan ya da sınıftan ayrılan öğrenci.']
];

export async function yoklamaExcelIndir(v: YoklamaExcel) {
  const { xlsxYazSayfalar } = await import('./xlsx-yaz');
  const tekSinif = new Set(v.sayfalar.map(s => s.sinif)).size === 1;
  const veri = await xlsxYazSayfalar([
    ...v.sayfalar.map(s => ({
      ad: tekSinif ? s.ders : s.sinif + ' - ' + s.ders, satirlar: s.satirlar, baslikSatiri: 3, sabitSutun: 3,
      genislikler: [13, 16, 16, ...Array<number>(s.oturum).fill(12), 17, 13, 26]
    })),
    { ad: 'Açıklama', satirlar: [...ACIKLAMA, [''], ['Dönem başlangıcı: ' + (v.baslangic || 'girilmemiş (bütün kayıtlar)')], ['Oluşturma: ' + v.bugun]], genislikler: [100] }
  ]);
  const ad = ['Yoklama', v.teacher, v.sinif || (v.teacher ? '' : 'Tüm sınıflar'), v.bugun].filter(Boolean).join(' - ');
  blobIndir(new Blob([veri as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), dosyaAdi(ad, 'Yoklama') + '.xlsx');
}
