'use client';

import { useEffect, useState } from 'react';
import type { OdevBilgisi } from '@/lib/tipler';

type Ders = OdevBilgisi['dersler'][number];
type Odev = Ders['odevler'][number];
const sayi = (n: number) => String(n).replace('.', ',');

function Sonuc({ o }: { o: Odev }) {
  if (!o.deger) return <span className="ov-s bos">Girilmedi</span>;
  if (o.tur === 'not') return <span className="ov-s puan"><b>{sayi(Number(o.deger))}</b><small>/{o.max}</small></span>;
  if (o.deger === '+') return <span className="ov-s yapti">Yaptın</span>;
  if (o.deger === 'Y') return <span className="ov-s yarim">Yarım</span>;
  return <span className="ov-s yapmadi">Yapmadın</span>;
}

/** Bir dersin kartı: özet (yapılan, not ortalaması) ve ödevler; ilk 5 ödev açık, gerisi "tümünü göster" ile. */
function DersKarti({ d }: { d: Ders }) {
  const [tumu, setTumu] = useState(false);
  const liste = tumu ? d.odevler : d.odevler.slice(0, 5);
  return (
    <div className="dv-ders">
      <div className="dv-satir"><span className="dv-ad">{d.ders}</span>
        <span className="dv-sayi">{d.notOrt != null ? <>Ort. {sayi(d.notOrt)}</> : `${d.odevler.length} ödev`}</span></div>
      <div className="ov-ozet">
        {d.artiSayi > 0 && <span>Yapılan <b>{sayi(d.yapti)}/{d.artiSayi}</b></span>}
        {d.notSayi > 0 && <span>Puanlı <b>{d.notSayi}</b></span>}
        <span>Toplam <b>{d.odevler.length}</b> ödev</span>
      </div>
      <ul className="ov-liste">{liste.map((o, i) => (
        <li key={i}><div className="ov-l-sol"><span className="ov-l-ad">{o.baslik}</span><span className="ov-l-tarih">{o.tarih || 'Tarihsiz'}</span></div><Sonuc o={o} /></li>
      ))}</ul>
      {d.odevler.length > 5 && <button type="button" className="ov-tumu" onClick={() => setTumu(!tumu)}>{tumu ? 'Daha az göster' : `Tüm ödevler (${d.odevler.length})`}</button>}
    </div>
  );
}

/** Çizelge hücresi: puan çubuğuyla (100 üzerinden) ya da işaretle. */
function CizelgeSonuc({ o }: { o: Odev }) {
  if (!o.deger) return <span className="ov-c-bos">—</span>;
  if (o.tur === 'not') {
    const y = Math.max(0, Math.min(100, (Number(o.deger) / (o.max || 100)) * 100));
    return (
      <span className="ov-c-puan"><span><b>{sayi(Number(o.deger))}</b><small>/{o.max}</small></span>
        <i className="ov-c-cubuk" aria-hidden="true"><i style={{ width: y + '%', background: y >= 70 ? '#16a34a' : y >= 50 ? '#f59e0b' : '#dc2626' }} /></i></span>
    );
  }
  return <Sonuc o={o} />;
}

/** Bir dersin çizelgesi: ödevler tarih sırasıyla, sonuç ve dersin özeti. */
function DersCizelgesi({ d }: { d: Ders }) {
  const liste = d.odevler.slice().reverse();   // eskiden yeniye
  return (
    <div className="dv-ders">
      <div className="dv-satir"><span className="dv-ad">{d.ders}</span>
        <span className="dv-sayi">{d.notOrt != null ? <>Ort. {sayi(d.notOrt)}</> : `${d.odevler.length} ödev`}</span></div>
      <div className="ov-cizelge-kap">
        <table className="ov-cizelge">
          <thead><tr><th>#</th><th>Ödev</th><th>Sonuç</th></tr></thead>
          <tbody>{liste.map((o, i) => (
            <tr key={i}><td className="ov-c-no">{i + 1}</td>
              <td><div className="ov-l-sol"><span className="ov-l-ad">{o.baslik}</span><span className="ov-l-tarih">{o.tarih || 'Tarihsiz'}</span></div></td>
              <td className="ov-c-sonuc"><CizelgeSonuc o={o} /></td></tr>
          ))}</tbody>
          <tfoot>
            {d.notSayi > 0 && <tr><td /><td>Not ortalaman ({d.notSayi} puanlı ödev)</td><td className="ov-c-sonuc"><b>{d.notOrt != null ? sayi(d.notOrt) : '—'}</b></td></tr>}
            {d.artiSayi > 0 && <tr><td /><td>Yapılan ödev</td><td className="ov-c-sonuc"><b>{sayi(d.yapti)}/{d.artiSayi}</b></td></tr>}
          </tfoot>
        </table>
      </div>
    </div>
  );
}

