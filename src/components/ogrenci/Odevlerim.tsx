'use client';

import { useState } from 'react';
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

/** "Ödevlerim": ders ders ödevler ve öğrencinin işareti ya da puanı. */
export function Odevlerim({ o }: { o: OdevBilgisi | null | undefined }) {
  if (!o?.dersler.length) return <><div className="bl-baslik">Ödevlerim</div><div className="bl-bos">Henüz verilen bir ödev yok. Öğretmenlerin ödev verdikçe ve notlarını girdikçe burada göreceksin.</div></>;
  return (
    <>
      <div className="bl-baslik">Ödevlerim</div>
      <div className="dv-ust">Notlar öğretmenin girdiği anda burada görünür. Puanlı ödevlerin ortalaması 100 üzerinden hesaplanır; yarım yapılan ödev yarım sayılır.</div>
      {o.dersler.map(d => <DersKarti key={d.ders} d={d} />)}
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
