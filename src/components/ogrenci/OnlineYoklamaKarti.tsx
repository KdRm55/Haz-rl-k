'use client';

/** Öğrenci paneli · online ders yoklaması: hoca yoklamayı açınca kart çıkar; öğrenci numarasını el yazısıyla yazar, ekrandaki kodu girer. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { onlineKatilIslemi, onlinePencereIslemi } from '@/app/ogrenci-islemleri';
import type { OgrenciOnlinePencere } from '@/lib/online-yoklama';
import { YAZI_BOY, YAZI_EN, type Yazi } from '@/lib/online-yoklama-kurallari';

const SORGU_MS = 15_000;
type Pencere = NonNullable<OgrenciOnlinePencere>;

function CizimAlani({ yazi, setYazi, kilitli }: { yazi: Yazi; setYazi: (y: Yazi) => void; kilitli: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cizgi = useRef<[number, number][] | null>(null);
  const yaziRef = useRef(yazi);
  yaziRef.current = yazi;

  // Çizgileri yeniden çiz (ilk açılış, temizleme, boyut değişimi)
  const ciz = useCallback(() => {
    const c = ref.current; if (!c) return;
    const o = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * o)) { c.width = Math.round(w * o); c.height = Math.round(h * o); }
    const x = c.getContext('2d')!;
    x.setTransform(c.width / YAZI_EN, 0, 0, c.height / YAZI_BOY, 0, 0);
    x.clearRect(0, 0, YAZI_EN, YAZI_BOY);
    x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 14; x.strokeStyle = '#1e293b'; x.fillStyle = '#1e293b';
    for (const l of [...yaziRef.current, ...(cizgi.current ? [cizgi.current] : [])]) {
      x.beginPath();
      if (l.length === 1) { x.arc(l[0][0], l[0][1], 7, 0, Math.PI * 2); x.fill(); continue; }
      l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
      x.stroke();
    }
  }, []);
  useEffect(() => { ciz(); }, [yazi, ciz]);
  useEffect(() => { window.addEventListener('resize', ciz); return () => window.removeEventListener('resize', ciz); }, [ciz]);

  const nokta = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    const k = (v: number, en: number) => Math.max(0, Math.min(en, Math.round(v)));
    return [k((e.clientX - r.left) / r.width * YAZI_EN, YAZI_EN), k((e.clientY - r.top) / r.height * YAZI_BOY, YAZI_BOY)];
  };
  return (
    <canvas ref={ref} className="oyk-cizim" aria-label="Öğrenci numaranı buraya parmağınla yaz"
      onPointerDown={e => { if (kilitli) return; e.currentTarget.setPointerCapture(e.pointerId); cizgi.current = [nokta(e)]; ciz(); }}
      onPointerMove={e => { if (!cizgi.current) return; const n = nokta(e), s = cizgi.current[cizgi.current.length - 1]; if (Math.hypot(n[0] - s[0], n[1] - s[1]) >= 4) { cizgi.current.push(n); ciz(); } }}
      onPointerUp={() => { if (!cizgi.current) return; const l = cizgi.current; cizgi.current = null; if (yaziRef.current.length < 60) setYazi([...yaziRef.current, l]); }}
      onPointerCancel={() => { cizgi.current = null; ciz(); }} />
  );
}

function Kart({ p, yenile }: { p: Pencere; yenile: () => void }) {
  const [yazi, setYazi] = useState<Yazi>([]);
  const [kod, setKod] = useState('');
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, setBekliyor] = useState(false);
  const [kalan, setKalan] = useState(p.kalanSn);
  useEffect(() => {
    const bitis = Date.now() + p.kalanSn * 1000;
    const t = setInterval(() => setKalan(Math.max(0, Math.round((bitis - Date.now()) / 1000))), 1000);
    return () => clearInterval(t);
  }, [p.kalanSn]);

  async function gonder() {
    if (!yazi.length) { setMesaj({ ok: false, metin: 'Önce numaranı kutuya el yazınla yaz.' }); return; }
    if (!/^\d{4}$/.test(kod)) { setMesaj({ ok: false, metin: 'Ekrandaki 4 haneli kodu yaz.' }); return; }
    setBekliyor(true); setMesaj(null);
    const r = await onlineKatilIslemi({ id: p.id, kod, yazi });
    setBekliyor(false);
    setMesaj({ ok: r.ok, metin: r.mesaj });
    if (!r.ok) setKod('');
    yenile();   // alındı / kilitlendi durumu hemen görünsün
  }

  const ust = <div className="oyk-ust"><b>Online yoklama</b><span>{p.ders}{p.gecmisTarih ? ` · ${p.gecmisTarih} dersi (telafi)` : ''} · {p.sinif} · {p.saat}. ders</span></div>;
  if (p.alindi) return <section className="op-kart oyk tamam">{ust}<div className="oyk-mesaj ok">Katılımın alındı ✓ ({p.saat}. ders)</div></section>;
  if (p.kilitli) return <section className="op-kart oyk">{ust}<div className="oyk-mesaj hata">Çok fazla hatalı kod girdin. Hocana bildir.</div></section>;
  return (
    <section className="op-kart oyk" aria-labelledby="oykBaslik">
      {ust}
      <div className="oyk-sure" id="oykBaslik">Kalan süre: {Math.floor(kalan / 60)}:{String(kalan % 60).padStart(2, '0')}</div>
      <label className="oyk-etiket">1. Öğrenci numaranı kendi el yazınla yaz</label>
      <CizimAlani yazi={yazi} setYazi={setYazi} kilitli={bekliyor} />
      <button type="button" className="oyk-temizle" onClick={() => setYazi([])} disabled={!yazi.length}>Temizle</button>
      <label className="oyk-etiket" htmlFor="oykKod">2. Meet&apos;te ekrandaki kodu yaz</label>
      <div className="oyk-gonder">
        <input id="oykKod" className="oyk-kod" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="····" value={kod}
          onChange={e => setKod(e.target.value.replace(/\D/g, '').slice(0, 4))} onKeyDown={e => { if (e.key === 'Enter') gonder(); }} />
        <button type="button" className="oyk-dugme" disabled={bekliyor || kalan === 0} onClick={gonder}>{bekliyor ? 'Gönderiliyor…' : 'Gönder'}</button>
      </div>
      <div role="status" aria-live="polite">{mesaj && <div className={'oyk-mesaj ' + (mesaj.ok ? 'ok' : 'hata')}>{mesaj.metin}</div>}</div>
    </section>
  );
}

export function OnlineYoklamaKarti() {
  const [p, setP] = useState<OgrenciOnlinePencere>(null);
  const [hata, setHata] = useState('');
  const sor = useCallback(async () => {
    const r = await onlinePencereIslemi();
    if (r.ok) { setHata(''); setP(r.pencere); } else setHata(r.mesaj);
  }, []);
  useEffect(() => {
    sor();
    const t = setInterval(() => { if (document.visibilityState === 'visible') sor(); }, SORGU_MS);
    const g = () => { if (document.visibilityState === 'visible') sor(); };
    document.addEventListener('visibilitychange', g);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', g); };
  }, [sor]);
  if (hata && !p) return null;
  if (!p) return null;
  // Aynı pencere açık kaldıkça kart (yazı ve kod) korunur; yeni pencerede sıfırlanır
  return <Kart key={p.id + ':' + p.saat} p={p} yenile={sor} />;
}
