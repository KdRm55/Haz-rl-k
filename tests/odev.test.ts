import { describe, expect, it } from 'vitest';
import { defterSayfasiOku, dersTahmini, odevDegerOku, odevOzeti, odevTarihOku } from '@/lib/odev-kurallari';

describe('ödev değeri', () => {
  it('+/- ödevinde işaretleri ve eşanlamlılarını okur', () => {
    expect(['+', 'yaptı', 'Var', '1', '✓'].map(v => odevDegerOku(v, 'arti', 0))).toEqual(['+', '+', '+', '+', '+']);
    expect(['Y', 'y', 'yarım', 'eksik', '0,5', '0.5'].map(v => odevDegerOku(v, 'arti', 0))).toEqual(Array(6).fill('Y'));
    expect(['-', 'yapmadı', 'yok', 'x', '0'].map(v => odevDegerOku(v, 'arti', 0))).toEqual(Array(5).fill('-'));
    expect(odevDegerOku('', 'arti', 0)).toBe('');
    expect(odevDegerOku('belki', 'arti', 0)).toBeNull();
  });
  it('not ödevinde 0–max arası puanı okur, virgülü kabul eder', () => {
    expect(odevDegerOku('85', 'not', 100)).toBe('85');
    expect(odevDegerOku('72,5', 'not', 100)).toBe('72.5');
    expect(odevDegerOku('0', 'not', 100)).toBe('0');
    expect(odevDegerOku('101', 'not', 100)).toBeNull();
    expect(odevDegerOku('18', 'not', 20)).toBe('18');
    expect(odevDegerOku('-5', 'not', 100)).toBeNull();
    expect(odevDegerOku('+', 'not', 100)).toBeNull();
  });
});

describe('ödev özeti', () => {
  it('+ bir, Y yarım sayılır; notlar 100 üzerinden ortalanır, boşlar ortalamaya girmez', () => {
    const o = odevOzeti([
      { tur: 'arti', max: 100, deger: '+' }, { tur: 'arti', max: 100, deger: 'Y' }, { tur: 'arti', max: 100, deger: '' },
      { tur: 'not', max: 100, deger: '80' }, { tur: 'not', max: 20, deger: '10' }, { tur: 'not', max: 100 }
    ]);
    expect(o).toMatchObject({ yapti: 1.5, artiSayi: 3, artiIsaretli: 2, notOrt: 65, notSayi: 2, notToplam: 3 });
    expect(odevOzeti([]).notOrt).toBeNull();
  });
});

describe('tarih', () => {
  it('ISO, gg.aa.yyyy ve Excel seri sayısını okur', () => {
    expect(odevTarihOku('2026-10-07')).toBe('2026-10-07');
    expect(odevTarihOku('7.10.2026')).toBe('2026-10-07');
    expect(odevTarihOku('46302')).toBe('2026-10-07');
    expect(odevTarihOku('')).toBe('');
  });
});

describe('Ödev Defteri sayfası', () => {
  const satirlar = [
    ['Ödev', 'KIRAAT B ŞUBESİ', '1- Fil suresi', 'Soru cevap', 'Kitap kontrol', 'Yaptı', 'Not ort.'],
    ['Tarih', '', '2026-10-07', '07.10.2026', '2026-11-23', '', ''],
    ['Tür', '', 'Not/100', 'Not/20', '+/-', 'özet', 'özet'],
    ['No', 'Ad Soyad'],
    ['268303033', 'ALEYNA YAREN', '60', '', 'Y', '0,5/1', '60'],
    ['268303112', 'AYSU DAVARCI', '90', '18', '+', '1/1', '90'],
    ['', ''],
    ['268303999', 'HATALI', 'çok iyi', '25', '?', '', '']
  ];
  it('ödev sütunlarını, türleri ve öğrenci değerlerini okur; özet sütunlarını atlar', () => {
    const s = defterSayfasiOku('KIRAAT B ŞUBESİ', satirlar)!;
    expect(s.sube).toBe('KIRAAT B ŞUBESİ');
    expect(s.odevler).toEqual([
      { sutun: 2, baslik: '1- Fil suresi', tarih: '2026-10-07', tur: 'not', max: 100 },
      { sutun: 3, baslik: 'Soru cevap', tarih: '2026-10-07', tur: 'not', max: 20 },
      { sutun: 4, baslik: 'Kitap kontrol', tarih: '2026-11-23', tur: 'arti', max: 0 }
    ]);
    expect(s.ogrenciler.map(o => [o.no, o.degerler])).toEqual([
      ['268303033', ['60', '', 'Y']], ['268303112', ['90', '18', '+']], ['268303999', ['', '', '']]
    ]);
    expect(s.hatalar.map(h => [h.satir, h.deger])).toEqual([[8, 'çok iyi'], [8, '25'], [8, '?']]);
  });
  it('biçimi tutmayan sayfayı tanımaz', () => {
    expect(defterSayfasiOku('Bilgi', [['Ödev Defteri — Excel dosyası'], [], ['Her sayfa bir şubedir.']])).toBeNull();
  });
  it('sayfa adından dersi bulur', () => {
    const dersler = ['Kıraat', 'Nahiv', "Kur'an Dili Fonetiği", 'İmla ve İnşa'];
    expect(dersTahmini('KIRAAT A ŞUBESİ', dersler)).toBe('Kıraat');
    expect(dersTahmini('NAHİV-C', dersler)).toBe('Nahiv');
    expect(dersTahmini("KUR'AN DİLİ FONETİĞİ A", dersler)).toBe("Kur'an Dili Fonetiği");
    expect(dersTahmini('Okuma A', dersler)).toBe('');
    expect(dersTahmini('İMLA VE İNŞA D', dersler)).toBe('İmla ve İnşa');
  });
});
