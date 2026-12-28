(function (root) {
  const EPS = 1e-7;
  const cot = a => (Math.abs(a - 90) < EPS ? 0 : 1 / Math.tan(a * Math.PI / 180));

  const MATERIALS = {
    steel: { id: 'steel', label: 'Staal (S235/S355)', densityKgDm3: 7.85, defaultKerf: 2, defaultStock: 6000 },
    stainless304: { id: 'stainless304', label: 'RVS 304 (1.4301)', densityKgDm3: 7.90, defaultKerf: 2, defaultStock: 6000 },
    stainless316: { id: 'stainless316', label: 'RVS 316 (1.4404)', densityKgDm3: 7.98, defaultKerf: 2, defaultStock: 6000 },
    aluminum: { id: 'aluminum', label: 'Aluminium (EN AW-6060)', densityKgDm3: 2.70, defaultKerf: 3, defaultStock: 6000 },
    custom: { id: 'custom', label: 'Aangepast metaal', densityKgDm3: 7.85, defaultKerf: 2, defaultStock: 6000 }
  };

  function resolveMaterialId(id) {
    if (MATERIALS[id]) return id;
    if (id === 'stainless') return 'stainless304';
    return 'steel';
  }

  // Common structural profiles (European IPE/HEA/UNP & common steel/wood presets)
  // areaMm2 and perimeterMm allow weight & coating calculations even without WxHxT format.
  const STANDARD_SECTIONS = {
    'ipe 80': { w: 46, h: 80, areaMm2: 764, kgPerMeter: 6.0, perimeterMm: 328 },
    'ipe 100': { w: 55, h: 100, areaMm2: 1032, kgPerMeter: 8.1, perimeterMm: 400 },
    'ipe 120': { w: 64, h: 120, areaMm2: 1321, kgPerMeter: 10.4, perimeterMm: 475 },
    'ipe 140': { w: 73, h: 140, areaMm2: 1643, kgPerMeter: 12.9, perimeterMm: 551 },
    'ipe 160': { w: 82, h: 160, areaMm2: 2009, kgPerMeter: 15.8, perimeterMm: 623 },
    'ipe 180': { w: 91, h: 180, areaMm2: 2395, kgPerMeter: 18.8, perimeterMm: 698 },
    'ipe 200': { w: 100, h: 200, areaMm2: 2848, kgPerMeter: 22.4, perimeterMm: 768 },
    'hea 100': { w: 100, h: 96, areaMm2: 2124, kgPerMeter: 16.7, perimeterMm: 561 },
    'hea 120': { w: 120, h: 114, areaMm2: 2534, kgPerMeter: 19.9, perimeterMm: 677 },
    'hea 140': { w: 140, h: 133, areaMm2: 3142, kgPerMeter: 24.7, perimeterMm: 794 },
    'hea 160': { w: 160, h: 152, areaMm2: 3877, kgPerMeter: 30.4, perimeterMm: 906 },
    'hea 180': { w: 180, h: 171, areaMm2: 4525, kgPerMeter: 35.5, perimeterMm: 1020 },
    'hea 200': { w: 200, h: 190, areaMm2: 5383, kgPerMeter: 42.3, perimeterMm: 1136 },
    'unp 80': { w: 45, h: 80, areaMm2: 1100, kgPerMeter: 8.64, perimeterMm: 312 },
    'unp 100': { w: 50, h: 100, areaMm2: 1350, kgPerMeter: 10.6, perimeterMm: 372 },
    'unp 120': { w: 55, h: 120, areaMm2: 1700, kgPerMeter: 13.4, perimeterMm: 434 },
    'unp 140': { w: 60, h: 140, areaMm2: 2040, kgPerMeter: 16.0, perimeterMm: 494 },
    'unp 160': { w: 65, h: 160, areaMm2: 2400, kgPerMeter: 18.8, perimeterMm: 552 }
  };

  function profileName(name) {
    return String(name || '')
      .trim()
      .replace(/,/g, '.')
      .replace(/\s*[xX×]\s*/g, 'x');
  }

  function parseProfileSpec(name) {
    const clean = profileName(name);
    const key = clean.toLowerCase().replace(/\s+/g, ' ');
    if (STANDARD_SECTIONS[key]) {
      const s = STANDARD_SECTIONS[key];
      return {
        w: s.w,
        h: s.h,
        t: null,
        round: false,
        areaMm2: s.areaMm2,
        perimeterMm: s.perimeterMm,
        nominalKgPerMeter: s.kgPerMeter
      };
    }

    const round = clean.match(/(?:ø|⌀|diam(?:eter)?\s*)\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/i);
    if (round) {
      const d = Number(round[1]);
      const t = round[2] ? Number(round[2]) : null;
      const r = d / 2;
      let areaMm2 = Math.PI * r * r;
      if (t !== null && t > 0 && t * 2 < d) {
        const ri = r - t;
        areaMm2 = Math.PI * (r * r - ri * ri);
      }
      return {
        w: d,
        h: d,
        t,
        round: true,
        areaMm2,
        perimeterMm: Math.PI * d,
        nominalKgPerMeter: null
      };
    }

    const rect = clean.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/i);
    if (rect) {
      const w = Number(rect[1]);
      const h = Number(rect[2]);
      const t = rect[3] ? Number(rect[3]) : null;
      let areaMm2 = w * h;
      if (t !== null && t > 0 && t * 2 < Math.min(w, h)) {
        areaMm2 = w * h - (w - 2 * t) * (h - 2 * t);
      }
      return {
        w,
        h,
        t,
        round: false,
        areaMm2,
        perimeterMm: 2 * (w + h),
        nominalKgPerMeter: null
      };
    }

    return {
      w: null,
      h: null,
      t: null,
      round: false,
      areaMm2: null,
      perimeterMm: null,
      nominalKgPerMeter: null
    };
  }

  function profileHeight(name) {
    return parseProfileSpec(name).h;
  }

  function parseStockLengths(primaryStock, extraLengths) {
    const out = [];
    const pushVal = v => {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0 && n <= 1000000 && !out.some(x => Math.abs(x - n) < EPS)) {
        out.push(n);
      }
    };
    if (Array.isArray(extraLengths)) extraLengths.forEach(pushVal);
    else if (typeof extraLengths === 'string') extraLengths.split(/[,;\s]+/).filter(Boolean).forEach(pushVal);
    pushVal(primaryStock);
    out.sort((a, b) => a - b);
    return out;
  }

  function calculate(stock, kerf, rows, allowFlip = true, inventory = [], options = {}) {
    if (!Number.isFinite(stock) || stock <= 0 || stock > 1000000) {
      throw Error('Vul een geldige handelslengte in.');
    }
    if (!Number.isFinite(kerf) || kerf < 0 || kerf >= stock) {
      throw Error('Vul een geldige zaagsnede in, kleiner dan de handelslengte.');
    }

    const trimStart = Number(options.trimStart ?? 0);
    const trimEnd = Number(options.trimEnd ?? 0);
    const minReusableOffcut = Number(options.minReusableOffcut ?? 400);
    const optimizeNesting = options.optimizeNesting !== false;
    const allowEndFlip = options.allowEndFlip !== false;
    const defaultMaterial = resolveMaterialId(options.material);
    const defaultDensity = Number.isFinite(Number(options.densityKgDm3)) && Number(options.densityKgDm3) > 0
      ? Number(options.densityKgDm3)
      : MATERIALS[defaultMaterial].densityKgDm3;
    const defaultPricePerMeter = Number.isFinite(Number(options.pricePerMeter)) && Number(options.pricePerMeter) >= 0
      ? Number(options.pricePerMeter)
      : 0;
    const cutCost = Number.isFinite(Number(options.cutCost)) && Number(options.cutCost) >= 0
      ? Number(options.cutCost)
      : 0;

    if (!Number.isFinite(trimStart) || trimStart < 0 || trimStart >= stock) {
      throw Error('Kop-trimtoeslag moet 0 of positief zijn en kleiner dan de handelslengte.');
    }
    if (!Number.isFinite(trimEnd) || trimEnd < 0 || trimStart + trimEnd >= stock) {
      throw Error('De som van trim- en klemtoeslag moet kleiner zijn dan de handelslengte.');
    }
    if (!Number.isFinite(minReusableOffcut) || minReusableOffcut < 0) {
      throw Error('Minimale herbruikbare restlengte moet 0 of groter zijn.');
    }

    const globalStockLengths = parseStockLengths(stock, options.stockLengths);
    const profileSettings = options.profileSettings && typeof options.profileSettings === 'object'
      ? options.profileSettings
      : {};

    const groups = new Map();
    const inventoryMap = new Map();
    let totalPieces = 0;
    let totalInventory = 0;

    for (const [i, row] of inventory.entries()) {
      const profile = profileName(row.profile);
      const length = Number(row.length);
      const qty = Number(row.qty);
      if (!profile || !Number.isFinite(length) || length <= 0 || length > 1000000 || !Number.isSafeInteger(qty) || qty < 1) {
        throw Error('Voorraadregel ' + (i + 1) + ': vul profiel, lengte en een heel aantal in.');
      }
      totalInventory += qty;
      if (totalInventory > 10000) throw Error('Voer maximaal 10.000 voorraadlengtes in.');
      const key = profile.toLowerCase();
      const id = JSON.stringify([key, length]);
      if (!inventoryMap.has(id)) {
        inventoryMap.set(id, { id, key, profile, length, available: 0, used: 0 });
      }
      inventoryMap.get(id).available += qty;
    }

    const stockEntries = Array.from(inventoryMap.values());
    const projected = a => (kerf === 0 ? 0 : kerf / Math.sin(a * Math.PI / 180));

    for (const [i, row] of rows.entries()) {
      const length = Number(row.length);
      const qty = Number(row.qty);
      const left = Number(row.left ?? 90);
      const right = Number(row.linked ? (row.left ?? 90) : (row.right ?? 90));
      if (!Number.isFinite(left) || !Number.isFinite(right) || left <= 0 || left >= 180 || right <= 0 || right >= 180) {
        throw Error('Regel ' + (i + 1) + ': vul hoeken tussen 0° en 180° in.');
      }
      if (!Number.isFinite(length) || length <= 0 || !Number.isSafeInteger(qty) || qty < 1) {
        throw Error('Regel ' + (i + 1) + ': gebruik een positieve lengte en een heel aantal stuks.');
      }
      const profile = profileName(row.profile) || 'Geen profiel opgegeven';
      const key = profile.toLowerCase();
      const height = row.height === '' || row.height == null ? profileHeight(profile) : Number(row.height);
      if (height !== null && (!Number.isFinite(height) || height <= 0)) {
        throw Error('Regel ' + (i + 1) + ': zaaghoogte moet positief zijn.');
      }
      if (height !== null && Math.abs(cot(left)) * height + Math.abs(cot(right)) * height > 2 * length + EPS) {
        throw Error('Regel ' + (i + 1) + ': de hoeken zijn te scherp voor deze lengte en zaaghoogte.');
      }
      totalPieces += qty;
      if (totalPieces > 10000) throw Error('Voer maximaal 10.000 zaagstukken per berekening in.');
      if (!groups.has(key)) groups.set(key, { profile, key, items: [] });
      const g = groups.get(key);
      if (height !== null && g.items.some(c => c.height !== null && Math.abs(c.height - height) > EPS)) {
        throw Error('Gebruik dezelfde zaaghoogte voor gelijke kokermaten.');
      }
      const leftOffset = height === null ? 0 : height * cot(left);
      const rightOffset = height === null ? 0 : height * cot(right);
      const lt = Math.max(0, leftOffset);
      const lb = Math.max(0, -leftOffset);
      const rt = Math.max(0, rightOffset);
      const rb = Math.max(0, -rightOffset);
      if (height !== null && (lt + rt > length + EPS || lb + rb > length + EPS)) {
        throw Error('Regel ' + (i + 1) + ': de schuine uiteinden kruisen elkaar. Controleer lengte en hoogte.');
      }
      const item = {
        length,
        left,
        right,
        placedLeft: left,
        placedRight: right,
        height,
        lt,
        lb,
        rt,
        rb,
        kLeft: projected(left),
        kRight: projected(right),
        flipped: false,
        endFlipped: false,
        label: String(row.label || '').trim()
      };
      for (let j = 0; j < qty; j++) g.items.push(item);
    }

    const profiles = [];
    const reusableOffcutsMap = new Map();
    let bars = 0;
    let buyBars = 0;
    let fromStock = 0;
    let stockUsedLength = 0;
    let totalBoughtLength = 0;
    let net = 0;
    let loss = 0;
    let waste = 0;
    let reusableWaste = 0;
    let scrapWaste = 0;
    let saved = 0;
    let shared = 0;
    let missingHeight = 0;
    let material = 0;
    let totalCapacity = 0;
    let unplacedCount = 0;
    let stockPieces = 0;
    let netWeightKg = 0;
    let grossWeightKg = 0;
    let surfaceAreaM2 = 0;
    let materialCost = 0;
    let cutCostTotal = 0;
    let totalCuts = 0;
    let exactProfiles = 0;
    let optimizedMoves = 0;

    const solverStart = Date.now();
    const GLOBAL_BUDGET_MS = 180;

    for (const g of groups.values()) {
      const entries = stockEntries.filter(e => e.key === g.key);
      const pCfg = profileSettings[g.key] || {};
      const groupStockLengths = pCfg.stockLengths ? parseStockLengths(pCfg.stockLengths[0] || stock, pCfg.stockLengths) : globalStockLengths;
      for (const len of groupStockLengths) {
        if (trimStart + trimEnd >= len) {
          throw Error('Handelslengte ' + len + ' mm voor ' + g.profile + ' is te klein voor de ingestelde trim-/klemtoeslag.');
        }
      }

      const orientCache = new WeakMap();
      function orientations(item) {
        let cached = orientCache.get(item);
        if (cached) return cached;
        const variants = [item];
        if (allowFlip && item.height !== null) {
          variants.push({
            ...item,
            flipped: true,
            endFlipped: false,
            placedLeft: 180 - item.left,
            placedRight: 180 - item.right,
            lt: item.lb,
            lb: item.lt,
            rt: item.rb,
            rb: item.rt
          });
        }
        if (allowEndFlip) {
          variants.push({
            ...item,
            flipped: false,
            endFlipped: true,
            placedLeft: 180 - item.right,
            placedRight: 180 - item.left,
            lt: item.rb,
            lb: item.rt,
            rt: item.lb,
            rb: item.lt,
            kLeft: item.kRight,
            kRight: item.kLeft
          });
          if (allowFlip && item.height !== null) {
            variants.push({
              ...item,
              flipped: true,
              endFlipped: true,
              placedLeft: item.right,
              placedRight: item.left,
              lt: item.rt,
              lb: item.rb,
              rt: item.lt,
              rb: item.lb,
              kLeft: item.kRight,
              kRight: item.kLeft
            });
          }
        }
        const unique = [];
        const seen = new Set();
        for (const v of variants) {
          const sig = [
            v.lt.toFixed(6),
            v.lb.toFixed(6),
            v.rt.toFixed(6),
            v.rb.toFixed(6),
            v.placedLeft.toFixed(4),
            v.placedRight.toFixed(4)
          ].join('|');
          if (!seen.has(sig)) {
            seen.add(sig);
            unique.push(v);
          }
        }
        orientCache.set(item, unique);
        return unique;
      }

      const blank = (capacity, entry = null) => ({
        capacity,
        entry,
        trimStart: entry ? 0 : trimStart,
        trimEnd: entry ? 0 : trimEnd,
        cuts: [],
        used: entry ? 0 : trimStart,
        loss: entry ? 0 : trimStart,
        saved: 0,
        shared: 0
      });

      const initial = () =>
        entries
          .flatMap(e => Array.from({ length: Math.min(e.available, g.items.length) }, () => blank(e.length, e)))
          .sort((a, b) => a.capacity - b.capacity);

      // Exact polygon-separated placement on bar b after b.cuts.at(-1)
      function placement(b, c) {
        const limit = b.capacity - b.trimEnd + EPS;
        const prev = b.cuts.at(-1);
        if (!prev) {
          const start = b.trimStart;
          const used = start + c.length + c.kRight;
          return used <= limit
            ? { b, c, start, used, overlap: 0, extra: 0, match: false, saving: 0 }
            : null;
        }
        const known = prev.height !== null && c.height !== null && Math.abs(prev.height - c.height) < EPS;
        const bothSquare = Math.abs(prev.placedRight - 90) < EPS && Math.abs(c.placedLeft - 90) < EPS;
        const matches = bothSquare || (known && Math.abs((prev.rt - prev.rb) - (c.lb - c.lt)) < EPS);

        let start;
        let overlap;
        let extra;
        if (known) {
          const sep = matches ? prev.kRight : (prev.kRight + c.kLeft);
          const minTop = (prev.start + prev.length - prev.rt) - c.lt + sep;
          const minBot = (prev.start + prev.length - prev.rb) - c.lb + sep;
          start = Math.max(minTop, minBot);
          extra = matches ? 0 : c.kLeft;
          overlap = Math.max(0, (prev.start + prev.length + prev.kRight + extra) - start);
        } else {
          extra = matches ? 0 : c.kLeft;
          overlap = 0;
          start = b.used + extra;
        }

        const used = start + c.length + c.kRight;
        if (used > limit) return null;
        const saving = overlap + (matches && !bothSquare ? c.kLeft : 0);
        return { b, c, start, used, overlap, extra, match: matches, saving };
      }

      function append(candidate) {
        const { b, c, start, used, overlap, extra, match } = candidate;
        b.cuts.push({ ...c, start, overlapBefore: overlap, extraBefore: extra, sharedBefore: match });
        b.used = used;
        b.loss += c.kRight + extra;
        b.saved += overlap;
        if (match && overlap > EPS) b.shared++;
      }

      function buildBar(capacity, entry, orderedCuts) {
        const b = blank(capacity, entry);
        for (const c of orderedCuts) {
          const v = placement(b, c);
          if (!v) return null;
          append(v);
        }
        return b;
      }

      // Try placing an exact list of items onto one bar in optimal miter order
      function tryPackSingleBar(capacity, entry, rawItems) {
        const n = rawItems.length;
        if (n === 0) return blank(capacity, entry);
        if (n <= 6) {
          let bestBar = null;
          const usedIdx = new Array(n).fill(false);
          const cur = [];
          function dfs(depth, prevCut, curUsed, curSaved) {
            if (depth === n) {
              if (!bestBar || curUsed < bestBar.used - EPS || (Math.abs(curUsed - bestBar.used) < EPS && curSaved > bestBar.saved + EPS)) {
                const built = buildBar(capacity, entry, cur);
                if (built) bestBar = built;
              }
              return;
            }
            const seenSig = new Set();
            for (let i = 0; i < n; i++) {
              if (usedIdx[i]) continue;
              const item = rawItems[i];
              for (const v of orientations(item)) {
                const sig = [item.length, v.lt.toFixed(4), v.lb.toFixed(4), v.rt.toFixed(4), v.rb.toFixed(4)].join(',');
                if (seenSig.has(sig)) continue;
                seenSig.add(sig);
                const dummy = {
                  capacity,
                  trimStart: entry ? 0 : trimStart,
                  trimEnd: entry ? 0 : trimEnd,
                  used: curUsed,
                  cuts: prevCut ? [prevCut] : []
                };
                const pl = placement(dummy, v);
                if (!pl || (bestBar && pl.used > bestBar.used + EPS)) continue;
                usedIdx[i] = true;
                const placed = { ...v, _src: item, start: pl.start };
                cur.push(placed);
                dfs(depth + 1, placed, pl.used, curSaved + pl.saving);
                cur.pop();
                usedIdx[i] = false;
              }
            }
          }
          dfs(0, null, entry ? 0 : trimStart, 0);
          return bestBar;
        }
        // Greedy best-next miter chaining for larger bars
        const rem = rawItems.slice().sort((a, b) => b.length - a.length);
        const fresh = blank(capacity, entry);
        const first = rem.shift();
        const firstPl = placement(fresh, { ...orientations(first)[0], _src: first });
        if (!firstPl) return null;
        append(firstPl);
        while (rem.length) {
          let bestIdx = -1;
          let bestPl = null;
          for (let i = 0; i < rem.length; i++) {
            for (const v of orientations(rem[i])) {
              const pl = placement(fresh, { ...v, _src: rem[i] });
              if (!pl) continue;
              if (!bestPl || pl.saving > bestPl.saving + EPS || (Math.abs(pl.saving - bestPl.saving) < EPS && pl.c.length > bestPl.c.length)) {
                bestIdx = i;
                bestPl = pl;
              }
            }
          }
          if (!bestPl) return null;
          append(bestPl);
          rem.splice(bestIdx, 1);
        }
        return fresh;
      }

      // Exact optimal ordering & orientation of cuts already assigned to a single bar
      function optimizeSingleBar(b) {
        const n = b.cuts.length;
        if (n <= 1) return b;
        const rawItems = b.cuts.map(c => c._src || c);
        if (rawItems.every(c => Math.abs(c.left - 90) < EPS && Math.abs(c.right - 90) < EPS)) {
          return b;
        }
        const opt = tryPackSingleBar(b.capacity, b.entry, rawItems);
        if (opt && (opt.used < b.used - EPS || (Math.abs(opt.used - b.used) < EPS && opt.saved > b.saved + EPS))) {
          return opt;
        }
        return b;
      }

      const pMaterial = pCfg.material ? resolveMaterialId(pCfg.material) : defaultMaterial;
      const pPricePerMeter = Number.isFinite(Number(pCfg.pricePerMeter)) && Number(pCfg.pricePerMeter) >= 0
        ? Number(pCfg.pricePerMeter)
        : defaultPricePerMeter;

      function barCost(capacity, entry) {
        if (entry) return 0;
        return (capacity / 1000) * pPricePerMeter;
      }

      function score(o) {
        const bought = o.bins.filter(b => !b.entry);
        const owned = o.bins.filter(b => b.entry);
        const boughtCap = bought.reduce((s, b) => s + b.capacity, 0);
        const boughtCost = bought.reduce((s, b) => s + barCost(b.capacity, null), 0);
        const scrap = o.bins.reduce((s, b) => {
          const rem = Math.max(0, b.capacity - b.used);
          return s + (rem < minReusableOffcut ? rem : 0);
        }, 0);
        const totalSaved = o.bins.reduce((s, b) => s + b.saved, 0);
        return [
          o.unplaced.length,
          pPricePerMeter > 0 ? Math.round(boughtCost * 1000) / 1000 : 0,
          boughtCap,
          bought.length,
          scrap,
          o.bins.reduce((s, b) => s + b.capacity, 0),
          o.bins.reduce((s, b) => s + b.used, 0),
          -totalSaved,
          owned.length
        ];
      }

      function compareSolutions(a, b) {
        const x = score(a);
        const y = score(b);
        for (let i = 0; i < x.length; i++) {
          if (Math.abs(x[i] - y[i]) > EPS) return x[i] - y[i];
        }
        return 0;
      }

      function pack(items, { preferSaving, preferOpen, stockChoice = 'auto' }) {
        const bins = initial();
        const unplaced = [];
        for (const item of items) {
          let chosen = null;
          const opts = orientations(item).map(v => ({ ...v, _src: item }));
          const better = (a, b) => {
            if (!!a.b.entry !== !!b.b.entry) return !!a.b.entry;
            const aRest = a.b.capacity - a.used;
            const bRest = b.b.capacity - b.used;
            if (preferSaving && Math.abs(a.saving - b.saving) > EPS) return a.saving > b.saving;
            if (preferOpen && !!a.b.cuts.length !== !!b.b.cuts.length) return !!a.b.cuts.length;
            return aRest < bRest - EPS || (Math.abs(aRest - bRest) < EPS && a.saving > b.saving + EPS);
          };
          const seen = new Set();
          for (const b of bins) {
            const key = b.cuts.length ? null : JSON.stringify([b.entry?.id, b.capacity]);
            if (key !== null) {
              if (seen.has(key)) continue;
              seen.add(key);
            }
            for (const c of opts) {
              const v = placement(b, c);
              if (v && (!chosen || better(v, chosen))) chosen = v;
            }
          }
          if (!chosen) {
            const lens = stockChoice === 'auto'
              ? groupStockLengths
              : [stockChoice];
            let bestNew = null;
            for (const cap of lens) {
              const b = blank(cap);
              for (const c of opts) {
                const v = placement(b, c);
                if (!v) continue;
                // Pick shortest stock length that fits nicely when single/auto
                if (!bestNew || (stockChoice === 'auto' ? b.capacity > bestNew.b.capacity && items.length > 3 : b.capacity < bestNew.b.capacity)) {
                  bestNew = v;
                }
              }
            }
            // Prefer largest stock length for packing density during greedy pass unless items fit tightly on shorter bar
            if (stockChoice === 'auto' && groupStockLengths.length > 1) {
              const smallestFit = [];
              for (const cap of groupStockLengths) {
                const b = blank(cap);
                const v = placement(b, opts[0]);
                if (v) smallestFit.push(v);
              }
              if (smallestFit.length) {
                // Choose longest available bar in first pass so remaining items can share it
                bestNew = smallestFit[smallestFit.length - 1];
              }
            }
            if (bestNew) {
              bins.push(bestNew.b);
              chosen = bestNew;
            } else {
              unplaced.push(item);
            }
          }
          if (chosen) append(chosen);
        }
        return { bins: bins.filter(b => b.cuts.length), unplaced };
      }

      // Best-Bar-Fill (Knapsack / Beam Search) constructive solver:
      // Fills each bar as close to capacity as possible (using inventory first),
      // avoiding greedy FFD traps like [2500+2500] when [2500+1740+1740] uses 1 fewer bar.
      function packBestFill(items, stockChoice = 'auto') {
        const rem = items.slice().sort((a, b) => b.length - a.length);
        const invPool = initial();
        const usedBins = [];

        function bestSubsetForBar(cap, entry, pool) {
          const usable = cap - (entry ? 0 : trimStart + trimEnd);
          // Group identical items by signature to avoid exploring duplicate subsets
          const groupsMap = new Map();
          for (let i = 0; i < pool.length; i++) {
            const it = pool[i];
            const k = [it.length, it.left, it.right, it.height ?? ''].join('|');
            if (!groupsMap.has(k)) groupsMap.set(k, { item: it, indices: [] });
            groupsMap.get(k).indices.push(i);
          }
          const types = Array.from(groupsMap.values());
          const straightAll = types.every(t => Math.abs(t.item.left - 90) < EPS && Math.abs(t.item.right - 90) < EPS);

          if (straightAll && types.length <= 25) {
            // Bounded subset-sum DFS maximizing packed net length
            let bestLen = -1;
            let bestCounts = null;
            const curCounts = new Array(types.length).fill(0);
            let visits = 0;
            const startPos = entry ? 0 : trimStart;

            function dfsFill(idx, usedLen, netLen) {
              if (++visits > 6000) return;
              if (netLen > bestLen + EPS) {
                bestLen = netLen;
                bestCounts = curCounts.slice();
                if (usedLen >= cap - (entry ? 0 : trimEnd) - 1) return;
              }
              if (idx >= types.length) return;
              // Upper bound check
              let maxMore = 0;
              for (let j = idx; j < types.length; j++) {
                maxMore += types[j].indices.length * types[j].item.length;
              }
              if (netLen + maxMore <= bestLen + EPS) return;

              const t = types[idx];
              const step = t.item.length + t.item.kRight;
              const maxFit = Math.min(t.indices.length, Math.floor((cap - (entry ? 0 : trimEnd) - usedLen + EPS) / step));
              for (let c = maxFit; c >= 0; c--) {
                curCounts[idx] = c;
                dfsFill(idx + 1, usedLen + c * step, netLen + c * t.item.length);
                if (visits > 6000) break;
              }
              curCounts[idx] = 0;
            }
            dfsFill(0, startPos, 0);
            if (bestCounts && bestLen > 0) {
              const pickedIndices = [];
              const pickedItems = [];
              for (let i = 0; i < types.length; i++) {
                for (let c = 0; c < bestCounts[i]; c++) {
                  const origIdx = types[i].indices[c];
                  pickedIndices.push(origIdx);
                  pickedItems.push(pool[origIdx]);
                }
              }
              const bar = buildBar(cap, entry, pickedItems.map(it => ({ ...it, _src: it })));
              if (bar) return { bar, pickedIndices };
            }
          }

          // General miter-aware beam fill on a single bar
          const b = blank(cap, entry);
          const taken = new Set();
          while (true) {
            let bestChoice = null;
            for (let i = 0; i < pool.length; i++) {
              if (taken.has(i)) continue;
              for (const v of orientations(pool[i])) {
                const pl = placement(b, { ...v, _src: pool[i] });
                if (!pl) continue;
                const scoreVal = pl.c.length + pl.saving * 1.1;
                if (!bestChoice || scoreVal > bestChoice.scoreVal + EPS) {
                  bestChoice = { idx: i, pl, scoreVal };
                }
              }
            }
            if (!bestChoice) break;
            taken.add(bestChoice.idx);
            append(bestChoice.pl);
          }
          if (!b.cuts.length) return null;
          return { bar: optimizeSingleBar(b), pickedIndices: Array.from(taken) };
        }

        // First use inventory bars where fill ratio is best
        while (rem.length && invPool.length) {
          let bestInv = null;
          for (let k = 0; k < invPool.length; k++) {
            // Skip duplicate inventory lengths already evaluated
            if (k > 0 && Math.abs(invPool[k].capacity - invPool[k - 1].capacity) < EPS) continue;
            const res = bestSubsetForBar(invPool[k].capacity, invPool[k].entry, rem);
            if (!res) continue;
            const fillRatio = res.bar.used / res.bar.capacity;
            if (!bestInv || fillRatio > bestInv.fillRatio + EPS) {
              bestInv = { k, res, fillRatio };
            }
          }
          if (!bestInv) break;
          usedBins.push(bestInv.res.bar);
          invPool.splice(bestInv.k, 1);
          const drop = new Set(bestInv.res.pickedIndices);
          for (let i = rem.length - 1; i >= 0; i--) if (drop.has(i)) rem.splice(i, 1);
        }

        // Then fill new stock bars
        const lens = stockChoice === 'auto' ? groupStockLengths : [stockChoice];
        const unplaced = [];
        while (rem.length) {
          let bestNew = null;
          for (const cap of lens) {
            const res = bestSubsetForBar(cap, null, rem);
            if (!res) continue;
            const rest = res.bar.capacity - res.bar.used;
            const fillRatio = res.bar.cuts.reduce((s, c) => s + c.length, 0) / res.bar.capacity;
            if (!bestNew || fillRatio > bestNew.fillRatio + EPS || (Math.abs(fillRatio - bestNew.fillRatio) < EPS && rest < bestNew.rest)) {
              bestNew = { res, fillRatio, rest };
            }
          }
          if (!bestNew) {
            unplaced.push(...rem);
            break;
          }
          usedBins.push(bestNew.res.bar);
          const drop = new Set(bestNew.res.pickedIndices);
          for (let i = rem.length - 1; i >= 0; i--) if (drop.has(i)) rem.splice(i, 1);
        }
        return { bins: usedBins, unplaced };
      }

      // Shrink any bought bar to the smallest available stock length that fits its cuts
      function shrinkBoughtBars(sol) {
        if (groupStockLengths.length <= 1) return sol;
        const nextBins = sol.bins.map(b => {
          if (b.entry) return b;
          const optB = optimizeSingleBar(b);
          for (const cap of groupStockLengths) {
            if (cap + EPS >= optB.used + trimEnd) {
              const shrunk = buildBar(cap, null, optB.cuts);
              if (shrunk) return shrunk;
            }
          }
          return optB;
        });
        return { bins: nextBins, unplaced: sol.unplaced };
      }

      // Local search: try eliminating the least-utilized bought bar by moving its pieces into other bars
      function localImprove(sol) {
        let current = {
          bins: sol.bins.map(b => optimizeSingleBar(b)),
          unplaced: sol.unplaced
        };
        if (current.unplaced.length || current.bins.length <= 1) return shrinkBoughtBars(current);
        let improved = true;
        let guard = 0;
        while (improved && guard++ < 15 && Date.now() - solverStart < GLOBAL_BUDGET_MS) {
          improved = false;
          const boughtIndices = current.bins
            .map((b, idx) => ({ b, idx, fill: b.used / b.capacity }))
            .filter(x => !x.b.entry)
            .sort((a, b) => a.fill - b.fill);

          for (const target of boughtIndices) {
            const victim = current.bins[target.idx];
            if (victim.cuts.length > 8) continue;
            const trialBins = current.bins.filter((_, idx) => idx !== target.idx).map(b => ({
              ...b,
              cuts: b.cuts.slice()
            }));
            const toPlace = victim.cuts.map(c => c._src || c).sort((a, b) => b.length - a.length);
            let allPlaced = true;
            for (const item of toPlace) {
              let bestSpot = null;
              for (let j = 0; j < trialBins.length; j++) {
                const tb = trialBins[j];
                for (const v of orientations(item)) {
                  const pl = placement(tb, { ...v, _src: item });
                  if (pl) {
                    const rest = tb.capacity - pl.used;
                    if (!bestSpot || rest < bestSpot.rest - EPS) {
                      bestSpot = { j, pl, rest, rebuilt: null };
                    }
                  }
                }
                // Try reordering tb if normal append didn't fit
                if (!bestSpot && tb.cuts.length <= 6) {
                  const combined = tb.cuts.map(c => c._src || c).concat([item]);
                  const opt = tryPackSingleBar(tb.capacity, tb.entry, combined);
                  if (opt && opt.cuts.length === tb.cuts.length + 1 && opt.used <= opt.capacity - opt.trimEnd + EPS) {
                    bestSpot = { j, pl: null, rest: opt.capacity - opt.used, rebuilt: opt };
                  }
                }
              }
              if (!bestSpot) {
                allPlaced = false;
                break;
              }
              if (bestSpot.rebuilt) {
                trialBins[bestSpot.j] = bestSpot.rebuilt;
              } else {
                append(bestSpot.pl);
              }
            }
            if (allPlaced) {
              current = { bins: trialBins.map(optimizeSingleBar), unplaced: [] };
              optimizedMoves++;
              improved = true;
              break;
            }
          }

          // Try 1-for-1 swap between the least-filled bought bar and another bar to enable shrinking or emptying
          if (!improved && boughtIndices.length >= 2) {
            const sparseIdx = boughtIndices[0].idx;
            const sparseBar = current.bins[sparseIdx];
            outerSwap:
            for (let a = 0; a < sparseBar.cuts.length; a++) {
              const itemA = sparseBar.cuts[a]._src || sparseBar.cuts[a];
              for (let bIdx = 0; bIdx < current.bins.length; bIdx++) {
                if (bIdx === sparseIdx) continue;
                const otherBar = current.bins[bIdx];
                if (otherBar.cuts.length > 7) continue;
                for (let b = 0; b < otherBar.cuts.length; b++) {
                  const itemB = otherBar.cuts[b]._src || otherBar.cuts[b];
                  if (Math.abs(itemA.length - itemB.length) < EPS) continue;
                  const newSparseItems = sparseBar.cuts.map((c, idx) => (idx === a ? itemB : (c._src || c)));
                  const newOtherItems = otherBar.cuts.map((c, idx) => (idx === b ? itemA : (c._src || c)));
                  const builtA = tryPackSingleBar(sparseBar.capacity, sparseBar.entry, newSparseItems);
                  const builtB = tryPackSingleBar(otherBar.capacity, otherBar.entry, newOtherItems);
                  if (!builtA || !builtB) continue;
                  const oldMinFill = Math.min(sparseBar.used, otherBar.used);
                  const newMinFill = Math.min(builtA.used, builtB.used);
                  if (newMinFill < oldMinFill - 2) {
                    current.bins[sparseIdx] = builtA;
                    current.bins[bIdx] = builtB;
                    optimizedMoves++;
                    improved = true;
                    break outerSwap;
                  }
                }
              }
            }
          }
        }
        return shrinkBoughtBars(current);
      }

      // Non-optimized mode: retain input sequence and orientation, use one bar at a time,
      // and leave separate kerfs for angled joints instead of nesting their outlines.
      function packInOrder(items) {
        const bins = [];
        const unplaced = [];
        const invPool = entries.flatMap(e =>
          Array.from({ length: Math.min(e.available, items.length) }, () => blank(e.length, e)));
        const primary = Number(pCfg.stockLengths?.[0] || stock);
        const stockChoices = [...groupStockLengths].sort((a, b) =>
          Number(Math.abs(b - primary) < EPS) - Number(Math.abs(a - primary) < EPS) || a - b);
        let current = null;

        function placeInOrder(b, c) {
          const prev = b.cuts.at(-1);
          // Straight adjacent cuts share their ordinary single saw cut.
          if (!prev || (Math.abs(prev.placedRight - 90) < EPS && Math.abs(c.placedLeft - 90) < EPS)) {
            return placement(b, c);
          }
          const extra = c.kLeft;
          const start = b.used + extra;
          const used = start + c.length + c.kRight;
          if (used > b.capacity - b.trimEnd + EPS) return null;
          return { b, c, start, used, overlap: 0, extra, match: false, saving: 0 };
        }

        for (const item of items) {
          const c = { ...item, _src: item };
          let chosen = current && placeInOrder(current, c);
          if (!chosen) {
            for (let i = 0; i < invPool.length; i++) {
              chosen = placeInOrder(invPool[i], c);
              if (chosen) {
                invPool.splice(i, 1);
                break;
              }
            }
            if (!chosen) {
              for (const cap of stockChoices) {
                chosen = placeInOrder(blank(cap), c);
                if (chosen) break;
              }
            }
            if (chosen) {
              current = chosen.b;
              bins.push(current);
            }
          }
          if (chosen) append(chosen);
          else unplaced.push(item);
        }
        return { bins, unplaced };
      }

      let solution;
      if (!optimizeNesting) {
        solution = packInOrder(g.items);
      } else {
        const ordered = [...g.items].sort((a, b) => b.length - a.length || a.left - b.left || a.right - b.right);
        const candidates = [
          pack(ordered, { preferSaving: true, preferOpen: true }),
          pack(ordered, { preferSaving: false, preferOpen: false }),
          pack(ordered, { preferSaving: true, preferOpen: false })
        ];

        if (ordered.length <= 600) {
          candidates.push(packBestFill(ordered, 'auto'));
        }

        for (const cap of groupStockLengths) {
          if (groupStockLengths.length > 1) {
            candidates.push(pack(ordered, { preferSaving: true, preferOpen: true, stockChoice: cap }));
            candidates.push(pack(ordered, { preferSaving: false, preferOpen: false, stockChoice: cap }));
            if (ordered.length <= 600) candidates.push(packBestFill(ordered, cap));
          }
        }

        if (ordered.length <= 1800) {
          const byAngles = [...ordered].sort(
            (a, b) =>
              Math.min(a.left, a.right) - Math.min(b.left, b.right) ||
              Math.max(a.left, a.right) - Math.max(b.left, b.right) ||
              b.length - a.length
          );
          const byPairAffinity = [...ordered].sort(
            (a, b) =>
              Math.abs(a.left - 90) + Math.abs(a.right - 90) > Math.abs(b.left - 90) + Math.abs(b.right - 90)
                ? -1
                : b.length - a.length
          );
          candidates.push(
            pack(byAngles, { preferSaving: true, preferOpen: false }),
            pack(byAngles, { preferSaving: true, preferOpen: true }),
            pack(byPairAffinity, { preferSaving: true, preferOpen: true })
          );
          if (entries.length) {
            candidates.push(pack([...ordered].reverse(), { preferSaving: false, preferOpen: true }));
          }
        }

        const improvedCandidates = candidates.map(localImprove);
        improvedCandidates.sort(compareSolutions);

        // Exact Branch-and-Bound for straight 90° cuts (both inventory-only and new stock!)
        const allStraight = ordered.every(c => Math.abs(c.left - 90) < EPS && Math.abs(c.right - 90) < EPS);
        if (allStraight && ordered.length <= 50 && !improvedCandidates[0].unplaced.length && Date.now() - solverStart < GLOBAL_BUDGET_MS) {
          const maxStockCap = groupStockLengths[groupStockLengths.length - 1];
          const minTotalNeeded = ordered.reduce((s, c) => s + c.length + c.kRight, 0);
          const invBins = initial();
          const bestBoughtCount = improvedCandidates[0].bins.filter(b => !b.entry).length;
          // Try finding a solution with strictly fewer bought bars (or 0 bought bars if inventory suffices)
          const maxAllowedBars = improvedCandidates[0].bins.length;
          const capPool = invBins.map(b => b.capacity);
          const isInvPool = invBins.map(b => true);
          while (capPool.length < maxAllowedBars) {
            capPool.push(maxStockCap);
            isInvPool.push(false);
          }

          if (capPool.length <= 24 && bestBoughtCount > 0) {
            const remaining = capPool.map((cap, idx) => cap - (isInvPool[idx] ? 0 : trimStart + trimEnd));
            const assignment = new Array(ordered.length);
            let visits = 0;
            const MAX_VISITS = 35000;
            let bestExactBought = bestBoughtCount;
            let bestExactAssign = null;

            function searchExact(i, boughtUsedCount) {
              if (++visits > MAX_VISITS) return;
              if (boughtUsedCount >= bestExactBought) return;
              if (i === ordered.length) {
                bestExactBought = boughtUsedCount;
                bestExactAssign = assignment.slice();
                return;
              }
              const size = ordered[i].length + ordered[i].kRight;
              const seenRem = new Set();
              const orderBins = [];
              for (let j = 0; j < remaining.length; j++) {
                if (remaining[j] + EPS < size) continue;
                const isUsed = remaining[j] < capPool[j] - (isInvPool[j] ? 0 : trimStart + trimEnd) - EPS;
                const key = (isInvPool[j] ? 'I:' : 'N:') + remaining[j].toFixed(5) + ':' + (isUsed ? 1 : 0);
                if (seenRem.has(key)) continue;
                seenRem.add(key);
                orderBins.push({ j, rem: remaining[j], isInv: isInvPool[j], isUsed });
              }
              orderBins.sort((a, b) => Number(b.isInv) - Number(a.isInv) || Number(b.isUsed) - Number(a.isUsed) || a.rem - b.rem);
              for (const cand of orderBins) {
                const j = cand.j;
                const nextBought = boughtUsedCount + (!cand.isInv && !cand.isUsed ? 1 : 0);
                if (nextBought >= bestExactBought) continue;
                remaining[j] -= size;
                assignment[i] = j;
                searchExact(i + 1, nextBought);
                remaining[j] += size;
                if (visits > MAX_VISITS) return;
              }
            }

            searchExact(0, 0);
            if (bestExactAssign) {
              const exactBins = capPool.map((cap, idx) => blank(cap, isInvPool[idx] ? invBins[idx].entry : null));
              ordered.forEach((c, i) => append(placement(exactBins[bestExactAssign[i]], { ...c, _src: c })));
              const cleaned = shrinkBoughtBars({ bins: exactBins.filter(b => b.cuts.length), unplaced: [] });
              if (compareSolutions(cleaned, improvedCandidates[0]) < 0) {
                improvedCandidates.unshift(cleaned);
                exactProfiles++;
              }
            }
          }
        }

        solution = improvedCandidates[0];
      }
      const { bins, unplaced } = solution;
      if (optimizeNesting) bins.sort((a, b) => Number(!!b.entry) - Number(!!a.entry) || a.capacity - b.capacity);
      for (const b of bins) if (b.entry) b.entry.used++;

      const bought = bins.filter(b => !b.entry);
      const owned = bins.filter(b => b.entry);
      const allocated = bins.flatMap(b => b.cuts);
      const netG = allocated.reduce((s, c) => s + c.length, 0);
      const lossG = bins.reduce((s, b) => s + b.loss, 0);
      const savedG = bins.reduce((s, b) => s + b.saved, 0);
      const sharedG = bins.reduce((s, b) => s + b.shared, 0);
      const wasteG = bins.reduce((s, b) => s + Math.max(0, b.capacity - b.used), 0);
      const reusableG = bins.reduce((s, b) => {
        const rem = Math.max(0, b.capacity - b.used);
        return s + (rem >= minReusableOffcut ? rem : 0);
      }, 0);
      const scrapG = wasteG - reusableG;
      const capacityG = bins.reduce((s, b) => s + b.capacity, 0);
      const boughtLengthG = bought.reduce((s, b) => s + b.capacity, 0);
      const materialG = allocated.reduce((s, c) => s + c.length - (c.lt + c.lb + c.rt + c.rb) / 2, 0);
      const missingG = g.items.filter(c => c.height === null && (Math.abs(c.left - 90) > EPS || Math.abs(c.right - 90) > EPS)).length;
      const barCutCount = b => b.cuts.reduce((cnt, c, idx) => {
        const leftCut = idx === 0
          ? ((b.trimStart > 0 || Math.abs(c.placedLeft - 90) > EPS) ? 1 : 0)
          : (c.sharedBefore ? 0 : 1);
        return cnt + leftCut + 1;
      }, 0);
      const totalCutsG = bins.reduce((s, b) => s + barCutCount(b), 0);

      // Weight, coating surface area & cost models
      const spec = parseProfileSpec(g.profile);
      const pDensity = Number.isFinite(Number(pCfg.densityKgDm3)) && Number(pCfg.densityKgDm3) > 0
        ? Number(pCfg.densityKgDm3)
        : MATERIALS[pMaterial].densityKgDm3;
      let kgPerMeter = Number.isFinite(Number(pCfg.kgPerMeter)) && Number(pCfg.kgPerMeter) > 0
        ? Number(pCfg.kgPerMeter)
        : null;
      if (kgPerMeter === null) {
        if (spec.nominalKgPerMeter && pMaterial === 'steel') {
          kgPerMeter = spec.nominalKgPerMeter;
        } else if (spec.areaMm2) {
          // area (mm²) * 1000 mm = mm³ -> / 1e6 = dm³ per meter -> * density (kg/dm³)
          kgPerMeter = (spec.areaMm2 / 1000) * pDensity;
        }
      }
      const netWeightG = kgPerMeter ? (materialG / 1000) * kgPerMeter : 0;
      const grossWeightG = kgPerMeter ? (capacityG / 1000) * kgPerMeter : 0;
      const surfaceAreaG = spec.perimeterMm ? (materialG / 1000) * (spec.perimeterMm / 1000) : 0;
      const matCostG = bought.reduce((s, b) => s + barCost(b.capacity, null), 0);
      const cutCostG = totalCutsG * cutCost;
      const totalCostG = matCostG + cutCostG;

      const patterns = new Map();
      let ownNumber = 0;
      let buyNumber = 0;
      bins.forEach((b, binIdx) => {
        const source = b.entry ? 'inventory' : 'purchase';
        const num = b.entry ? ++ownNumber : ++buyNumber;
        const cleanCuts = b.cuts.map(({ _src, ...rest }) => ({
          ...rest,
          end: rest.start + rest.length
        }));
        const remaining = Math.max(0, b.capacity - b.used);
        const reusable = remaining >= minReusableOffcut;
        if (reusable && remaining > 0) {
          const rKey = g.key + '|' + remaining.toFixed(1);
          const existingOff = reusableOffcutsMap.get(rKey) || { profile: g.profile, length: Math.round(remaining * 10) / 10, count: 0 };
          existingOff.count++;
          reusableOffcutsMap.set(rKey, existingOff);
        }
        const key = optimizeNesting ? JSON.stringify([source, b.capacity, cleanCuts]) : String(binIdx);
        const existing = patterns.get(key);
        if (existing) {
          existing.count++;
          existing.numbers.push(num);
        } else {
          patterns.set(key, {
            source,
            capacity: b.capacity,
            trimStart: b.trimStart,
            trimEnd: b.trimEnd,
            cuts: cleanCuts,
            remaining,
            reusable,
            used: b.used,
            loss: b.loss,
            saved: b.saved,
            shared: b.shared,
            cutCount: barCutCount(b),
            cost: barCost(b.capacity, b.entry),
            count: 1,
            numbers: [num]
          });
        }
      });

      const missing = new Map();
      for (const c of unplaced) {
        const key = JSON.stringify([c.length, c.left, c.right]);
        const item = missing.get(key) || { length: c.length, left: c.left, right: c.right, qty: 0 };
        item.qty++;
        missing.set(key, item);
      }

      const stockPiecesG = owned.reduce((s, b) => s + b.cuts.length, 0);
      const stockLengthG = owned.reduce((s, b) => s + b.capacity, 0);

      profiles.push({
        profile: g.profile,
        materialType: pMaterial,
        densityKgDm3: pDensity,
        kgPerMeter: kgPerMeter || 0,
        perimeterMm: spec.perimeterMm || 0,
        stockLengths: groupStockLengths,
        pieces: g.items.length,
        planned: allocated.length,
        bars: bins.length,
        buyBars: bought.length,
        boughtLength: boughtLengthG,
        fromStock: owned.length,
        stockPieces: stockPiecesG,
        stockUsedLength: stockLengthG,
        net: netG,
        loss: lossG,
        waste: wasteG,
        reusableWaste: reusableG,
        scrapWaste: scrapG,
        saved: savedG,
        shared: sharedG,
        missingHeight: missingG,
        material: materialG,
        util: capacityG ? 100 * materialG / capacityG : 0,
        netWeightKg: netWeightG,
        grossWeightKg: grossWeightG,
        surfaceAreaM2: surfaceAreaG,
        materialCost: matCostG,
        cutCostTotal: cutCostG,
        totalCost: totalCostG,
        totalCuts: totalCutsG,
        patterns: Array.from(patterns.values()),
        unplaced: Array.from(missing.values()),
        unplacedCount: unplaced.length
      });

      bars += bins.length;
      buyBars += bought.length;
      fromStock += owned.length;
      stockUsedLength += stockLengthG;
      totalBoughtLength += boughtLengthG;
      stockPieces += stockPiecesG;
      totalCapacity += capacityG;
      unplacedCount += unplaced.length;
      net += netG;
      loss += lossG;
      waste += wasteG;
      reusableWaste += reusableG;
      scrapWaste += scrapG;
      saved += savedG;
      shared += sharedG;
      missingHeight += missingG;
      material += materialG;
      netWeightKg += netWeightG;
      grossWeightKg += grossWeightG;
      surfaceAreaM2 += surfaceAreaG;
      materialCost += matCostG;
      cutCostTotal += cutCostG;
      totalCuts += totalCutsG;
    }

    const inventorySummary = stockEntries.map(({ profile, length, available, used }) => ({
      profile,
      length,
      available,
      used,
      unused: available - used
    }));

    return {
      profiles,
      bars,
      buyBars,
      fromStock,
      stockPieces,
      stockUsedLength,
      totalBoughtLength,
      totalCapacity,
      inventory: inventorySummary,
      totalInventory,
      unusedInventory: totalInventory - fromStock,
      unplacedCount,
      pieces: totalPieces,
      planned: totalPieces - unplacedCount,
      net,
      loss,
      waste,
      reusableWaste,
      scrapWaste,
      reusableOffcuts: Array.from(reusableOffcutsMap.values()).sort((a, b) => a.profile.localeCompare(b.profile) || b.length - a.length),
      saved,
      shared,
      missingHeight,
      material,
      util: totalCapacity ? (material / totalCapacity) * 100 : 0,
      netWeightKg,
      grossWeightKg,
      surfaceAreaM2,
      materialCost,
      cutCostTotal,
      totalCost: materialCost + cutCostTotal,
      totalCuts,
      stock,
      stockLengths: globalStockLengths,
      kerf,
      trimStart,
      trimEnd,
      minReusableOffcut,
      optimizeNesting,
      allowFlip: optimizeNesting && allowFlip,
      allowEndFlip: optimizeNesting && allowEndFlip,
      materialType: defaultMaterial,
      densityKgDm3: defaultDensity,
      pricePerMeter: defaultPricePerMeter,
      cutCost,
      solverInfo: { exactProfiles, optimizedMoves }
    };
  }

  if (typeof module !== 'undefined') {
    module.exports = calculate;
    module.exports.profileHeight = profileHeight;
    module.exports.parseProfileSpec = parseProfileSpec;
    module.exports.MATERIALS = MATERIALS;
  } else {
    root.calculateCuts = calculate;
    root.zaagProfileHeight = profileHeight;
    root.zaagParseProfileSpec = parseProfileSpec;
    root.ZAAG_MATERIALS = MATERIALS;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
