// Menambahkan grafik ke file buatan ExcelJS, yang tidak punya fitur grafik. Gayanya mengikuti lembar DASHBOARD milik dealer.
import { aman, isiGrafik } from './lembarXml.js';

const teks = (warna = '8EA0BC', ukuran = 900) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${ukuran}"><a:solidFill><a:srgbClr val="${warna}"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
const isian = (warna) => `<a:solidFill><a:srgbClr val="${warna}"/></a:solidFill>`;
const acuan = (tag, jenis, ref) => (ref ? `<c:${tag}><c:${jenis}Ref><c:f>${aman(ref)}</c:f></c:${jenis}Ref></c:${tag}>` : '');
const label = (warna, letak) => `<c:dLbls><c:numFmt formatCode="0;;" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${teks(warna)}<c:dLblPos val="${letak}"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;
// Penanda (garis pendek), bukan garis bersambung: target tiap orang berdiri sendiri, bukan tren
const seri = (s, i, garis) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${acuan('tx', 'str', s.nama)}<c:spPr>${garis ? '<a:ln w="19050"><a:noFill/></a:ln>' : `${isian(s.warna)}<a:ln><a:noFill/></a:ln>`}</c:spPr>${garis ? `<c:marker><c:symbol val="dash"/><c:size val="16"/><c:spPr>${isian(s.warna)}<a:ln><a:noFill/></a:ln></c:spPr></c:marker>` : '<c:invertIfNegative val="0"/>'}${s.label && !garis ? label('F1F5F9', s.label) : ''}${acuan('cat', 'str', s.kategori)}${acuan('val', 'num', s.nilai)}${garis ? '<c:smooth val="0"/>' : ''}</c:ser>`;

// jenis 'batang': { arah: 'col' | 'bar', bertumpuk, seri: [{ nama, kategori, nilai, warna, label }], garis: [...] }
// jenis 'donat': { kategori, nilai, warna: [...] }
function xmlGrafik(g) {
  const bungkus = (isi, legenda) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${isi}<c:spPr><a:noFill/></c:spPr></c:plotArea>${legenda ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${teks('CBD5E1')}</c:legend>` : ''}<c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${isian('111C33')}<a:ln><a:noFill/></a:ln></c:spPr>${teks()}</c:chartSpace>`;
  if (g.jenis === 'donat') return bungkus(`<c:doughnutChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>${g.warna.map((w, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${isian(w)}<a:ln w="19050">${isian('111C33')}</a:ln></c:spPr></c:dPt>`).join('')}${acuan('cat', 'str', g.kategori)}${acuan('val', 'num', g.nilai)}</c:ser><c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`, false);
  const datar = g.arah === 'bar', sumbu = '<c:axId val="111"/><c:axId val="222"/>';
  return bungkus(`<c:barChart><c:barDir val="${g.arah}"/><c:grouping val="${g.bertumpuk ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${g.seri.map((s, i) => seri(s, i)).join('')}<c:gapWidth val="${g.renggang || 45}"/>${g.bertumpuk ? '<c:overlap val="100"/>' : ''}${sumbu}</c:barChart>${g.garis?.length ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${g.garis.map((s, i) => seri(s, g.seri.length + i, true)).join('')}<c:marker val="1"/>${sumbu}</c:lineChart>` : ''}`
    + `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${datar ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${datar ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">${isian('2A3F63')}</a:ln></c:spPr>${teks('CBD5E1')}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
    + `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="${datar ? 1 : 0}"/><c:axPos val="${datar ? 't' : 'l'}"/>${datar ? '' : `<c:majorGridlines><c:spPr><a:ln w="6350">${isian('1F3354')}</a:ln></c:spPr></c:majorGridlines>`}<c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${teks()}<c:crossAx val="111"/><c:crosses val="autoZero"/></c:valAx>`, g.legenda ?? (g.seri.length + (g.garis?.length || 0) > 1));
}

// grafik: [{ ...isi, dari: [kolom, baris], sampai: [kolom, baris] }], kolom dan baris dihitung dari 0. ambil(ref) = nilai sel.
export async function sisipGrafik(JSZip, isiFile, { lembar, grafik, ambil }) {
  const zip = await JSZip.loadAsync(isiFile), baca = (p) => zip.file(p).async('string'), S = `xl/worksheets/sheet${lembar}.xml`, REL = `xl/worksheets/_rels/sheet${lembar}.xml.rels`;
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', kepala = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', hubungan = (isi) => `${kepala}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${isi}</Relationships>`;
  if (zip.file(REL)) throw new Error('Lembar grafik tidak boleh punya hubungan lain');
  zip.file(REL, hubungan(`<Relationship Id="rId1" Type="${R}/drawing" Target="../drawings/drawing1.xml"/>`));
  zip.file(S, (await baca(S)).replace(/(?=<(?:legacyDrawing|tableParts|extLst|\/worksheet))/, `<drawing xmlns:r="${R}" r:id="rId1"/>`));
  const letak = ([k, b]) => `<xdr:col>${k}</xdr:col><xdr:colOff>19050</xdr:colOff><xdr:row>${b}</xdr:row><xdr:rowOff>0</xdr:rowOff>`;
  zip.file('xl/drawings/drawing1.xml', `${kepala}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${grafik.map((g, i) => `<xdr:twoCellAnchor><xdr:from>${letak(g.dari)}</xdr:from><xdr:to>${letak(g.sampai)}</xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="${aman(g.judul)}" descr="${aman(g.judul)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${R}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')}</xdr:wsDr>`);
  zip.file('xl/drawings/_rels/drawing1.xml.rels', hubungan(grafik.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/chart" Target="../charts/chart${i + 1}.xml"/>`).join('')));
  grafik.forEach((g, i) => zip.file(`xl/charts/chart${i + 1}.xml`, isiGrafik(xmlGrafik(g), ambil)));
  // ExcelJS menulis area cetak dengan baris relatif ($A1), yang diabaikan sebagian pembaca
  zip.file('xl/workbook.xml', (await baca('xl/workbook.xml')).replace(/!\$([A-Z]+)(\d+):\$([A-Z]+)(\d+)</g, '!$$$1$$$2:$$$3$$$4<'));
  const tipe = 'application/vnd.openxmlformats-officedocument.';
  zip.file('[Content_Types].xml', (await baca('[Content_Types].xml')).replace('</Types>', `<Override PartName="/xl/drawings/drawing1.xml" ContentType="${tipe}drawing+xml"/>${grafik.map((_, i) => `<Override PartName="/xl/charts/chart${i + 1}.xml" ContentType="${tipe}drawingml.chart+xml"/>`).join('')}</Types>`));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