const GORUNUM_ANAHTAR = 'hz-odev-gorunum';

/** "Ödevlerim": ders ders ödevler ve öğrencinin işareti ya da puanı; liste ya da çizelge olarak. */
export function Odevlerim({ o }: { o: OdevBilgisi | null | undefined }) {
  const [gorunum, setGorunumHam] = useState<'liste' | 'cizelge'>('liste');
  useEffect(() => { try { if (localStorage.getItem(GORUNUM_ANAHTAR) === 'cizelge') setGorunumHam('cizelge'); } catch { /* yok say */ } }, []);
  const setGorunum = (g: 'liste' | 'cizelge') => { setGorunumHam(g); try { localStorage.setItem(GORUNUM_ANAHTAR, g); } catch { /* yok say */ } };
  if (!o?.dersler.length) return <><div className="bl-baslik">Ödevlerim</div><div className="bl-bos">Henüz verilen bir ödev yok. Öğretmenlerin ödev verdikçe ve notlarını girdikçe burada göreceksin.</div></>;
  return (
    <>
      <div className="ov-baslik-satir">
        <div className="bl-baslik">Ödevlerim</div>
        <div className="ov-gorunum" role="tablist" aria-label="Görünüm">
          {([['liste', 'Liste'], ['cizelge', 'Çizelge']] as const).map(([k, et]) => (
            <button key={k} type="button" role="tab" aria-selected={gorunum === k} className={gorunum === k ? 'sec' : ''} onClick={() => setGorunum(k)}>{et}</button>
          ))}
        </div>
      </div>
      <div className="dv-ust">Notlar öğretmenin girdiği anda burada görünür. Puanlı ödevlerin ortalaması 100 üzerinden hesaplanır; yarım yapılan ödev yarım sayılır.</div>
      {o.dersler.map(d => gorunum === 'cizelge' ? <DersCizelgesi key={d.ders} d={d} /> : <DersKarti key={d.ders} d={d} />)}
    </>
  );
}

/** "Bugün" sayfasındaki özet kartı: puanlı ödevlerin genel ortalaması ya da son ödev. */
export function OdevOzeti({ o, ac }: { o: OdevBilgisi | null | undefined; ac: () => void }) {
  if (!o?.dersler.length) return null;
  const hepsi = o.dersler.flatMap(d => d.odevler.map(x => ({ ...x, ders: d.ders })));
  const puanlar = hepsi.filter(x => x.tur === 'not' && x.deger).map(x => (Number(x.deger) / (x.max || 100)) * 100);
  const son = hepsi.filter(x => x.deger).sort((a, b) => b.iso.localeCompare(a.iso))[0];
  const ort = puanlar.length ? Math.round((puanlar.reduce((t, x) => t + x, 0) / puanlar.length) * 10) / 10 : null;
  return (
    <button type="button" className="op-ozet" onClick={ac}>
      <span className="op-ozet-et">Ödevler</span>
      <span className="op-ozet-deger">{ort != null ? sayi(ort) : hepsi.length + ' ödev'}</span>
      <span className="op-ozet-alt">{ort != null ? 'Ödev notu ortalaman' : 'Notlar girildikçe görünür'}{son ? ` · Son: ${son.ders}` : ''}</span>
    </button>
  );
}
