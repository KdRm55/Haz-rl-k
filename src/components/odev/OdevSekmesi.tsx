'use client';

/**
 * Ödevler: ders + sınıf seçilir; ödev eklenir, öğrencilere işaret (+ / Y / -) ya da puan girilir, çizelge görülür.
 * Yönetim panelinde ve hoca ekranında aynı bileşen; öğretim elemanı yalnızca kendi derslerini görür (yetki sunucuda).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  odevDefterAktarIslemi, odevDefteriIslemi, odevDefterOnizleIslemi, odevDurumIslemi, odevKaydetIslemi, odevNotKaydetIslemi, odevSilIslemi
} from '@/app/yonetim/islemler';
import type { OdevDefteri, OdevDurum } from '@/lib/odev';
import { ISARET_ADI, odevDegerGoster, odevDegerOku, odevOzeti, type OdevTuru } from '@/lib/odev-kurallari';
import { dosyaOku, xlsxIndir } from '@/lib/dosya-oku';
import { basNorm } from '@/lib/metin';
import { Mesaj, OzetKutu, useCagir, useVeri, Yukleniyor, type MesajDurumu } from '@/components/yonetim/ortak';

type Odev = OdevDefteri['odevler'][number];
type Grup = OdevDurum['gruplar'][number];
const GRUP_ANAHTAR = 'hz-odev-grup';
const gk = (g: { ders: string; sinif: string }) => g.ders + '\u0000' + g.sinif;
const bugun = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const tarihTR = (iso: string) => (iso ? iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4) : 'tarihsiz');
const ortYaz = (n: number | null) => (n == null ? '—' : String(n).replace('.', ','));

const ODEV_CSS = `
.od-ust{display:flex; flex-wrap:wrap; gap:10px; align-items:flex-end; justify-content:space-between;}
.od-ust .alan{flex:1 1 260px; margin:0;}
.od-gorunum{display:flex; gap:6px; flex-wrap:wrap;}
.od-kart{border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; margin-top:10px; background:#fff;}
.od-kart-ust{display:flex; gap:10px; align-items:flex-start; justify-content:space-between; flex-wrap:wrap;}
.od-ad{font-weight:700; color:#1e293b; overflow-wrap:anywhere; min-width:0; flex:1 1 200px;}
.od-meta{font-size:12.5px; color:#64748b; margin-top:2px;}
.od-cip{display:inline-block; font-size:11.5px; font-weight:700; padding:2px 8px; border-radius:999px; background:#eef2ff; color:#3730a3; margin-left:6px; vertical-align:1px;}
.od-cip.not{background:#fff7ed; color:#9a3412;}
.od-sayilar{display:flex; flex-wrap:wrap; gap:6px 12px; font-size:12.5px; color:#475569; margin-top:8px;}
.od-sayilar b{color:#1e293b;}
.od-cubuk{height:6px; border-radius:6px; background:#eef1f6; overflow:hidden; margin-top:8px;}
.od-cubuk > i{display:block; height:100%; background:#16a34a;}
.od-eylem{display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;}
.od-satir{display:flex; align-items:center; gap:10px; padding:8px 0; border-top:1px solid #eef1f6;}
.od-satir.degisti{background:#fdf8ee;}
.od-kim{flex:1 1 auto; min-width:0;}
.od-kim .no{font-family:ui-monospace,monospace; font-size:12px; color:#64748b;}
.od-kim .ad{font-weight:600; color:#1e293b; overflow-wrap:anywhere;}
.od-kim .baska{font-size:11.5px; color:#b45309;}
.od-seg{display:flex; gap:4px; flex:0 0 auto;}
.od-seg button{width:40px; height:36px; margin:0; padding:0; border-radius:9px; border:1px solid #cbd5e1; background:#fff; font-weight:800; font-size:15px; line-height:1; color:#475569; cursor:pointer;}
.od .ozet{display:grid; grid-template-columns:repeat(auto-fit, minmax(72px, 1fr)); gap:8px;}
.od .ozet-kutu{min-width:0; padding:8px 10px; margin:0;}
.od .ozet-kutu .deger{font-size:20px;}
.od-seg button.sec.arti{background:#16a34a; border-color:#16a34a; color:#fff;}
.od-seg button.sec.yarim{background:#f59e0b; border-color:#f59e0b; color:#fff;}
.od-seg button.sec.eksi{background:#dc2626; border-color:#dc2626; color:#fff;}
.od{color-scheme:light;}
.od .od-puan{width:84px !important; flex:0 0 auto; height:40px; margin:0; padding:6px 8px; border:2px solid #cbd5e1; border-radius:9px; background:#fff; color:#1e293b; -webkit-text-fill-color:#1e293b; opacity:1; font-size:16px; font-weight:700; font-family:inherit; text-align:center; font-variant-numeric:tabular-nums;}
.od .od-puan:focus{border-color:var(--brand, #2e3192); outline:none; box-shadow:0 0 0 3px rgba(46,49,146,.12);}
.od .od-puan::placeholder{color:#94a3b8; -webkit-text-fill-color:#94a3b8; font-weight:500; font-size:13px;}
.od .od-satir.degisti .od-puan{border-color:#f59e0b; background:#fffbeb;}
.od-kaydet{position:sticky; bottom:0; background:#fff; padding:10px 0; border-top:1px solid #e2e8f0; display:flex; gap:8px; flex-wrap:wrap; z-index:2;}
.od-cizelge td,.od-cizelge th{white-space:nowrap; text-align:center;}
.od-cizelge td.ad,.od-cizelge th.ad{text-align:left; position:sticky; left:0; background:#fff; z-index:1;}
.od-cizelge th.od-baslik{max-width:120px; white-space:normal; font-size:11.5px; line-height:1.25;}
.od-d-arti{color:#15803d; font-weight:800;} .od-d-yarim{color:#b45309; font-weight:800;} .od-d-eksi{color:#b91c1c; font-weight:800;}
.od-form{display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:10px; margin-top:10px;}
.od-sinif-sec{display:flex; flex-wrap:wrap; gap:6px 14px; margin-top:8px;}
.od-aktar-sayfa{border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; margin-top:10px;}
.od-aktar-sayfa .form-izgara{margin-top:6px;}
`;

/* ---------- Ödev formu ---------- */
function OdevFormu({ grup, gruplar, x, kapat, kaydedildi }: { grup: Grup; gruplar: Grup[]; x: Odev | null; kapat: () => void; kaydedildi: (m: string) => void }) {
  const cagir = useCagir();
  const [baslik, setBaslik] = useState(x?.baslik ?? '');
  const [tarih, setTarih] = useState(x?.tarih || bugun());
  const [tur, setTur] = useState<OdevTuru>(x?.tur ?? 'arti');
  const [max, setMax] = useState(String(x?.max ?? 100));
  const kardes = gruplar.filter(g => basNorm(g.ders) === basNorm(grup.ders));
  const [siniflar, setSiniflar] = useState<string[]>([grup.sinif]);
  const [hata, setHata] = useState('');
  const [bekliyor, setBekliyor] = useState(false);

  async function kaydet() {
    if (x && x.tur !== tur && Object.keys(x.notlar).length && !confirm('Tür değişince bu ödeve girilmiş bütün işaret ve puanlar silinir. Devam edilsin mi?')) return;
    setBekliyor(true);
    const r = await cagir(odevKaydetIslemi({ id: x?.id, ders: grup.ders, siniflar, baslik, tarih, tur, max: Number(max) }));
    setBekliyor(false);
    if (!r.ok) { setHata(r.hata); return; }
    kaydedildi(x ? 'Ödev güncellendi.' + (r.veri.turDegisti ? ' Tür değiştiği için eski işaretler silindi.' : '') : `Ödev ${r.veri.eklenen} sınıfa eklendi.`);
  }

  return (
    <div className="od-kart" style={{ borderColor: '#c7d2fe' }}>
      <div className="od-ad">{x ? 'Ödevi düzenle' : 'Yeni ödev'}</div>
      <div className="od-form">
        <label className="alan">Ödevin adı<input type="text" value={baslik} maxLength={200} onChange={e => setBaslik(e.target.value)} placeholder="Örn: Fil suresi yazımı" autoFocus /></label>
        <label className="alan">Tarih<input type="date" value={tarih} onChange={e => setTarih(e.target.value)} /></label>
        <label className="alan">Tür<select value={tur} onChange={e => setTur(e.target.value as OdevTuru)}>
          <option value="arti">+ / − (yaptı, yarım, yapmadı)</option><option value="not">Not (puan)</option></select></label>
        {tur === 'not' && <label className="alan">En yüksek puan<input type="number" min={1} max={1000} value={max} onChange={e => setMax(e.target.value)} /></label>}
      </div>
      {!x && kardes.length > 1 && (
        <div style={{ marginTop: 10 }}>
          <div className="aciklama" style={{ margin: 0 }}>Hangi sınıflara verilsin? Her sınıfa ayrı ödev açılır, notlar ayrı tutulur.</div>
          <div className="od-sinif-sec">
            <label className="onay" style={{ margin: 0 }}><input type="checkbox" checked={siniflar.length === kardes.length}
              onChange={e => setSiniflar(e.target.checked ? kardes.map(g => g.sinif) : [grup.sinif])} /><span><b>Hepsi</b></span></label>
            {kardes.map(g => (
              <label key={g.sinif} className="onay" style={{ margin: 0 }}><input type="checkbox" checked={siniflar.includes(g.sinif)}
                onChange={e => setSiniflar(l => e.target.checked ? [...l, g.sinif] : l.filter(s => s !== g.sinif))} /><span>{g.sinif}</span></label>
            ))}
          </div>
        </div>
      )}
      {hata && <div className="hata-kutu" style={{ marginTop: 10 }}>{hata}</div>}
      <div className="od-eylem">
        <button className="btn btn-primary" type="button" disabled={bekliyor} onClick={kaydet}>{bekliyor ? 'Kaydediliyor…' : x ? 'Kaydet' : 'Ödevi ekle'}</button>
        <button className="btn btn-secondary" type="button" onClick={kapat}>Vazgeç</button>
      </div>
    </div>
  );
}

