(function (root) {
  const geo = typeof module !== 'undefined' ? require('./geometry.js') : root.zaagGeometry;
  const enc = new TextEncoder();
  const fmt = n => new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(n);
  const euro = n => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(n);
  const xml = s => String(s)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const sheetNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

  function crc32(a) {
    let crc = 0xffffffff;
    for (const byte of a) {
      crc ^= byte;
      for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zip(files) {
    const chunks = [];
    const dirs = [];
    let offset = 0;
    let centralSize = 0;
    for (const [name, body] of Object.entries(files)) {
      const n = enc.encode(name);
      const data = typeof body === 'string' ? enc.encode(body) : body;
      const crc = crc32(data);
      const h = new Uint8Array(30 + n.length);
      const v = new DataView(h.buffer);
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(4, 20, true);
      v.setUint16(6, 0x800, true);
      v.setUint32(14, crc, true);
      v.setUint32(18, data.length, true);
      v.setUint32(22, data.length, true);
      v.setUint16(26, n.length, true);
      h.set(n, 30);
      chunks.push(h, data);

      const c = new Uint8Array(46 + n.length);
      const cv = new DataView(c.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x800, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, n.length, true);
      cv.setUint32(42, offset, true);
      c.set(n, 46);
      dirs.push(c);
      centralSize += c.length;
      offset += h.length + data.length;
    }
    const end = new Uint8Array(22);
    const v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, dirs.length, true);
    v.setUint16(10, dirs.length, true);
    v.setUint32(12, centralSize, true);
    v.setUint32(16, offset, true);
    const bytes = new Uint8Array(offset + centralSize + 22);
    let p = 0;
    for (const chunk of [...chunks, ...dirs, end]) {
      bytes.set(chunk, p);
      p += chunk.length;
    }
    return bytes;
  }

  function col(n) {
    let out = '';
    for (n++; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + (n - 1) % 26) + out;
    return out;
  }

  function sheet(rows, widths) {
    return (
      decl +
      '<worksheet xmlns="' + sheetNS + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
      widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') +
      '</cols><sheetData>' +
      rows.map((row, i) =>
        '<row r="' + (i + 1) + '">' +
        row.map((v, j) => {
          const a = col(j) + (i + 1);
          const style = i === 0 ? ' s="1"' : '';
          return typeof v === 'number' && Number.isFinite(v)
            ? '<c r="' + a + '"' + style + '><v>' + v + '</v></c>'
            : '<c r="' + a + '" t="inlineStr"' + style + '><is><t xml:space="preserve">' + xml(v ?? '') + '</t></is></c>';
        }).join('') +
        '</row>'
      ).join('') +
      '</sheetData></worksheet>'
    );
  }

  function planRows(r, project) {
    const round3 = n => Math.round(n * 1000) / 1000;
    const rows = [[
      'Project', 'Profiel', 'Onderdeel', 'Beschikbare lengte (mm)', 'Bron', 'Patroon',
      'Kokers', 'Aantal gelijke kokers', 'Volgorde', 'Lengte (mm)',
      'Hoek L ingevoerd (°)', 'Hoek R ingevoerd (°)', 'Hoek L op zaag (°)', 'Hoek R op zaag (°)',
      'Lengte-as gedraaid', 'Kop-staart gedraaid', 'Start / Aanslag (mm)', 'Eind (mm)',
      'Zaaghoogte (mm)', 'Verstekbesparing per koker (mm)', 'Zaagverlies per koker (mm)',
      'Rest per koker (mm)', 'Herbruikbaar rest', 'Status'
    ]];
    for (const g of r.profiles) {
      for (const [i, p] of g.patterns.entries()) {
        for (const [j, c] of p.cuts.entries()) {
          const placed = geo.placedAngles(c);
          rows.push([
            project, g.profile, c.label || '', p.capacity,
            p.source === 'inventory' ? 'Voorraad' : 'Nieuw',
            i + 1, p.numbers.join(', '), p.count, j + 1, c.length,
            c.left, c.right, round3(placed.left), round3(placed.right),
            c.flipped ? 'Ja' : 'Nee', c.endFlipped ? 'Ja' : 'Nee',
            round3(c.start), round3(c.end ?? (c.start + c.length)),
            c.height ?? '', round3(p.saved), round3(p.loss),
            round3(p.remaining), p.reusable && p.remaining > 0 ? 'Ja' : 'Nee', 'Ingepland'
          ]);
        }
      }
      for (const c of g.unplaced) {
        for (let i = 0; i < c.qty; i++) {
          rows.push([
            project, g.profile, '', '', '', '', '', '', '', c.length,
            c.left, c.right, '', '', '', '', '', '', '', '', '', '', '', 'NIET INGEPLAND'
          ]);
        }
      }
    }
    return rows;
  }

  function createXlsx(r, project, inputRows) {
    const round = n => Math.round(n * 1000) / 1000;
    const orders = [
      [
        'Profiel', 'Te bestellen', 'Uit voorraad', 'Bestellengtes (mm)', 'Besteld totaal (m)',
        'Zaagstukken', 'Ingepland', 'Som lengtes (mm)', 'Zaagverlies & trim (mm)',
        'Rest totaal (mm)', 'Herbruikbaar rest (mm)', 'Schroot (mm)', 'Benutting (%)',
        'Verstekbesparing (mm)', 'Netto gewicht (kg)', 'Bruto gewicht (kg)',
        'Oppervlak (m²)', 'Kosten (€)'
      ],
      ...r.profiles.map(g => [
        g.profile, g.buyBars, g.fromStock, (g.stockLengths || [r.stock]).join(', '),
        round((g.boughtLength || 0) / 1000), g.pieces, g.planned, g.net, round(g.loss),
        round(g.waste), round(g.reusableWaste || 0), round(g.scrapWaste || 0),
        round(g.util), round(g.saved), round(g.netWeightKg || 0), round(g.grossWeightKg || 0),
        round(g.surfaceAreaM2 || 0), round(g.totalCost || 0)
      ]),
      [
        'TOTAAL', r.buyBars, r.fromStock, (r.stockLengths || [r.stock]).join(', '),
        round((r.totalBoughtLength || 0) / 1000), r.pieces, r.planned, r.net, round(r.loss),
        round(r.waste), round(r.reusableWaste || 0), round(r.scrapWaste || 0),
        round(r.util), round(r.saved), round(r.netWeightKg || 0), round(r.grossWeightKg || 0),
        round(r.surfaceAreaM2 || 0), round(r.totalCost || 0)
      ],
      [],
      ['Project', project || ''],
      ['Zaagsnede (mm)', r.kerf],
      ['Kop-trim / Klemtoeslag (mm)', (r.trimStart || 0) + ' / ' + (r.trimEnd || 0)],
      ['Herbruikbaar rest vanaf (mm)', r.minReusableOffcut ?? 400],
      ['Totaal zaagsneden', r.totalCuts || 0],
      ['Niet ingepland', r.unplacedCount]
    ];

    const profileHeight = typeof module !== 'undefined' ? require('./calc.js').profileHeight : root.zaagProfileHeight;
    const input = [
      ['Profiel', 'Onderdeel', 'Lengte (mm)', 'Aantal', 'Hoek links (°)', 'Hoek rechts (°)', 'Zaaghoogte (mm)'],
      ...inputRows.map(c => [
        c.profile, c.label || '', Number(c.length), Number(c.qty),
        Number(c.left ?? 90), Number(c.linked ? (c.left ?? 90) : (c.right ?? 90)),
        c.height ? Number(c.height) : (profileHeight(c.profile) ?? '')
      ])
    ];
    const inventory = [
      ['Profiel', 'Lengte (mm)', 'In bezit', 'Gebruikt', 'Over (hele lengtes)'],
      ...r.inventory.map(v => [v.profile, v.length, v.available, v.used, v.unused])
    ];
    const books = [orders, input, planRows(r, project), inventory];
    const names = ['Bestellijst', 'Zaaglijst', 'Zaagplan', 'Voorraad'];
    const files = {
      '[Content_Types].xml': decl + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + books.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>',
      '_rels/.rels': decl + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': decl + '<workbook xmlns="' + sheetNS + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => '<sheet name="' + n + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>',
      'xl/_rels/workbook.xml.rels': decl + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + books.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      'xl/styles.xml': decl + '<styleSheet xmlns="' + sheetNS + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF123D41"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    };
    const widths = [
      [22, 14, 14, 22, 18, 14, 12, 18, 22, 18, 22, 15, 14, 22, 18, 18, 16, 14],
      [22, 22, 15, 11, 17, 17, 19],
      [20, 20, 20, 24, 13, 10, 24, 22, 11, 14, 20, 20, 18, 18, 18, 18, 20, 14, 18, 28, 24, 20, 18, 16],
      [22, 16, 14, 14, 22]
    ];
    books.forEach((b, i) => { files['xl/worksheets/sheet' + (i + 1) + '.xml'] = sheet(b, widths[i]); });
    return zip(files);
  }

  function createCsv(r, project) {
    const cell = v => {
      if (typeof v === 'number') return String(v).replace('.', ',');
      let s = String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + planRows(r, project).map(row => row.map(cell).join(';')).join('\r\n');
  }

  function createJpg(r, project) {
    const canvas = document.createElement('canvas');
    const W = 1200;
    const M = 54;
    const available = W - M * 2;
    const ctx = canvas.getContext('2d');
    const ops = [];
    let y = 0;

    function text(t, size = 24, bold = false, color = '#203942') {
      ctx.font = (bold ? '700 ' : '400 ') + size + 'px Arial';
      const words = String(t).split(/\s+/);
      const lines = [];
      let cur = '';
      for (const word of words) {
        if (cur && ctx.measureText(cur + ' ' + word).width > available) {
          lines.push(cur);
          cur = word;
        } else cur += (cur ? ' ' : '') + word;
      }
      if (cur) lines.push(cur);
      for (const l of lines) {
        const yy = y + size;
        ops.push(() => {
          ctx.font = (bold ? '700 ' : '400 ') + size + 'px Arial';
          ctx.fillStyle = color;
          ctx.fillText(l, M, yy, available);
        });
        y += size + 12;
      }
    }

    function rule() {
      const yy = y;
      ops.push(() => {
        ctx.fillStyle = '#dce5e7';
        ctx.fillRect(M, yy, available, 2);
      });
      y += 20;
    }

    function bar(p) {
      const yy = y;
      const hh = 42;
      ops.push(() => {
        const geom = geo.stockShapes(p, p.capacity, available, hh);
        ctx.fillStyle = '#f0f3f3';
        ctx.fillRect(M, yy, available, hh);
        if (p.trimStart > 0) {
          ctx.fillStyle = '#5b7885';
          ctx.fillRect(M, yy, geom.trimStartEnd, hh);
        }
        ctx.fillStyle = p.reusable ? '#cbe9df' : '#dce5e7';
        ctx.fillRect(M + geom.restStart, yy, available - geom.restStart, hh);

        function poly(points, color) {
          ctx.fillStyle = color;
          ctx.beginPath();
          for (const [j, [dx, dy]] of points.entries()) {
            if (j === 0) ctx.moveTo(M + dx, yy + dy);
            else ctx.lineTo(M + dx, yy + dy);
          }
          ctx.closePath();
          ctx.fill();
        }

        for (const s of geom.shapes) {
          poly(s.points, s.index % 2 ? '#207f78' : '#138b78');
          const c = s.cut;
          const w = c.length / p.capacity * available;
          if (w > 84) {
            const marks = (c.flipped ? ' *' : '') + (c.endFlipped ? ' <>' : '');
            ctx.font = '600 18px Arial';
            ctx.fillStyle = 'white';
            ctx.textAlign = 'center';
            ctx.fillText((c.label ? c.label + ' ' : '') + fmt(c.length) + marks, M + s.center, yy + 27, w - 18);
            ctx.textAlign = 'left';
          }
        }
        for (const s of geom.seams) if (s.width > 1e-8) poly(s.points, '#efac52');
      });
      y += 58;
    }

    y = 32;
    text('ZAAGPLAN PRO', 42, true, '#007d6c');
    if (project) text(project, 30, true);
    text('Handelslengtes: ' + (r.stockLengths || [r.stock]).map(l => fmt(l) + ' mm').join(' / ') + '  |  Zaagsnede: ' + fmt(r.kerf) + ' mm');
    text('Bestellen: ' + r.buyBars + ' lengtes (' + fmt((r.totalBoughtLength || 0) / 1000) + ' m)  |  Voorraad: ' + r.fromStock + '  |  Benut: ' + fmt(r.util) + '%  |  ' + r.planned + '/' + r.pieces + ' stuks', 28, true);
    if (r.unplacedCount) text('LET OP: ' + r.unplacedCount + ' stukken niet ingepland', 26, true, '#9b3b31');
    text('Som stuklengtes ' + fmt(r.net) + ' mm  |  Rest ' + fmt(r.waste) + ' mm (herbruikbaar ' + fmt(r.reusableWaste || 0) + ' mm)  |  Zaagverlies ' + fmt(r.loss) + ' mm');
    if (r.netWeightKg > 0 || r.totalCost > 0) {
      text((r.netWeightKg > 0 ? 'Gewicht: ' + fmt(r.netWeightKg) + ' kg netto / ' + fmt(r.grossWeightKg) + ' kg bruto  |  Oppervlak: ' + fmt(r.surfaceAreaM2) + ' m²' : '') + (r.totalCost > 0 ? '  |  Kosten: ' + euro(r.totalCost) : ''), 22, true, '#143d41');
    }
    text('Verstekbesparing: ' + fmt(r.saved) + ' mm · ' + r.shared + ' gedeelde schuine sneden', 24, true, '#007d6c');
    text('L/R = hoek op zaagbed. * = om lengte-as gedraaid. <> = kop-staart gedraaid.', 20, false, '#617777');
    rule();
    text('Bestellijst', 32, true);
    for (const g of r.profiles) {
      text(g.profile + '  ·  ' + g.fromStock + ' voorraad  ·  ' + g.buyBars + ' bestellen  ·  ' + g.pieces + ' stuks' + (g.netWeightKg > 0 ? '  ·  ' + fmt(g.netWeightKg) + ' kg' : '') + (g.totalCost > 0 ? '  ·  ' + euro(g.totalCost) : ''));
    }
    if (r.totalInventory) {
      rule();
      text('Voorraadverbruik', 32, true);
      for (const v of r.inventory) text(v.profile + ' · ' + fmt(v.length) + ' mm · ' + v.used + ' gebruikt · ' + v.unused + ' over van ' + v.available, 22);
    }
    rule();
    text('Visueel zaagplan & aanslagmaten', 32, true);
    for (const g of r.profiles) {
      text(g.profile, 26, true, '#007d6c');
      for (const p of g.patterns) {
        text(p.count + '× ' + (p.source === 'inventory' ? 'voorraad' : 'nieuw') + ' ' + fmt(p.capacity) + ' mm  ·  Rest ' + fmt(p.remaining) + ' mm' + (p.reusable && p.remaining > 0 ? ' (herbruikbaar)' : '') + '  ·  Bespaard ' + fmt(p.saved) + ' mm', 24, true);
        bar(p);
        for (const [i, c] of p.cuts.entries()) {
          const placed = geo.placedAngles(c);
          text((i + 1) + '. ' + (c.label ? c.label + ' · ' : '') + fmt(c.length) + ' mm (L ' + fmt(placed.left) + '° / R ' + fmt(placed.right) + '°)  [@ ' + fmt(Math.round(c.start * 10) / 10) + ' → ' + fmt(Math.round((c.end ?? c.start + c.length) * 10) / 10) + ' mm]' + (c.flipped ? ' *' : '') + (c.endFlipped ? ' <>' : ''), 21);
        }
        y += 12;
      }
      for (const c of g.unplaced) text('NIET INGEPLAND: ' + c.qty + '× ' + fmt(c.length) + ' mm', 22, true, '#9b3b31');
    }
    y += 24;
    text('Controleer zaagvlak, trim- en opspantoeslagen.', 20, false, '#617777');
    y += 40;
    if (y > 14000) throw Error('De zaaglijst is te groot voor één JPG. Kies PDF of Excel.');
    canvas.width = W;
    canvas.height = y;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, y);
    for (const op of ops) op();
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  const api = { createXlsx, createCsv, createJpg };
  if (typeof module !== 'undefined') module.exports = api;
  else root.zaagExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
