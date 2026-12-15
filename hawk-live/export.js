/* HAWK ERP · utilitas ekspor hawk-live (NP-COM-KOL-001) · DATA DEMO / SIMULASI
   - HLX.xlsx(sheets): penulis .xlsx tanpa dependensi (stored ZIP + SpreadsheetML), disalin dari
     assets/js/core/p7.js (P7.xlsx). Teks ditulis sebagai inlineStr (tidak pernah formula).
   - HLX.printTable(...): laporan tabel untuk "Simpan sebagai PDF" lewat dialog cetak browser
     (pola PDF 7P, assets/js/screens/d-7p.js). Tidak ada library PDF; CSP script-src 'self'.
   Ekspor hanya membaca data; tidak mengubah state demo. */
(() => {
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = (s) => new TextEncoder().encode(s);
  function zip(files) {
    const chunks = [], central = []; let off = 0;
    const u16 = (v) => [v & 255, (v >> 8) & 255];
    const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    files.forEach(({ name, data }) => {
      const nb = enc(name), d = typeof data === 'string' ? enc(data) : data, crc = crc32(d);
      const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nb.length), ...u16(0)];
      chunks.push(Uint8Array.from(head), nb, d);
      central.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
      off += head.length + nb.length + d.length;
    });
    const cdSize = central.reduce((s, x) => s + x.length, 0);
    const end = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(off), ...u16(0)]);
    const all = [...chunks, ...central, end];
    const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0;
    all.forEach((x) => { out.set(x, p); p += x.length; });
    return out;
  }
  const xesc = (v) => String(v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  /* lapisan kedua anti formula injection: teks yang diawali = + - @ tab/CR diberi awalan ' */
  const safeText = (v) => /^[=+\-@\t\r]/.test(String(v)) ? "'" + v : String(v);
  const colName = (i) => { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  /* opsi sheet: headerRow = indeks baris header (dicetak tebal) */
  /* opts.quotePrefix (NP-HAWK-COM-SM-002): teks berisiko tetap utuh (mis. handle @akun) tetapi diberi gaya quotePrefix
     sehingga Excel memperlakukannya sebagai teks; tanpa opsi ini perilaku lama (awalan ') tetap dipakai (F2-07). */
  const risky = (v) => /^[=+\-@\t\r]/.test(String(v));
  const sheetXml = (rows, headerRow = 0, widths = [], qp = false) =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${rows
      .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1), s = ri === headerRow ? ' s="1"' : '';
        if (v === null || v === undefined || v === '') return '';
        if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${s}><v>${Math.round(v * 100) / 100}</v></c>`;
        if (qp && risky(v)) return `<c r="${ref}" t="inlineStr"${s || ' s="2"'}><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
        return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xesc(safeText(v))}</t></is></c>`;
      }).join('')}</row>`).join('')}</sheetData></worksheet>`;
  /* sheets: [{ name, rows, headerRow?, widths? }] → Uint8Array (.xlsx) */
  const xlsx = (sheets, opts = {}) => zip([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sh, i) => `<sheet name="${xesc(sh.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" quotePrefix="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' },
    ...sheets.map((sh, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(sh.rows, sh.headerRow || 0, sh.widths || [], !!opts.quotePrefix) })),
  ]);
  function download(name, bytes, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: mime }));
    a.download = name; a.hidden = true;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /* laporan cetak: judul, metadata (filter aktif, tanggal ekspor), tabel dengan header berulang tiap halaman */
  function printTable({ title, meta = [], headers, rows, foot = '' }) {
    let box = document.getElementById('hl-print');
    if (!box) { box = document.createElement('div'); box.id = 'hl-print'; document.body.appendChild(box); }
    box.innerHTML = `<h1>${esc(title)}</h1><dl class="hl-print-meta">${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <table><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td${String(c).length <= 14 ? ' class="nw"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${foot ? `<p class="hl-print-foot">${esc(foot)}</p>` : ''}`;
    document.body.classList.add('hl-printing');
    const prevTitle = document.title; document.title = title;
    const done = () => { document.body.classList.remove('hl-printing'); document.title = prevTitle; };
    window.addEventListener('afterprint', done, { once: true });
    try { window.print(); } catch (e) { /* cetak tidak tersedia (frame tertanam) */ }
    setTimeout(done, 600);
    return box;
  }
  /* laporan cetak multi-bagian (NP-HAWK-COM-SM-002): tiap bagian punya judul, KPI (opsional), tabel (opsional) dan catatan */
  function printReport({ title, meta = [], sections = [] }) {
    let box = document.getElementById('hl-print');
    if (!box) { box = document.createElement('div'); box.id = 'hl-print'; document.body.appendChild(box); }
    const td = (c) => `<td${String(c).length <= 14 ? ' class="nw"' : ''}>${esc(c)}</td>`;
    box.innerHTML = `<h1>${esc(title)}</h1><dl class="hl-print-meta">${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` + sections.map(s => `<section class="hl-print-sec"><h2>${esc(s.heading)}</h2>${s.kpis && s.kpis.length ? `<dl class="hl-print-kpis">${s.kpis.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}${s.headers ? `<table><thead><tr>${s.headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows.length ? s.rows.map(r => `<tr>${r.map(td).join('')}</tr>`).join('') : `<tr><td colspan="${s.headers.length}">Tidak ada data.</td></tr>`}</tbody></table>` : ''}${s.note ? `<p class="hl-print-foot">${esc(s.note)}</p>` : ''}</section>`).join('');
    document.body.classList.add('hl-printing');
    const prevTitle = document.title; document.title = title;
    const done = () => { document.body.classList.remove('hl-printing'); document.title = prevTitle; };
    window.addEventListener('afterprint', done, { once: true });
    try { window.print(); } catch (e) { /* cetak tidak tersedia (frame tertanam) */ }
    setTimeout(done, 600);
    return box;
  }
  /* ===== NP-HAWK-OP-BISNIS-PROSES-003 · HLX.xlsxReport (opt-in) =====
     Workbook laporan: gaya sel (judul, header, teks wrap, angka, persen, tanggal), lebar kolom, freeze header,
     autofilter, merge, dan chart Excel asli (doughnut / bar clustered) tanpa library. HLX.xlsx di atas TIDAK berubah.
     Sel: nilai mentah, atau { v, t:'text'|'int'|'pct'|'date', s:'title'|'note'|'label'|'header'|'total' }.
     Teks selalu inlineStr (tidak pernah formula); teks berisiko (= + - @ tab CR) diberi gaya quotePrefix, nilai tetap utuh. */
  const RS = { base: 0, header: 1, text: 2, int: 3, pct: 4, date: 5, title: 6, note: 7, label: 8, textQ: 9, totalText: 10, totalInt: 11, totalPct: 12, sub: 13, dec: 14 };
  const REPORT_STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>'
    + '<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF075322"/><name val="Calibri"/></font><font><i/><sz val="9"/><color rgb="FF555555"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
    + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF075322"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF3EF"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFB7C4BB"/></left><right style="thin"><color rgb="FFB7C4BB"/></right><top style="thin"><color rgb="FFB7C4BB"/></top><bottom style="thin"><color rgb="FFB7C4BB"/></bottom><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="15">'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
    + '<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
    + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1" quotePrefix="1"><alignment vertical="top" wrapText="1"/></xf>'
    + '<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>'
    + '<xf numFmtId="1" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
    + '<xf numFmtId="165" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
    + '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
    + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  /* tanggal ISO (YYYY-MM-DD) → nomor seri Excel (sistem 1900) */
  const excelDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); if (!m) return null; return (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000; };
  const numStr = (v) => String(Math.round(v * 1e10) / 1e10);
  /* NP-HAWK-OP-DASHBOARD-012 v1.1 (opt-in): sel boleh membawa xs = deskriptor gaya bebas
     { b, i, sz, color:'RRGGBB', fill:'RRGGBB', border:true, align:'left'|'right'|'center', valign, wrap, numFmt:'kode format' }.
     Gaya xs ditambahkan di BELAKANG daftar gaya existing, jadi workbook tanpa xs (mis. ekspor Bisnis Proses) identik seperti sebelumnya. */
  function xsRegistry() {
    const xfs = [], fonts = [], fills = [], fmts = [], key = new Map();
    const idx = (arr, k) => { let i = arr.indexOf(k); if (i < 0) { arr.push(k); i = arr.length - 1; } return i; };
    return {
      id(d, quote) { const k = JSON.stringify([d, !!quote]); if (key.has(k)) return key.get(k);
        const font = `<font>${d.b ? '<b/>' : ''}${d.i ? '<i/>' : ''}<sz val="${d.sz || 11}"/>${d.color ? `<color rgb="FF${d.color}"/>` : ''}<name val="Calibri"/></font>`;
        const fontId = 5 + idx(fonts, font), fillId = d.fill ? 4 + idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${d.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
        const fmtId = d.numFmt ? 166 + idx(fmts, d.numFmt) : 0;
        const al = (d.align || d.valign || d.wrap) ? `<alignment${d.align ? ` horizontal="${d.align}"` : ''} vertical="${d.valign || 'center'}"${d.wrap ? ' wrapText="1"' : ''}/>` : '';
        const xf = `<xf numFmtId="${fmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${d.border ? 1 : 0}" xfId="0" applyFont="1"${fmtId ? ' applyNumberFormat="1"' : ''}${fillId ? ' applyFill="1"' : ''}${d.border ? ' applyBorder="1"' : ''}${al ? ' applyAlignment="1"' : ''}${quote ? ' quotePrefix="1"' : ''}>${al}</xf>`;
        const id = 15 + idx(xfs, xf); key.set(k, id); return id; },
      styles(base) { if (!xfs.length) return base;
        let x = base;
        if (fmts.length) x = x.replace('<numFmts count="2">', `<numFmts count="${2 + fmts.length}">`).replace('</numFmts>', fmts.map((f, i) => `<numFmt numFmtId="${166 + i}" formatCode="${xesc(f)}"/>`).join('') + '</numFmts>');
        x = x.replace('<fonts count="5">', `<fonts count="${5 + fonts.length}">`).replace('</fonts>', fonts.join('') + '</fonts>');
        if (fills.length) x = x.replace('<fills count="4">', `<fills count="${4 + fills.length}">`).replace('</fills>', fills.join('') + '</fills>');
        return x.replace('<cellXfs count="15">', `<cellXfs count="${15 + xfs.length}">`).replace('</cellXfs>', xfs.join('') + '</cellXfs>'); },
    };
  }
  function reportCell(cell, ref, reg) {
    const o = cell !== null && typeof cell === 'object' && !Array.isArray(cell) ? cell : { v: cell };
    let { v, t, s } = o;
    if (o.xs && reg) {
      if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${reg.id(o.xs)}"/>`;
      if (typeof v === 'number' && isFinite(v) && t !== 'text') return `<c r="${ref}" s="${reg.id(o.xs)}"><v>${numStr(v)}</v></c>`;
      return `<c r="${ref}" t="inlineStr" s="${reg.id(o.xs, risky(v))}"><is><t xml:space="preserve">${xesc(String(v))}</t></is></c>`;
    }
    if (v === null || v === undefined || v === '') return s ? `<c r="${ref}" s="${RS[s === 'header' ? 'header' : s === 'total' ? 'totalText' : s === 'label' ? 'label' : 'text']}"/>` : '';
    if (t === 'date') { const n = excelDate(v); if (n !== null) return `<c r="${ref}" s="${RS.date}"><v>${n}</v></c>`; t = 'text'; }
    if (typeof v === 'number' && isFinite(v) && t !== 'text') {
      const st = s === 'total' ? (t === 'pct' ? RS.totalPct : RS.totalInt) : t === 'pct' ? RS.pct : t === 'dec' ? RS.dec : RS.int;
      return `<c r="${ref}" s="${st}"><v>${numStr(v)}</v></c>`;
    }
    const style = s === 'title' ? RS.title : s === 'note' ? RS.note : s === 'header' ? RS.header : s === 'label' ? RS.label : s === 'total' ? RS.totalText : s === 'sub' ? RS.sub : s === 'plain' ? RS.base : risky(v) ? RS.textQ : RS.text;
    return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xesc(String(v))}</t></is></c>`;
  }
  /* chart: { type:'doughnut'|'bar', title, sheet, cat:[c1,r1,r2] (kolom 0-based, baris 1-based), series:[{ name, nameRef:[c,r], col, color }],
     categories:[...], values:[[...]], colors:[...] (doughnut per irisan), anchor:{ col, row, cols, rows } } */
  const CNS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const hex = (c) => String(c || '#075322').replace('#', '').toUpperCase().slice(0, 6);
  const fillXml = (c) => `<c:spPr><a:solidFill><a:srgbClr val="${hex(c)}"/></a:solidFill></c:spPr>`;
  const richTitle = (t) => `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="id-ID" sz="1200" b="1"/><a:t>${xesc(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
  const absRef = (sheet, c, r1, r2) => `'${String(sheet).replace(/'/g, "''")}'!$${colName(c)}$${r1}${r2 ? `:$${colName(c)}$${r2}` : ''}`;
  const strCache = (list) => `<c:strCache><c:ptCount val="${list.length}"/>${list.map((v, i) => `<c:pt idx="${i}"><c:v>${xesc(v)}</c:v></c:pt>`).join('')}</c:strCache>`;
  const numCache = (list) => `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${list.length}"/>${list.map((v, i) => `<c:pt idx="${i}"><c:v>${numStr(Number(v) || 0)}</c:v></c:pt>`).join('')}</c:numCache>`;
  function chartXml(ch) {
    const [cc, r1, r2] = ch.cat, catXml = `<c:cat><c:strRef><c:f>${absRef(ch.sheet, cc, r1, r2)}</c:f>${strCache(ch.categories)}</c:strRef></c:cat>`;
    const ser = (s, i, extra) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>${absRef(ch.sheet, s.nameRef[0], s.nameRef[1])}</c:f>${strCache([s.name])}</c:strRef></c:tx>${extra}${catXml}<c:val><c:numRef><c:f>${absRef(ch.sheet, s.col, r1, r2)}</c:f>${numCache(ch.values[i])}</c:numRef></c:val></c:ser>`;
    const lbl = (pct) => `<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900" b="1"/></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>${pct ? '' : '<c:dLblPos val="outEnd"/>'}<c:showLegendKey val="0"/><c:showVal val="${pct ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pct ? 1 : 0}"/><c:showBubbleSize val="0"/>${pct ? '<c:showLeaderLines val="1"/>' : ''}</c:dLbls>`;
    let plot;
    if (ch.type === 'doughnut') {
      const s = ch.series[0], pts = ch.categories.map((_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/>${fillXml(ch.colors[i % ch.colors.length])}</c:dPt>`).join('');
      plot = `<c:doughnutChart><c:varyColors val="1"/>${ser(s, 0, pts + lbl(true))}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
    } else {
      plot = `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ch.series.map((s, i) => ser(s, i, fillXml(s.color) + '<c:invertIfNegative val="0"/>' + lbl(false))).join('')}<c:gapWidth val="80"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>`
        + '<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>'
        + `<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E3E8E4"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="5001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/><c:majorUnit val="${Math.max(1, Math.ceil(Math.max(1, ...ch.values.flat().map(Number).filter(isFinite)) / 5))}"/></c:valAx>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace ${CNS}><c:roundedCorners val="0"/><c:chart>${richTitle(ch.title)}<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}</c:plotArea><c:legend><c:legendPos val="${ch.type === 'doughnut' ? 'r' : 'b'}"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
  }
  const drawingXml = (charts, base) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${charts.map((ch, i) => { const a = ch.anchor; return `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${a.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${a.col + a.cols}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.row + a.rows}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${base + i}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`; }).join('')}</xdr:wsDr>`;
  const rels = (list) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join('')}</Relationships>`;
  /* sheets: [{ name, rows:[[cell]], widths?, freezeRow?, autoFilter?:'A4:J20', merges?:['A1:D1'], heights?:{row:pt}, charts?:[chart] }] → Uint8Array */
  function xlsxReport(sheets) {
    const safeName = (n) => String(n).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
    const files = [], ct = [], wbRels = [], reg = xsRegistry();
    let chartNo = 0, drawNo = 0;
    sheets.forEach((sh, i) => {
      const name = safeName(sh.name), charts = (sh.charts || []).map(c => ({ ...c, sheet: name }));
      const cols = sh.widths && sh.widths.length ? `<cols>${sh.widths.map((w, ci) => `<col min="${ci + 1}" max="${ci + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
      /* NP-012 v1.1 (opt-in): freeze: { col, row } → baris & kolom beku sekaligus (mis. col 2, row 6 = Freeze Panes C7) */
      const fz = sh.freeze && (sh.freeze.col || sh.freeze.row) ? sh.freeze : null, tl = fz ? colName(fz.col || 0) + ((fz.row || 0) + 1) : '';
      const view = fz ? `<sheetViews><sheetView workbookViewId="0"${i === 0 ? ' tabSelected="1"' : ''}><pane${fz.col ? ` xSplit="${fz.col}"` : ''}${fz.row ? ` ySplit="${fz.row}"` : ''} topLeftCell="${tl}" activePane="${fz.col && fz.row ? 'bottomRight' : fz.col ? 'topRight' : 'bottomLeft'}" state="frozen"/><selection pane="${fz.col && fz.row ? 'bottomRight' : fz.col ? 'topRight' : 'bottomLeft'}" activeCell="${tl}" sqref="${tl}"/></sheetView></sheetViews>` : sh.freezeRow ? `<sheetViews><sheetView workbookViewId="0"${i === 0 ? ' tabSelected="1"' : ''}><pane ySplit="${sh.freezeRow}" topLeftCell="A${sh.freezeRow + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${sh.freezeRow + 1}" sqref="A${sh.freezeRow + 1}"/></sheetView></sheetViews>` : `<sheetViews><sheetView workbookViewId="0"${i === 0 ? ' tabSelected="1"' : ''}/></sheetViews>`;
      const data = sh.rows.map((r, ri) => { const h = sh.heights && sh.heights[ri + 1]; return `<row r="${ri + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${r.map((v, ci) => reportCell(v, colName(ci) + (ri + 1), reg)).join('')}</row>`; }).join('');
      let tail = '';
      if (sh.autoFilter) tail += `<autoFilter ref="${sh.autoFilter}"/>`;
      if (sh.merges && sh.merges.length) tail += `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
      tail += '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>';
      if (charts.length) {
        drawNo += 1; tail += '<drawing r:id="rId1"/>';
        files.push({ name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, data: rels([['rId1', 'drawing', `../drawings/drawing${drawNo}.xml`]]) });
        files.push({ name: `xl/drawings/drawing${drawNo}.xml`, data: drawingXml(charts, chartNo + 1) });
        files.push({ name: `xl/drawings/_rels/drawing${drawNo}.xml.rels`, data: rels(charts.map((_, k) => [`rId${k + 1}`, 'chart', `../charts/chart${chartNo + k + 1}.xml`])) });
        ct.push(`<Override PartName="/xl/drawings/drawing${drawNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
        charts.forEach((c) => { chartNo += 1; files.push({ name: `xl/charts/chart${chartNo}.xml`, data: chartXml(c) }); ct.push(`<Override PartName="/xl/charts/chart${chartNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`); });
      }
      files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${sh.fitWidth !== false ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}${view}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${data}</sheetData>${tail}</worksheet>` });
      ct.push(`<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
      wbRels.push([`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]);
    });
    wbRels.push([`rId${sheets.length + 1}`, 'styles', 'styles.xml']);
    const defined = sheets.map((sh, i) => sh.autoFilter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${safeName(sh.name).replace(/'/g, "''")}'!$${sh.autoFilter.replace(/([A-Z]+)(\d+)/g, '$1$$$2').replace(':', ':$')}</definedName>` : '').join('');
    return zip([
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ct.join('')}</Types>` },
      { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'xl/workbook.xml']]) },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((sh, i) => `<sheet name="${xesc(safeName(sh.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${defined ? `<definedNames>${defined}</definedNames>` : ''}</workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: rels(wbRels) },
      { name: 'xl/styles.xml', data: reg.styles(REPORT_STYLES) },
      ...files,
    ]);
  }
  /* tanggal ekspor nyata WITA sebagai YYYYMMDD (nama file) */
  const stampWita = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value])); return `${p.year}${p.month}${p.day}`; };
  /* waktu ekspor nyata, zona Asia/Makassar (WITA) */
  const nowWita = () => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()) + ' WITA';
  window.HLX = { xlsx, xlsxReport, excelDate, zip, download, XLSX_MIME, printTable, printReport, safeText, nowWita, stampWita };
})();
