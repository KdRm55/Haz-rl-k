'use client';

/** Hoca ekranı · online ders yoklaması: ders saati başına pencere açılır, kod Meet'te paylaşılır, sonra gözden geçirilip kaydedilir. */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onlineAcIslemi, onlineDurumIslemi, onlineGozdenIslemi, onlineKaydetIslemi, onlineYaziGecmisiIslemi, pencereBaslatIslemi, pencereDegistirIslemi
} from '@/app/hoca/islemler';
import type { Sonuc } from '@/lib/islem-sonucu';
import type { OnlineDurum, OnlineGozden } from '@/lib/online-yoklama';
import { kodUret, suAnAcik, type Saat, type Yazi } from '@/lib/online-yoklama-kurallari';
import type { OturumGirdisi } from '@/lib/yoklama';
import { YaziGorunumu } from './YaziGorunumu';

const bugunIstanbul = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
const sure = (sn: number) => Math.floor(sn / 60) + ':' + String(sn % 60).padStart(2, '0');

function Gecmis({ no, yetkiHatasi }: { no: string; yetkiHatasi: (r: Sonuc<unknown>) => boolean }) {
  const [l, setL] = useState<{ tarih: string; ders: string; saat: Saat; yazi: Yazi }[] | string | null>(null);
  useEffect(() => {
    let iptal = false;
    onlineYaziGecmisiIslemi(no).then(r => { if (iptal || yetkiHatasi(r)) return; setL(r.ok ? r.veri : r.hata); });
    return () => { iptal = true; };
  }, [no, yetkiHatasi]);
  if (l === null) return <div className="oy-gecmis">Okunuyor…</div>;
  if (typeof l === 'string') return <div className="oy-gecmis">{l}</div>;
  if (!l.length) return <div className="oy-gecmis">Önceki online yoklama yok.</div>;
  return (
    <div className="oy-gecmis">
      {l.map((x, i) => <figure key={i}><YaziGorunumu yazi={x.yazi} baslik={`${no} · ${x.tarih} ${x.ders}`} genislik={120} /><figcaption>{x.tarih} · {x.ders} · {x.saat}. ders</figcaption></figure>)}
    </div>
  );
}

