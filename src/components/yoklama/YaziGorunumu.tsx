/** Online yoklamada öğrencinin el yazısı (çizgi koordinatları, 0–1000 × 0–375) SVG olarak. */
import { YAZI_BOY, YAZI_EN, type Yazi } from '@/lib/online-yoklama-kurallari';

export function YaziGorunumu({ yazi, baslik, genislik = 150 }: { yazi?: Yazi; baslik: string; genislik?: number }) {
  if (!yazi?.length) return <span className="oy-yazi bos" style={{ width: genislik }}>—</span>;
  return (
    <svg className="oy-yazi" viewBox={`0 0 ${YAZI_EN} ${YAZI_BOY}`} width={genislik} height={Math.round(genislik * YAZI_BOY / YAZI_EN)} role="img" aria-label={baslik}>
      <title>{baslik}</title>
      {yazi.map((c, i) => c.length === 1
        ? <circle key={i} cx={c[0][0]} cy={c[0][1]} r={9} fill="currentColor" />
        : <polyline key={i} points={c.map(n => n.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
}