/* ---------- Not / işaret girişi ---------- */
function NotGirisi({ d, x, kapat, kaydedildi }: { d: OdevDefteri; x: Odev; kapat: () => void; kaydedildi: (m: string) => void }) {
  const cagir = useCagir();
  const [duzen, setDuzen] = useState<Record<string, string>>({});
  const [ara, setAra] = useState('');
  const [filtre, setFiltre] = useState<'tum' | 'bos'>('tum');
  const [hata, setHata] = useState('');
  const [bekliyor, setBekliyor] = useState(false);
  const girdiler = useRef<Record<string, HTMLInputElement | null>>({});
  const deger = (no: string) => duzen[no] ?? odevDegerGoster(x.notlar[no]);
  const degisen = Object.entries(duzen).filter(([no, v]) => v !== odevDegerGoster(x.notlar[no]));
  const liste = useMemo(() => {
    const q = basNorm(ara);
    return d.ogrenciler.filter(o => (!q || o.no.includes(q.replace(/\s/g, '')) || basNorm(o.adi + ' ' + o.soyadi).includes(q)) && (filtre === 'tum' || !x.notlar[o.no]));
  }, [d, x, ara, filtre]);
  const bos = d.ogrenciler.filter(o => !deger(o.no)).length;
  const oz = odevOzeti(d.ogrenciler.map(o => {
    const v = deger(o.no), m = odevDegerOku(v, x.tur, x.max);
    return { tur: x.tur, max: x.max, deger: m ?? '' };
  }));

  async function kaydet() {
    setBekliyor(true);
    const r = await cagir(odevNotKaydetIslemi(degisen.map(([no, v]) => ({ odevId: x.id, no, deger: v }))));
    setBekliyor(false);
    if (!r.ok) { setHata(r.hata); return; }
    kaydedildi(`${r.veri.yazilan} not kaydedildi${r.veri.silinen ? `, ${r.veri.silinen} not silindi` : ''}.`);
  }
  const sonraki = (no: string) => {
    const i = liste.findIndex(o => o.no === no), s = liste[i + 1];
    if (s) girdiler.current[s.no]?.focus();
  };

  return (
    <div className="od-kart" style={{ borderColor: '#c7d2fe' }}>
      <div className="od-kart-ust">
        <div className="od-ad">{x.baslik}<span className={'od-cip' + (x.tur === 'not' ? ' not' : '')}>{x.tur === 'not' ? `Not / ${x.max}` : '+ / −'}</span>
          <div className="od-meta">{d.sinif} · {d.ders} · {tarihTR(x.tarih)}</div></div>
        <button className="btn btn-secondary btn-kucuk" type="button" onClick={() => { if (!degisen.length || confirm('Kaydedilmemiş değişiklikler silinsin mi?')) kapat(); }}>← Ödevlere dön</button>
      </div>
      <div className="ozet" style={{ marginTop: 10 }}>
        {x.tur === 'arti' ? <>
          <OzetKutu deger={d.ogrenciler.filter(o => odevDegerOku(deger(o.no), 'arti', 0) === '+').length} etiket="yaptı" tur="yeni" />
          <OzetKutu deger={d.ogrenciler.filter(o => odevDegerOku(deger(o.no), 'arti', 0) === 'Y').length} etiket="yarım" />
          <OzetKutu deger={d.ogrenciler.filter(o => odevDegerOku(deger(o.no), 'arti', 0) === '-').length} etiket="yapmadı" tur="uyari" />
        </> : <>
          <OzetKutu deger={oz.notSayi} etiket="girildi" tur="yeni" />
          <OzetKutu deger={ortYaz(oz.notOrt == null ? null : Math.round(oz.notOrt * x.max) / 100)} etiket="ortalama" />
        </>}
        <OzetKutu deger={bos} etiket="boş" />
      </div>
      <div className="filtre" style={{ marginTop: 10 }}>
        <input type="search" placeholder="Numara ya da ad ile ara" value={ara} onChange={e => setAra(e.target.value)} aria-label="Öğrenci ara"
          onKeyDown={e => { if (e.key === 'Enter' && liste[0]) girdiler.current[liste[0].no]?.focus(); }} />
        <select value={filtre} onChange={e => setFiltre(e.target.value as 'tum' | 'bos')} aria-label="Süz"><option value="tum">Tümü ({d.ogrenciler.length})</option><option value="bos">Boş olanlar</option></select>
        {x.tur === 'arti' && bos > 0 && <button className="btn btn-secondary btn-kucuk" type="button"
          onClick={() => setDuzen(v => ({ ...v, ...Object.fromEntries(d.ogrenciler.filter(o => !deger(o.no)).map(o => [o.no, '+'])) }))}>Boşlara + ver</button>}
      </div>
      <div style={{ marginTop: 6 }}>
        {liste.map(o => {
          const v = deger(o.no), farkli = v !== odevDegerGoster(x.notlar[o.no]);
          return (
            <div key={o.no} className={'od-satir' + (farkli ? ' degisti' : '')}>
              <div className="od-kim"><span className="no">{o.no}</span><div className="ad">{o.adi} {o.soyadi}</div>
                {o.baska && <div className="baska">Şimdi {o.baska}</div>}</div>
              {x.tur === 'arti' ? (
                <div className="od-seg" role="group" aria-label={`${o.adi} ${o.soyadi}`}>
                  {([['+', 'arti'], ['Y', 'yarim'], ['-', 'eksi']] as const).map(([k, c]) => (
                    <button key={k} type="button" className={c + (v === k ? ' sec' : '')} title={ISARET_ADI[k]} aria-pressed={v === k}
                      onClick={() => setDuzen(s => ({ ...s, [o.no]: v === k ? '' : k }))}>{k === '-' ? '−' : k}</button>
                  ))}
                </div>
              ) : (
                <input className="od-puan" type="text" inputMode="decimal" value={v} placeholder={`/${x.max}`} aria-label={`${o.adi} ${o.soyadi} puanı`}
                  ref={el => { girdiler.current[o.no] = el; }}
                  onChange={e => setDuzen(s => ({ ...s, [o.no]: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); sonraki(o.no); } }} />
              )}
            </div>
          );
        })}
        {!liste.length && <div className="durum">{d.ogrenciler.length ? 'Eşleşen öğrenci yok.' : 'Bu sınıfta öğrenci yok.'}</div>}
      </div>
      {hata && <div className="hata-kutu" style={{ whiteSpace: 'pre-line' }}>{hata}</div>}
      <div className="od-kaydet">
        <button className="btn btn-primary" type="button" disabled={!degisen.length || bekliyor} onClick={kaydet}>
          {bekliyor ? 'Kaydediliyor…' : degisen.length ? `${degisen.length} değişikliği kaydet` : 'Değişiklik yok'}</button>
        {degisen.length > 0 && <button className="btn btn-secondary" type="button" onClick={() => { setDuzen({}); setHata(''); }}>Geri al</button>}
      </div>
    </div>
  );
}

