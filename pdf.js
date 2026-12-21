(function (root) {
  const geo = typeof module !== 'undefined' ? require('./geometry.js') : root.zaagGeometry;

  function createZaagPdf(r, project) {
    const fmt = n => new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(n);
    const esc = s => Array.from(String(s).normalize('NFC')).map(c => {
      const code = c.charCodeAt(0);
      if (c === '(' || c === ')' || c === '\\') return '\\' + c;
      if (code >= 32 && code <= 126) return c;
      if (code >= 160 && code <= 255) return '\\' + code.toString(8).padStart(3, '0');
      return '?';
    }).join('');

    const pages = [];
    let stream = '';
    let y = 0;

    const text = (x, pos, s, size = 10, bold = false, color = '0.14 0.21 0.25') => {
      stream += color + ' rg BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf 1 0 0 1 ' + x + ' ' + pos + ' Tm (' + esc(s) + ') Tj ET\n';
    };
    const rect = (x, pos, w, h, c) => {
      if (w > 0) stream += c + ' rg ' + x.toFixed(3) + ' ' + pos.toFixed(3) + ' ' + w.toFixed(3) + ' ' + h.toFixed(3) + ' re f\n';
    };
    const polygon = (x, pos, h, c, pts) => {
      const points = pts.map(([dx, dy]) => [(x + dx).toFixed(3), (pos + h - dy).toFixed(3)]);
      stream += c + ' rg ' + points[0].join(' ') + ' m ' + points.slice(1).map(p => p.join(' ') + ' l').join(' ') + ' h f\n';
    };

    function finish() {
      text(42, 27, 'Zaagplan Pro  |  Alle lengtes in mm  |  Pagina ' + (pages.length + 1), 9, false, '0.30 0.39 0.43');
      pages.push(stream);
      stream = '';
    }
    function newPage() {
      if (stream) finish();
      rect(0, 787, 595, 55, '0.06 0.18 0.22');
      text(42, 808, 'ZAAGPLAN PRO', 20, true, '1 1 1');
      y = 762;
    }
    function ensure(n) {
      if (y - n < 48) newPage();
    }
    function line(s, size = 10, bold = false) {
      ensure(size + 6);
      text(42, y, s, size, bold);
      y -= size + 6;
    }
    function wrap(s, max = 92) {
      const chunks = [];
      for (const word of String(s).split(/\s+/)) {
        const last = chunks.length - 1;
        if (last >= 0 && chunks[last].length + word.length + 1 <= max) chunks[last] += ' ' + word;
        else for (let i = 0; i < word.length; i += max) chunks.push(word.slice(i, i + max));
      }
      return chunks;
    }
    const wrapped = (s, size = 10, bold = false) => wrap(s, size >= 13 ? 66 : 92).forEach(t => line(t, size, bold));

    newPage();
    if (project) wrapped('Project: ' + project, 14, true);
    wrapped('Handelslengtes: ' + (r.stockLengths || [r.stock]).map(l => fmt(l) + ' mm').join(' / ') + '   |   Zaagsnede: ' + fmt(r.kerf) + ' mm   |   Trim/klem: ' + fmt(r.trimStart || 0) + ' / ' + fmt(r.trimEnd || 0) + ' mm', 10);
    line('Bestellen: ' + r.buyBars + ' lengtes (' + fmt((r.totalBoughtLength || 0) / 1000) + ' m)   |   Voorraad: ' + r.fromStock + '   |   Benutting: ' + fmt(r.util) + '%   |   Stuks: ' + r.planned + '/' + r.pieces, 11, true);
    if (r.unplacedCount) wrapped('LET OP: ' + r.unplacedCount + ' stukken niet ingepland. Controleer beschikbare lengtes.', 11, true);
    wrapped('Som stuklengtes: ' + fmt(r.net) + ' mm   |   Rest: ' + fmt(r.waste) + ' mm (herbruikbaar ' + fmt(r.reusableWaste || 0) + ' mm)   |   Zaagverlies & trim: ' + fmt(r.loss) + ' mm');
    if (r.netWeightKg > 0 || r.totalCost > 0) {
      wrapped((r.netWeightKg > 0 ? 'Gewicht: ' + fmt(r.netWeightKg) + ' kg netto / ' + fmt(r.grossWeightKg) + ' kg bruto   |   Oppervlak: ' + fmt(r.surfaceAreaM2) + ' m2' : '') + (r.totalCost > 0 ? '   |   Kosten: EUR ' + fmt(r.totalCost) : ''));
    }
    wrapped('Verstekbesparing: ' + fmt(r.saved) + ' mm | ' + r.shared + ' gedeelde schuine sneden | Totaal zaagsneden: ' + (r.totalCuts || 0));
    wrapped('L/R = hoek op zaagbed. * = om lengte-as gedraaid. <> = kop-staart gedraaid. Maten tussen [@ ...] zijn de aanslagposities.');

    y -= 9;
    line('BESTELLIJST', 13, true);
    for (const g of r.profiles) {
      wrapped(
        g.profile + '  |  ' + g.fromStock + ' voorraad  |  ' + g.buyBars + ' bestellen  |  ' + g.pieces + ' stuks  |  Benut ' + fmt(g.util) + '%' +
        (g.netWeightKg > 0 ? '  |  ' + fmt(g.netWeightKg) + ' kg' : '') +
        (g.totalCost > 0 ? '  |  EUR ' + fmt(g.totalCost) : '')
      );
    }

    if (r.totalInventory) {
      y -= 10;
      line('VOORRAADVERBRUIK', 13, true);
      for (const v of r.inventory) wrapped(v.profile + ' | ' + fmt(v.length) + ' mm | ' + v.available + ' beschikbaar | ' + v.used + ' gebruikt | ' + v.unused + ' over');
    }

    y -= 10;
    line('VISUEEL ZAAGPLAN & AANSLAGMATEN', 13, true);
    for (const g of r.profiles) {
      ensure(85);
      wrapped(g.profile + ' - ' + g.fromStock + ' voorraad, ' + g.buyBars + ' nieuw', 12, true);
      for (const p of g.patterns) {
        const label = p.count + 'x ' + (p.source === 'inventory' ? 'voorraad' : 'nieuw') + ' ' + fmt(p.capacity) + ' mm | rest ' + fmt(p.remaining) + ' mm' + (p.reusable && p.remaining > 0 ? ' (herbruikbaar)' : '') + ' | zaagverlies ' + fmt(p.loss) + ' mm | bespaard ' + fmt(p.saved) + ' mm';
        ensure(60);
        wrapped(label, 10, true);
        ensure(30);
        const shapes = geo.stockShapes(p, p.capacity, 511, 17);
        rect(42, y - 14, 511, 17, '0.96 0.97 0.97');
        if (p.trimStart > 0) rect(42, y - 14, shapes.trimStartEnd, 17, '0.36 0.47 0.52');
        rect(42 + shapes.restStart, y - 14, 511 - shapes.restStart, 17, p.reusable ? '0.80 0.91 0.87' : '0.85 0.89 0.90');
        for (const s of shapes.shapes) {
          polygon(42, y - 14, 17, s.index % 2 ? '0.12 0.48 0.45' : '0.07 0.55 0.47', s.points);
          const c = s.cut;
          const w = c.length / p.capacity * 511;
          if (w >= 48) {
            const lbl = fmt(c.length) + (c.flipped ? ' *' : '') + (c.endFlipped ? ' <>' : '');
            text(42 + s.center - lbl.length * 2.15, y - 9, lbl, 8, false, '1 1 1');
          }
        }
        for (const s of shapes.seams) if (s.width > 1e-8) polygon(42, y - 14, 17, '0.94 0.66 0.28', s.points);
        y -= 24;
        for (const [i, c] of p.cuts.entries()) {
          const placed = geo.placedAngles(c);
          wrapped((i + 1) + '. ' + (c.label ? c.label + ' - ' : '') + fmt(c.length) + ' mm (L ' + fmt(placed.left) + '° / R ' + fmt(placed.right) + '°) [@ ' + fmt(Math.round(c.start * 10) / 10) + ' -> ' + fmt(Math.round((c.end ?? c.start + c.length) * 10) / 10) + ' mm]' + (c.flipped ? ' *' : '') + (c.endFlipped ? ' <>' : ''));
        }
        y -= 6;
      }
      for (const c of g.unplaced) wrapped('NIET INGEPLAND: ' + c.qty + ' x ' + fmt(c.length) + ' mm (L ' + fmt(c.left) + '° / R ' + fmt(c.right) + '°)', 10, true);
      y -= 8;
    }

    finish();
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
    ];
    const kids = [];
    for (const p of pages) {
      const pageId = objs.length + 1;
      const contentId = pageId + 1;
      kids.push(pageId + ' 0 R');
      objs.push(
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + contentId + ' 0 R >>',
        '<< /Length ' + p.length + ' >>\nstream\n' + p + 'endstream'
      );
    }
    objs[1] = '<< /Type /Pages /Count ' + pages.length + ' /Kids [ ' + kids.join(' ') + ' ] >>';
    let doc = '%PDF-1.4\n';
    const offsets = [0];
    for (let i = 0; i < objs.length; i++) {
      offsets.push(doc.length);
      doc += (i + 1) + ' 0 obj\n' + objs[i] + '\nendobj\n';
    }
    const start = doc.length;
    doc += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n' + offsets.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n';
    return doc;
  }

  if (typeof module !== 'undefined') module.exports = createZaagPdf;
  else root.createZaagPdf = createZaagPdf;
})(typeof globalThis !== 'undefined' ? globalThis : this);
