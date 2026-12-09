/**
 * Yalın .xlsx yazıcı: bir ya da birden çok sayfa, kalın başlık satırı, sütun genişlikleri; metinler metin olarak (baştaki sıfırlar korunur),
 * sayılar sayı olarak yazılır. Dış kütüphane olarak yalnızca JSZip kullanır.
 */
import JSZip from 'jszip';
import { sutunHarfi } from './aktarim-kurallari';

const kacis = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type XlsxSayfasi = {
  ad: string; satirlar: (string | number)[][]; genislikler?: number[];
  baslikSatiri?: number;   // kalın yazılıp dondurulan baştaki satır sayısı (varsayılan 1)
  sabitSutun?: number;     // dondurulan soldaki sütun sayısı (varsayılan 0)
};

export async function xlsxYaz(sayfaAdi: string, satirlar: (string | number)[][], genislikler: number[] = []): Promise<Uint8Array> {
  return xlsxYazSayfalar([{ ad: sayfaAdi, satirlar, genislikler }]);
}

/** Excel'in kabul etmediği karakterler atılır, 31 karaktere kısaltılır, aynı adlar numaralanır. */
export function sayfaAdlari(adlar: string[]) {
  const kullanilan = new Set<string>();
  return adlar.map(a => {
    const temiz = a.replace(/[\\/?*[\]:]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim() || 'Sayfa';
    let ad = temiz.slice(0, 31);
    for (let i = 2; kullanilan.has(ad.toLocaleLowerCase('tr')); i++) ad = temiz.slice(0, 31 - String(i).length - 1) + ' ' + i;
    kullanilan.add(ad.toLocaleLowerCase('tr'));
    return ad;
  });
}

function sayfaXml({ satirlar, genislikler = [], baslikSatiri = 1, sabitSutun = 0 }: XlsxSayfasi) {
  const satirXml = satirlar.map((r, i) => `<row r="${i + 1}">` + r.map((v, c) => {
    const ref = sutunHarfi(c) + (i + 1), s = i < baslikSatiri ? ' s="1"' : '';
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
    const t = String(v ?? '');
    return t === '' ? '' : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${kacis(t)}</t></is></c>`;
  }).join('') + '</row>').join('');
  const kolon = genislikler.length ? '<cols>' + genislikler.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : '';
  const sol = sutunHarfi(sabitSutun) + (baslikSatiri + 1);
  const pane = baslikSatiri || sabitSutun
    ? `<pane${sabitSutun ? ` xSplit="${sabitSutun}"` : ''}${baslikSatiri ? ` ySplit="${baslikSatiri}"` : ''} topLeftCell="${sol}" activePane="${sabitSutun && baslikSatiri ? 'bottomRight' : sabitSutun ? 'topRight' : 'bottomLeft'}" state="frozen"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>${kolon}<sheetData>${satirXml}</sheetData></worksheet>`;
}

/** Birden çok sayfalı .xlsx; sayfa adları {@link sayfaAdlari} ile düzeltilir. */
export async function xlsxYazSayfalar(sayfalar: XlsxSayfasi[]): Promise<Uint8Array> {
  if (!sayfalar.length) throw new Error('En az bir sayfa gerekli.');
  const adlar = sayfaAdlari(sayfalar.map(s => s.ad));
  const n = sayfalar.map((_, i) => i + 1);
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + n.map(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${n.map(i => `<sheet name="${kacis(adlar[i - 1])}" sheetId="${i}" r:id="rId${i}"/>`).join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + n.map(i => `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('') + `<Relationship Id="rId${n.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>');
  sayfalar.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sayfaXml(s)));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