/* ---------- Çizelge ---------- */
function satirOzeti(d: OdevDefteri, no: string) {
  return odevOzeti(d.odevler.map(o => ({ tur: o.tur, max: o.max, deger: o.notlar[no] })));
}
function Cizelge({ d }: { d: OdevDefteri }) {
  const hucre = (o: Odev, no: string) => {
    const v = o.notlar[no];
    if (!v) return <span style={{ color: '#cbd5e1' }}>·</span>;
    if (o.tur === 'not') return odevDegerGoster(v);
    return <span className={v === '+' ? 'od-d-arti' : v === 'Y' ? 'od-d-yarim' : 'od-d-eksi'}>{v === '-' ? '−' : v}</span>;
  };
  /** "Ödev Defteri" uygulamasının Excel biçimi: o uygulamaya da geri yüklenebilir. */
  async function indir() {
    const artiVar = d.odevler.some(o => o.tur === 'arti');
    const satirlar: (string | number)[][] = [
      ['Ödev', `${d.ders} ${d.sinif}`, ...d.odevler.map(o => o.baslik), 'Yaptı', 'Not ort.'],
      ['Tarih', '', ...d.odevler.map(o => o.tarih), '', ''],
      ['Tür', '', ...d.odevler.map(o => (o.tur === 'not' ? `Not/${o.max}` : '+/-')), 'özet', 'özet'],
      ['No', 'Ad Soyad'],
      ...d.ogrenciler.map(s => {
        const oz = satirOzeti(d, s.no);
        return [/^\d+$/.test(s.no) ? Number(s.no) : s.no, `${s.adi} ${s.soyadi}`.trim(),
          ...d.odevler.map(o => { const v = o.notlar[s.no] ?? ''; return o.tur === 'not' && v ? Number(v) : v; }),
          artiVar ? `${String(oz.yapti).replace('.', ',')}/${oz.artiSayi}` : '', oz.notOrt ?? ''];
      })
    ];
    await xlsxIndir(`Odevler_${d.ders}_${d.sinif}.xlsx`.replace(/\s+/g, '_'), `${d.ders} ${d.sinif}`.slice(0, 28), satirlar, [14, 26, ...d.odevler.map(() => 14), 10, 10]);
  }
  if (!d.odevler.length) return <div className="durum">Henüz ödev yok.</div>;
  return (
    <>
      <div className="dosya-satir" style={{ marginTop: 10 }}>
        <button className="btn btn-secondary btn-kucuk" type="button" onClick={indir}>⬇️ Excel olarak indir</button>
        <span className="hint" style={{ margin: 0, textAlign: 'left' }}>Yaptı: + = 1, Y = 0,5 · Not ort.: 100&apos;lük ölçekte</span>
      </div>
      <div className="table-card"><div className="scroller">
        <table className="od-cizelge">
          <thead><tr><th className="ad">Öğrenci</th>{d.odevler.map(o => <th key={o.id} className="od-baslik" title={o.baslik}>{o.baslik}<div style={{ fontWeight: 400, color: '#64748b' }}>{tarihTR(o.tarih).slice(0, 5)}</div></th>)}<th>Yaptı</th><th>Not ort.</th></tr></thead>
          <tbody>{d.ogrenciler.map(s => {
            const oz = satirOzeti(d, s.no);
            return (
              <tr key={s.no}><td className="ad">{s.adi} {s.soyadi}{s.baska && <span style={{ color: '#b45309', fontSize: 11 }}> · {s.baska}</span>}</td>
                {d.odevler.map(o => <td key={o.id}>{hucre(o, s.no)}</td>)}
                <td>{oz.artiSayi ? `${String(oz.yapti).replace('.', ',')}/${oz.artiSayi}` : '—'}</td><td><b>{ortYaz(oz.notOrt)}</b></td></tr>
            );
          })}</tbody>
        </table>
      </div></div>
    </>
  );
}

