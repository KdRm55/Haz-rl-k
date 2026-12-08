import { describe, expect, it } from 'vitest';
import {
  acikPencere, acilmayanSaatleriKoru, onlineAcilabilir, kodGecerli, kodUret, supheler, yaziDenetle, yokListeleri, type Yazi
} from '@/lib/online-yoklama-kurallari';

const T = 1_796_000_010_000;   // bir 30 sn diliminin başı (1_796_000_010_000 / 30_000 tam sayı)

describe('online yoklama kodu', () => {
  it('30 saniyelik dilim içinde aynı, her zaman 4 rakam', async () => {
    const a = await kodUret('gizli', T), b = await kodUret('gizli', T + 29_999);
    expect(a).toMatch(/^\d{4}$/);
    expect(b).toBe(a);
  });
  it('gizli anahtara bağlıdır', async () => {
    const kodlar = await Promise.all(['a', 'b', 'c', 'd'].map(g => kodUret(g, T)));
    expect(new Set(kodlar).size).toBeGreaterThan(1);
  });
  it('o anki kod geçerli, bir önceki dilimin kodu geç sayılır, daha eskisi geçersiz', async () => {
    const simdi = T + 60_000 + 5_000;
    expect(await kodGecerli('g', await kodUret('g', simdi), simdi)).toEqual({ gecerli: true, gec: false });
    const onceki = await kodUret('g', simdi - 30_000), dahaEski = await kodUret('g', simdi - 60_000);
    if (onceki !== await kodUret('g', simdi)) expect(await kodGecerli('g', onceki, simdi)).toEqual({ gecerli: true, gec: true });
    if (![onceki, await kodUret('g', simdi)].includes(dahaEski)) expect((await kodGecerli('g', dahaEski, simdi)).gecerli).toBe(false);
  });
  it('biçimi bozuk kod geçersiz', async () => {
    expect((await kodGecerli('g', '12a4', T)).gecerli).toBe(false);
    expect((await kodGecerli('g', '', T)).gecerli).toBe(false);
  });
});

describe('pencere', () => {
  const p = [{ saat: 1 as const, bas: 1000, bit: 2000 }];
  it('bitişten sonra 5 sn tolerans tanır', () => {
    expect(acikPencere(p, 2000 + 4999)?.saat).toBe(1);
    expect(acikPencere(p, 2000 + 5001)).toBeNull();
    expect(acikPencere(p, 999)).toBeNull();
  });
  it('yeni açılan pencere, toleransı süren eski pencereye üstün gelir', () => {
    const l = [{ saat: 1 as const, bas: 1000, bit: 5000 }, { saat: 2 as const, bas: 5000, bit: 9000 }];
    expect(acikPencere(l, 6000)?.saat).toBe(2);
    expect(acikPencere([{ saat: 1 as const, bas: 1000, bit: 5000 }], 6000)?.saat).toBe(1);
  });
});

describe('el yazısı', () => {
  const cizgi = (x: number, uzun = 300): [number, number][] => [[x, 50], [x, 50 + uzun]];
  it('boş ya da tek kısa çizgi kabul edilmez', () => {
    expect(() => yaziDenetle([])).toThrow();
    expect(() => yaziDenetle([cizgi(10, 100)])).toThrow();
    expect(() => yaziDenetle('x')).toThrow();
  });
  it('birkaç çizgi kabul edilir ve tamsayıya yuvarlanır', () => {
    const y = yaziDenetle([cizgi(10), cizgi(100), [[200.4, 10], [250.6, 300]]]) as Yazi;
    expect(y).toHaveLength(3);
    expect(y[2][0]).toEqual([200, 10]);
  });
  it('sınır dışı koordinat ve aşırı çizgi reddedilir', () => {
    expect(() => yaziDenetle([cizgi(10), [[1001, 5], [5, 5]]])).toThrow();
    expect(() => yaziDenetle([cizgi(10), [[5, 376], [5, 5]]])).toThrow();
    expect(() => yaziDenetle(Array.from({ length: 61 }, (_, i) => cizgi(i)))).toThrow();
  });
});

describe('yok listeleri', () => {
  it('her ders saatinde katılmayanlar yok yazılır', () => {
    const r = yokListeleri(['1', '2', '3'], [{ no: '1', saat: 1 }, { no: '2', saat: 1 }, { no: '1', saat: 2 }], [1, 2]);
    expect(r.yok1).toEqual(['3']);
    expect(r.yok2).toEqual(['2', '3']);
    expect(r.uyarilar).toEqual([]);
  });
  it('açılmamış ders saati için kimse yok yazılmaz, uyarı verilir', () => {
    const r = yokListeleri(['1', '2'], [{ no: '1', saat: 1 }], [1]);
    expect(r.yok1).toEqual(['2']);
    expect(r.yok2).toEqual([]);
    expect(r.uyarilar.join(' ')).toContain('2. ders için yoklama açılmadı');
  });
});

describe('açılmamış ders saati', () => {
  it('kayıtlı yoklamadaki yok listesi korunur, açılan saat online sonuçla gelir', () => {
    const r = acilmayanSaatleriKoru({ yok1: ['2'], yok2: [] }, [1], { yok1: ['3'], yok2: ['1', '9'] }, ['1', '2', '3']);
    expect(r).toEqual({ yok1: ['2'], yok2: ['1'] });
  });
  it('kayıt yoksa açılmamış saat boş kalır', () => {
    expect(acilmayanSaatleriKoru({ yok1: [], yok2: [] }, [2], null, ['1'])).toEqual({ yok1: [], yok2: [] });
  });
});

describe('şüpheler', () => {
  it('aynı cihazdan aynı ders saatinde iki öğrenci işaretlenir', () => {
    const s = supheler([
      { no: '1', saat: 1, cihaz: 'x', gec: false }, { no: '2', saat: 1, cihaz: 'x', gec: false },
      { no: '3', saat: 2, cihaz: 'y', gec: false }, { no: '3', saat: 1, cihaz: 'y', gec: false }
    ]);
    expect(s['1'].join(' ')).toContain('2');
    expect(s['2'].join(' ')).toContain('1');
    expect(s['3'] ?? []).toEqual([]);
  });
  it('geç kod işaretlenir', () => {
    expect(supheler([{ no: '5', saat: 2, cihaz: 'z', gec: true }])['5'].join(' ')).toContain('Geç kod');
  });
});

describe('online yoklama açılabilir mi', () => {
  const B = '2026-12-08';
  it('bugünkü ders her zaman açılır', () => {
    expect(onlineAcilabilir('2026-12-08', B, { durum: 'Yapıldı' }, false)).toBeNull();
  });
  it('ileri tarihli ders açılmaz', () => {
    expect(onlineAcilabilir('2026-12-09', B, null, false)).toContain('İleri tarihli');
  });
  it('geçmişte yoklaması girilmemiş ya da yapılmadı işaretli ders açılır', () => {
    expect(onlineAcilabilir('2026-12-01', B, null, false)).toBeNull();
    expect(onlineAcilabilir('2026-12-01', B, { durum: 'Yapılmadı' }, false)).toBeNull();
  });
  it('geçmişte yoklaması girilmiş ders açılmaz; daha önce online açıldıysa açılır', () => {
    expect(onlineAcilabilir('2026-12-01', B, { durum: 'Yapıldı' }, false)).toContain('girilmiş');
    expect(onlineAcilabilir('2026-12-01', B, { durum: 'Yapıldı' }, true)).toBeNull();
  });
});