function Gozden({ id, g, yetkiHatasi, kaydedildi, geri }: {
  id: number; g: OnlineGozden; yetkiHatasi: (r: Sonuc<unknown>) => boolean; kaydedildi: (m: string) => void; geri: () => void;
}) {
  const [satirlar, setSatirlar] = useState(() => g.satirlar.map(s => ({ no: s.no, y1: g.yok1.includes(s.no), y2: g.yok2.includes(s.no) })));
  const [acik, setAcik] = useState('');
  const [mesaj, setMesaj] = useState('');
  const [bekliyor, setBekliyor] = useState(false);
  const degis = (no: string, f: 'y1' | 'y2', v: boolean) => setSatirlar(l => l.map(s => (s.no === no ? { ...s, [f]: v } : s)));
  async function kaydet() {
    setBekliyor(true); setMesaj('');
    const r = await onlineKaydetIslemi(id, { yok1: satirlar.filter(s => s.y1).map(s => s.no), yok2: satirlar.filter(s => s.y2).map(s => s.no), oncekiSurum: g.mevcutSurum });
    setBekliyor(false);
    if (yetkiHatasi(r)) return;
    if (!r.ok) { setMesaj(r.hata); return; }
    kaydedildi(`Online yoklama kaydedildi (${r.veri.zaman}). ` + (r.veri.gelmeyen ? r.veri.gelmeyen + ' öğrenci gelmedi.' : 'Herkes geldi.'));
  }
  const yok = satirlar.filter(s => s.y1 || s.y2).length;
  return (
    <div className="oy-gozden">
      {g.uyarilar.map(u => <div key={u} className="oy-uyari">{u}</div>)}
      {g.disari.length > 0 && <div className="oy-uyari">Sınıf listesinde olmayan katılım: {g.disari.join(', ')} (kaydedilmez).</div>}
      <div className="yk-tablo-kap">
        <table className="yk-tablo oy-tablo">
          <thead><tr><th>No</th><th>Adı Soyadı</th><th className="c">1. ders</th><th className="c">2. ders</th><th>El yazısı</th></tr></thead>
          <tbody>{g.satirlar.map(s => {
            const d = satirlar.find(x => x.no === s.no)!, adi = (s.adi + ' ' + s.soyadi).trim();
            return (
              <tr key={s.no} className={d.y1 || d.y2 ? 'yok' : ''}>
                <td className="no">{s.no}</td>
                <td>{adi}{s.supheler.map(m => <span key={m} className="oy-suphe">{m}</span>)}</td>
                {(['y1', 'y2'] as const).map((f, k) => (
                  <td key={f} className="c"><label className="yk-onay"><input type="checkbox" checked={!d[f]} aria-label={`${adi} ${k + 1}. ders`}
                    onChange={e => degis(s.no, f, !e.target.checked)} /><span>{d[f] ? 'Yok' : 'Geldi'}</span></label></td>
                ))}
                <td>
                  <span className="oy-yazilar">
                    <YaziGorunumu yazi={s.yazi1} baslik={`${s.no} · 1. ders`} genislik={110} />
                    <YaziGorunumu yazi={s.yazi2} baslik={`${s.no} · 2. ders`} genislik={110} />
                  </span>
                  {(s.yazi1 || s.yazi2) && <button type="button" className="oy-bag" onClick={() => setAcik(a => (a === s.no ? '' : s.no))}>
                    {acik === s.no ? 'Gizle' : 'Önceki yazıları'}</button>}
                  {acik === s.no && <Gecmis no={s.no} yetkiHatasi={yetkiHatasi} />}
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <div className="yk-mesaj" role="status" aria-live="polite">{mesaj && <div className="hata">{mesaj}</div>}</div>
      <div className="yk-cubuk">
        <span className="yk-sayac">{satirlar.length} öğrenci · {yok ? <span className="k">{yok} öğrenci en az bir saat yok</span> : 'herkes geldi'}</span>
        <span className="yk-dug">
          <button type="button" className="btn btn-secondary" onClick={geri}>Geri</button>
          <button type="button" className="btn btn-primary" disabled={bekliyor} onClick={kaydet}>{bekliyor ? 'Kaydediliyor…' : 'Yoklamaya kaydet'}</button>
        </span>
      </div>
    </div>
  );
}

export function OnlineYoklama({ oturum, yetkiHatasi, kapat, kaydedildi }: {
  oturum: OturumGirdisi; yetkiHatasi: (r: Sonuc<unknown>) => boolean; kapat: () => void; kaydedildi: (m: string) => void;
}) {
  const [d, setD] = useState<OnlineDurum | string>('Online yoklama hazırlanıyor…');
  const [fark, setFark] = useState(0);
  const [simdi, setSimdi] = useState(() => Date.now());
  const [kod, setKod] = useState('');
  const [g, setG] = useState<OnlineGozden | null>(null);
  const [mesaj, setMesaj] = useState('');
  const kodRef = useRef<HTMLDivElement>(null);

  const al = useCallback((r: Sonuc<OnlineDurum>) => {
    if (yetkiHatasi(r)) return;
    if (!r.ok) { setMesaj(r.hata); if (typeof d === 'string') setD(r.hata); return; }
    setMesaj('');
    setFark(r.veri.sunucuZamani - Date.now());
    setD(r.veri);
  }, [yetkiHatasi, d]);

  useEffect(() => { onlineAcIslemi(oturum).then(al); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setSimdi(Date.now()), 1000); return () => clearInterval(t); }, []);

  const durum = typeof d === 'object' ? d : null;
  const an = simdi + fark;
  const acik = durum ? suAnAcik(durum.pencereler, an) : null;
  const dilim = Math.floor(an / 30_000);
  useEffect(() => {
    if (!durum || !acik) { setKod(''); return; }
    let iptal = false;
    kodUret(durum.gizli, an).then(k => { if (!iptal) setKod(k); });
    return () => { iptal = true; };
  }, [durum?.gizli, !!acik, dilim]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Pencere açıkken katılım sayısı 5 sn'de bir
  useEffect(() => {
    if (!durum || !acik) return;
    const t = setInterval(() => onlineDurumIslemi(durum.id).then(al), 5000);
    return () => clearInterval(t);
  }, [durum?.id, !!acik, al]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!durum) return <section className="yk-editor"><div className="yk-ozet" style={{ margin: 18 }}>{d as string}</div>
    <div className="yk-cubuk"><span /><span className="yk-dug"><button type="button" className="btn btn-secondary" onClick={kapat}>Kapat</button></span></div></section>;

  const o = durum.oturum;
  const baslat = async (s: Saat) => {
    const p = durum.pencereler.find(x => x.saat === s);
    if (p && !confirm(`${s}. ders yoklaması daha önce açıldı. Yeniden açılsın mı? (Önceki katılımlar korunur.)`)) return;
    al(await pencereBaslatIslemi(durum.id, s));
  };
  const kalan = acik ? Math.max(0, Math.round((acik.bit - an) / 1000)) : 0;
  const tamEkran = () => { const el = kodRef.current; if (!el) return; if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.(); };
  async function gozden() {
    const r = await onlineGozdenIslemi(durum!.id);
    if (yetkiHatasi(r)) return;
    if (!r.ok) { setMesaj(r.hata); return; }
    setG(r.veri);
  }

  return (
    <section className="yk-editor oy" aria-labelledby="oyBaslik">
      <div className="yk-ed-bas">
        <h3 id="oyBaslik">Online yoklama · {o.sinif} · {o.ders}</h3>
        <div className="yk-alt">{o.tarih}{o.saat ? ' · ' + o.saat : ''} · {o.hoca}{o.tur === 'Telafi' && <> · <strong>Telafi</strong></>}{durum.kapandi && <> · <strong>Kaydedildi</strong></>}</div>
        {o.iso < bugunIstanbul() && <div className="oy-uyari" style={{ margin: '8px 0 0' }}>Geçmiş dersin online telafisi: yoklama şimdi alınır, sonuç {o.tarih} tarihli derse yazılır.</div>}
      </div>
      {g ? <Gozden id={durum.id} g={g} yetkiHatasi={yetkiHatasi} geri={() => setG(null)} kaydedildi={m => { setG(null); onlineDurumIslemi(durum.id).then(al); kaydedildi(m); }} /> : (
        <>
          <p className="oy-bilgi">Her ders saati için yoklamayı dersin istediğiniz bir anında başlatın ve bu ekranı Meet&apos;te paylaşın. Öğrenciler
            kendi hesaplarıyla siteye girip ekrandaki kodu yazar ve öğrenci numaralarını el yazısıyla yazar. Kod 30 saniyede bir değişir.</p>
          <div className="oy-dugmeler">
            {([1, 2] as Saat[]).map(s => {
              const p = durum.pencereler.find(x => x.saat === s);
              return <button key={s} type="button" className={'btn ' + (acik?.saat === s ? 'btn-secondary' : 'btn-primary')} disabled={!!acik} onClick={() => baslat(s)}>
                {s}. ders yoklamasını {p ? 'yeniden ' : ''}başlat <small>({durum.katilan[s]}/{durum.toplam} katıldı)</small></button>;
            })}
          </div>
          {acik && (
            <div className="oy-kod-kap" ref={kodRef}>
              <div className="oy-kod-ust">{o.sinif} · {o.ders} · {acik.saat}. ders yoklaması</div>
              <div className="oy-kod" aria-live="off">{kod || '····'}</div>
              <div className="oy-kod-alt">Siteye girip bu kodu yazın, numaranızı el yazınızla yazın · Kalan süre {sure(kalan)} · Katılan {durum.katilan[acik.saat]}/{durum.toplam}</div>
              <div className="oy-kod-dug">
                <button type="button" className="btn btn-secondary" onClick={tamEkran}>Tam ekran</button>
                <button type="button" className="btn btn-secondary" onClick={async () => al(await pencereDegistirIslemi(durum.id, 1))}>+1 dk</button>
                <button type="button" className="btn btn-tehlike" onClick={async () => al(await pencereDegistirIslemi(durum.id, 0))}>Kapat</button>
              </div>
            </div>
          )}
          <div className="yk-mesaj" role="status" aria-live="polite">{mesaj && <div className="hata">{mesaj}</div>}</div>
          <div className="yk-cubuk">
            <span className="yk-sayac">1. ders: {durum.katilan[1]} · 2. ders: {durum.katilan[2]} katılım</span>
            <span className="yk-dug">
              <button type="button" className="btn btn-secondary" onClick={kapat}>Kapat</button>
              <button type="button" className="btn btn-primary" disabled={!!acik || !durum.pencereler.length} onClick={gozden}
                title={acik ? 'Önce açık yoklamayı kapatın' : undefined}>Gözden geçir ve kaydet</button>
            </span>
          </div>
        </>
      )}
    </section>
  );
}