/* ---------- Excel'den aktarım ---------- */
type AktarimOnizleme = Extract<Awaited<ReturnType<typeof odevDefterOnizleIslemi>>, { ok: true }>['veri'];
function DefterAktarimi({ bitti }: { bitti: (m: string) => void }) {
  const cagir = useCagir();
  const [sayfalar, setSayfalar] = useState<{ ad: string; satirlar: string[][] }[]>([]);
  const [oniz, setOniz] = useState<AktarimOnizleme | null>(null);
  const [secim, setSecim] = useState<Record<string, string>>({});   // sayfa → ders\0sınıf
  const [durum, setDurum] = useState('');
  const [bekliyor, setBekliyor] = useState(false);

  async function dosya(f: File | undefined) {
    setOniz(null); setDurum('');
    if (!f) return;
    setDurum('Okunuyor…');
    try {
      const k = await dosyaOku(f);
      const s = k.sayfalar.map(ad => ({ ad, satirlar: k.satirlar(ad) }));
      const r = await cagir(odevDefterOnizleIslemi(s));
      if (!r.ok) { setDurum(r.hata); return; }
      setSayfalar(s); setOniz(r.veri); setDurum('');
      setSecim(Object.fromEntries(r.veri.sayfalar.map(x => [x.sayfa, x.ders && x.sinif ? gk(x) : ''])));
    } catch (e) { setDurum('Dosya okunamadı: ' + (e instanceof Error ? e.message : String(e))); }
  }
  async function aktar() {
    const secili = sayfalar.filter(s => secim[s.ad]).map(s => { const [ders, sinif] = secim[s.ad].split('\u0000'); return { ...s, ders, sinif }; });
    if (!secili.length) { setDurum('Her sayfa için ders ve sınıf seçin.'); return; }
    if (!confirm(`${secili.length} sayfa aktarılsın mı? Aynı ad ve tarihteki ödevler birleştirilir; dosyadaki dolu hücreler mevcut notların üzerine yazılır.`)) return;
    setBekliyor(true);
    const r = await cagir(odevDefterAktarIslemi(secili));
    setBekliyor(false);
    if (!r.ok) { setDurum(r.hata); return; }
    const v = r.veri;
    bitti(`Aktarıldı: ${v.yeniOdev} yeni ödev${v.mevcutOdev ? `, ${v.mevcutOdev} ödev zaten vardı` : ''}; ${v.yazilan} not yazıldı${v.ayni ? `, ${v.ayni} not zaten aynıydı` : ''}${v.bulunamayan ? `; sistemde bulunmayan ${v.bulunamayan} öğrenci atlandı` : ''}.`);
  }

  return (
    <div className="od-kart">
      <div className="od-ad">Ödev Defteri dosyasından aktar</div>
      <p className="aciklama" style={{ margin: '4px 0 8px' }}>Ödev Defteri uygulamasının &quot;Excel olarak indir&quot; dosyası. Her sayfa bir şubedir; ders ve sınıf sayfa adından tahmin edilir, değiştirebilirsiniz. Öğrenciler numarayla eşleşir. Var olan notlar silinmez.</p>
      <input type="file" accept=".xlsx" onChange={e => dosya(e.target.files?.[0])} />
      {durum && <div className="hint" style={{ textAlign: 'left', marginTop: 8, whiteSpace: 'pre-line' }}>{durum}</div>}
      {oniz && oniz.sayfalar.map(s => (
        <div key={s.sayfa} className="od-aktar-sayfa">
          <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{s.sayfa}</div>
          <div className="od-meta">{s.odevler.length} ödev · {s.ogrenci} öğrenci · {s.deger} dolu hücre</div>
          <div className="form-izgara">
            <label className="alan">Ders ve sınıf<select value={secim[s.sayfa] ?? ''} onChange={e => setSecim(v => ({ ...v, [s.sayfa]: e.target.value }))}>
              <option value="">— Bu sayfayı atla —</option>{oniz.gruplar.map(g => <option key={gk(g)} value={gk(g)}>{g.ders} · {g.sinif}</option>)}</select></label>
          </div>
          {s.bulunamayan.length > 0 && <div className="uyari-metin" style={{ fontSize: 12.5, marginTop: 6 }}>Sistemde bulunamayan {s.bulunamayan.length} öğrenci atlanacak: {s.bulunamayan.slice(0, 8).map(b => `${b.no} ${b.ad}`).join(', ')}{s.bulunamayan.length > 8 ? '…' : ''}</div>}
          {s.hatalar.length > 0 && <div className="uyari-metin" style={{ fontSize: 12.5, marginTop: 6 }}>Anlaşılamayan {s.hatalar.length} hücre boş sayılacak: {s.hatalar.slice(0, 5).map(h => `satır ${h.satir} "${h.deger}"`).join(', ')}</div>}
        </div>
      ))}
      {oniz && <div className="od-eylem"><button className="btn btn-primary" type="button" disabled={bekliyor} onClick={aktar}>{bekliyor ? 'Aktarılıyor…' : 'Aktar'}</button></div>}
    </div>
  );
}

/* ---------- Ana bileşen ---------- */
export function OdevSekmesi() {
  const cagir = useCagir();
  const { veri: d, yenile: durumYenile, hata } = useVeri(odevDurumIslemi);
  const [secili, setSecili] = useState('');
  const [defter, setDefter] = useState<OdevDefteri | null>(null);
  const [gorunum, setGorunum] = useState<'liste' | 'cizelge' | 'aktar'>('liste');
  const [form, setForm] = useState<{ x: Odev | null } | null>(null);
  const [notGir, setNotGir] = useState<number | null>(null);
  const [mesaj, setMesaj] = useState<MesajDurumu>(null);

  useEffect(() => {
    if (!d || secili) return;
    let s = '';
    try { s = localStorage.getItem(GRUP_ANAHTAR) || ''; } catch { /* yok say */ }
    setSecili(d.gruplar.some(g => gk(g) === s) ? s : d.gruplar[0] ? gk(d.gruplar[0]) : '');
  }, [d, secili]);
  const grup = d?.gruplar.find(g => gk(g) === secili) ?? null;
  const gDers = grup?.ders, gSinif = grup?.sinif;
  const yukle = useCallback(async () => {
    if (!gDers || !gSinif) { setDefter(null); return; }
    const r = await cagir(odevDefteriIslemi(gDers, gSinif));
    if (r.ok) setDefter(r.veri); else setMesaj({ metin: r.hata, hata: true });
  }, [gDers, gSinif, cagir]);
  useEffect(() => { setDefter(null); yukle(); }, [yukle]);

  if (hata) return <div className="hata-kutu">{hata}</div>;
  if (!d) return <Yukleniyor />;
  const sec = (k: string) => { setSecili(k); setForm(null); setNotGir(null); setMesaj(null); try { localStorage.setItem(GRUP_ANAHTAR, k); } catch { /* yok say */ } };
  const bitti = (m: string) => { setMesaj({ metin: m }); setForm(null); setNotGir(null); yukle(); durumYenile(); };
  const odev = defter?.odevler.find(o => o.id === notGir) ?? null;

  async function sil(o: Odev) {
    const n = Object.keys(o.notlar).length;
    if (!confirm(`"${o.baslik}" silinsin mi?${n ? ` Girilmiş ${n} not da silinir.` : ''} Bu geri alınamaz.`)) return;
    const r = await cagir(odevSilIslemi([o.id]));
    if (!r.ok) { setMesaj({ metin: r.hata, hata: true }); return; }
    bitti('Ödev silindi.');
  }

  return (
    <section className="od">
      <style>{ODEV_CSS}</style>
      <div className="adim">
        <div className="bolum-baslik" style={{ margin: '0 0 4px' }}>{d.rol === 'admin' ? 'Ödevler' : 'Ödevlerim'}</div>
        <p className="aciklama">Ders ve sınıf seçin; ödev ekleyip öğrencilere <strong>+ / Y / −</strong> işareti ya da puan girin. Öğrenci kendi ödevlerini ve notlarını kendi ekranında hemen görür.
          {d.rol === 'hoca' && ' Yalnızca ders programında size ait derslerin sınıfları listelenir.'}</p>
        {!d.gruplar.length ? <div className="durum">{d.rol === 'admin' ? 'Ders programında ders bulunamadı.' : 'Size ait ders bulunamadı. Hesabınıza ders atanmış mı, yöneticiye sorun.'}</div> : (
          <div className="od-ust">
            <label className="alan">Ders ve sınıf<select value={secili} onChange={e => sec(e.target.value)}>
              {d.gruplar.map(g => <option key={gk(g)} value={gk(g)}>{g.ders} · {g.sinif}{g.odev ? ` (${g.odev} ödev)` : ''}{d.rol === 'admin' && g.hocalar.length ? ' — ' + g.hocalar.join(', ') : ''}</option>)}
            </select></label>
            <div className="od-gorunum" role="tablist">
              {([['liste', 'Ödevler'], ['cizelge', 'Çizelge'], ['aktar', 'Excel\'den aktar']] as const).map(([k, et]) => (
                <button key={k} type="button" role="tab" aria-selected={gorunum === k} className={'btn btn-kucuk ' + (gorunum === k ? 'btn-primary' : 'btn-secondary')}
                  onClick={() => { setGorunum(k); setForm(null); setNotGir(null); }}>{et}</button>
              ))}
            </div>
          </div>
        )}
      </div>
      <Mesaj m={mesaj} />

      {gorunum === 'aktar' && <DefterAktarimi bitti={m => { setGorunum('liste'); bitti(m); }} />}
      {grup && gorunum !== 'aktar' && !defter && <Yukleniyor />}
      {grup && defter && gorunum === 'cizelge' && <Cizelge d={defter} />}
      {grup && defter && gorunum === 'liste' && (odev ? <NotGirisi d={defter} x={odev} kapat={() => setNotGir(null)} kaydedildi={m => { setMesaj({ metin: m }); setNotGir(null); yukle(); }} /> : (
        <>
          {form ? <OdevFormu grup={grup} gruplar={d.gruplar} x={form.x} kapat={() => setForm(null)} kaydedildi={bitti} />
            : <div className="od-eylem"><button className="btn btn-primary" type="button" onClick={() => setForm({ x: null })}>+ Ödev ekle</button></div>}
          {!defter.odevler.length && !form && <div className="durum">{grup.sinif} · {grup.ders} için henüz ödev yok.</div>}
          {defter.odevler.slice().reverse().map(o => {
            const n = defter.ogrenciler.length, isaretli = defter.ogrenciler.filter(s => o.notlar[s.no]).length;
            const say = (k: string) => defter.ogrenciler.filter(s => o.notlar[s.no] === k).length;
            const oz = odevOzeti(defter.ogrenciler.map(s => ({ tur: o.tur, max: o.max, deger: o.notlar[s.no] })));
            return (
              <div key={o.id} className="od-kart">
                <div className="od-kart-ust">
                  <div className="od-ad">{o.baslik}<span className={'od-cip' + (o.tur === 'not' ? ' not' : '')}>{o.tur === 'not' ? `Not / ${o.max}` : '+ / −'}</span>
                    <div className="od-meta">{tarihTR(o.tarih)}</div></div>
                </div>
                <div className="od-sayilar">
                  {o.tur === 'arti' ? <><span>Yaptı <b>{say('+')}</b></span><span>Yarım <b>{say('Y')}</b></span><span>Yapmadı <b>{say('-')}</b></span></>
                    : <><span>Girildi <b>{isaretli}</b></span><span>Ortalama <b>{ortYaz(oz.notOrt == null ? null : Math.round(oz.notOrt * o.max) / 100)}</b></span></>}
                  <span>Boş <b>{n - isaretli}</b></span>
                </div>
                <div className="od-cubuk" aria-hidden="true"><i style={{ width: n ? `${(isaretli / n) * 100}%` : 0 }} /></div>
                <div className="od-eylem">
                  <button className="btn btn-primary btn-kucuk" type="button" onClick={() => { setNotGir(o.id); setMesaj(null); }}>{o.tur === 'not' ? 'Puan gir' : 'İşaretle'}</button>
                  <button className="btn btn-secondary btn-kucuk" type="button" onClick={() => setForm({ x: o })}>Düzenle</button>
                  <button className="btn btn-secondary btn-kucuk" type="button" onClick={() => sil(o)}>Sil</button>
                </div>
              </div>
            );
          })}
        </>
      ))}
    </section>
  );
}
