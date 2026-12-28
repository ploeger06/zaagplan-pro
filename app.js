const $ = id => document.getElementById(id);
const STORAGE_KEY = 'zaagplan-pro-v1';
const PROJECTS_KEY = 'zaagplan-pro-projects-v1';
const THEME_KEY = 'zaagplan-pro-theme-v1';

const defaultState = () => ({
  material: 'steel',
  stock: 6000,
  extraStocks: '',
  kerf: 2,
  trimStart: 0,
  trimEnd: 0,
  minReusableOffcut: 400,
  densityKgDm3: 7.85,
  pricePerMeter: 0,
  cutCost: 0,
  optimizeNesting: true,
  allowFlip: true,
  allowEndFlip: true,
  useInventory: true,
  showDiagrams: true,
  planView: 'visual',
  sideTab: 'cuts',
  profileSettings: {},
  checkedCuts: {},
  inventory: [],
  project: '',
  rows: [{ profile: '40x40x3', length: 1250, qty: 4, left: 45, right: 45, linked: true, label: 'Ligger' }]
});

function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw };
  if (!Array.isArray(s.rows) || !s.rows.every(r => r && typeof r === 'object')) s.rows = base.rows;
  if (!Array.isArray(s.inventory) || !s.inventory.every(r => r && typeof r === 'object')) s.inventory = [];
  if (!s.profileSettings || typeof s.profileSettings !== 'object') s.profileSettings = {};
  if (!s.checkedCuts || typeof s.checkedCuts !== 'object') s.checkedCuts = {};
  if (s.material === 'stainless') s.material = 'stainless304';
  if (!['steel', 'stainless304', 'stainless316', 'aluminum', 'custom'].includes(s.material)) {
    s.material = 'steel';
  }
  return s;
}

let store = { activeId: 'default', projects: [] };
let state = defaultState();
let result = null;
let toastTimer = null;
let activeProfileEditKey = null;
let exportUrl = null;
let pdfUrl = null;

function initProjects() {
  try {
    const rawProjects = JSON.parse(localStorage.getItem(PROJECTS_KEY));
    if (rawProjects && Array.isArray(rawProjects.projects) && rawProjects.projects.length) {
      store = {
        activeId: rawProjects.activeId || rawProjects.projects[0].id,
        projects: rawProjects.projects.map(p => ({
          id: String(p.id || Date.now()),
          name: String(p.name || 'Project'),
          state: normalizeState(p.state)
        }))
      };
      const found = store.projects.find(p => p.id === store.activeId) || store.projects[0];
      store.activeId = found.id;
      state = normalizeState(found.state);
      return;
    }
  } catch {}

  let initial = defaultState();
  try {
    const legacy = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (legacy && Array.isArray(legacy.rows)) initial = normalizeState(legacy);
  } catch {}
  store = {
    activeId: 'p1',
    projects: [{ id: 'p1', name: initial.project || 'Standaardproject', state: initial }]
  };
  state = normalizeState(initial);
}

const number = n => new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(n);
const pct = n => new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n) + '%';
const euro = n => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(n);
const mm = n => number(n) + ' mm';
const angle = n => number(n) + '°';

const cutAngles = c => {
  const placed = zaagGeometry.placedAngles(c);
  return 'L ' + angle(placed.left) + ' / R ' + angle(placed.right);
};

const cutText = c =>
  (c.label ? c.label + ' · ' : '') +
  mm(c.length) +
  ' (' + cutAngles(c) + ')';

const el = (tag, cls, text) => {
  const a = document.createElement(tag);
  if (cls) a.className = cls;
  if (text !== undefined) a.textContent = text;
  return a;
};

function notify(message) {
  $('toast').hidden = false;
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2600);
}

function renderProjectSelect() {
  const sel = $('project-select');
  sel.replaceChildren();
  for (const p of store.projects) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name || 'Naamloos project';
    opt.selected = p.id === store.activeId;
    sel.append(opt);
  }
}

function save() {
  const active = store.projects.find(p => p.id === store.activeId);
  if (active) {
    active.state = state;
    if (state.project && state.project.trim()) active.name = state.project.trim();
  }
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(store));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    $('save-status').textContent = 'Lokaal opgeslagen';
  } catch {
    $('save-status').textContent = 'Opslaan niet beschikbaar';
  }
  renderProjectSelect();
}

function profileDimensions(row) {
  const raw = String(row.profile || '').replace(/,/g, '.');
  const spec = zaagParseProfileSpec(raw);
  let w = spec.w;
  let h = spec.h;
  const override = row.height !== '' && row.height != null ? Number(row.height) : null;
  if (w && h && !spec.round && override === w && w !== h) [w, h] = [h, w];
  return { w, h, t: spec.t, round: spec.round, cutHeight: override ?? h };
}

function drawingFor(row) {
  const d = profileDimensions(row);
  const left = Number(row.left ?? 90);
  const right = Number(row.linked ? (row.left ?? 90) : (row.right ?? 90));
  const length = Number(row.length);
  const valid = length > 0 && left > 0 && left < 180 && right > 0 && right < 180;
  if (!valid) return { svg: '<div class="front-unknown">Vul een geldige lengte en hoeken in</div>', note: '' };

  const hasProfile = d.w > 0 && d.h > 0;
  const known = d.cutHeight > 0;
  const h = known ? d.cutHeight : 40;
  const w = hasProfile ? d.w : h;
  const cot = a => (Math.abs(a - 90) < 1e-8 ? 0 : 1 / Math.tan(a * Math.PI / 180));
  const lo = h * cot(left);
  const ro = h * cot(right);
  const lt = Math.max(0, lo);
  const lb = Math.max(0, -lo);
  const rt = Math.max(0, ro);
  const rb = Math.max(0, -ro);

  if (known && Math.max(lt + rt, lb + rb) > length + 1e-7) {
    return { svg: '<div class="front-unknown">De verstekken kruisen elkaar</div>', note: 'Controleer lengte en zaaghoogte.' };
  }

  const natural = Math.min(64 / Math.max(h, d.h || h, w), 178 / Math.max(Math.abs(lo) + Math.abs(ro), 1));
  const scale = Math.min(natural, 196 / Math.min(length, Math.max(h * 5, Math.abs(lo) + Math.abs(ro) + h * 2)));
  const sw = Math.min(202, length * scale);
  const sh = h * scale;
  const fh = hasProfile ? d.h * scale : 0;
  const fw = hasProfile ? d.w * scale : 0;
  const sy = 62 - sh / 2;
  const sx = 10 + (202 - sw) / 2;
  const fy = 62 - fh / 2;
  const fx = 282 - fw / 2;
  const shortened = length * scale > 202.001;

  const L = known ? lt * scale : Math.min(lt * scale, sw * 0.35);
  const B = known ? lb * scale : Math.min(lb * scale, sw * 0.35);
  const R = known ? rt * scale : Math.min(rt * scale, sw * 0.35);
  const Q = known ? rb * scale : Math.min(rb * scale, sw * 0.35);

  const path = 'M' + (sx + L) + ' ' + sy + ' L' + (sx + sw - R) + ' ' + sy + ' L' + (sx + sw - Q) + ' ' + (sy + sh) + ' L' + (sx + B) + ' ' + (sy + sh) + ' Z';
  const c = sx + (Math.max(L, B) + sw - Math.max(R, Q)) / 2;
  const br = shortened
    ? '<path d="M' + (c - 4) + ' ' + (sy - 2) + ' l6 ' + (sh * 0.30) + ' l-8 ' + (sh * 0.40) + ' l6 ' + (sh * 0.30 + 4) + '" fill="none" stroke="#f3f7f6" stroke-width="4"/><path d="M' + (c - 4) + ' ' + (sy - 2) + ' l6 ' + (sh * 0.30) + ' l-8 ' + (sh * 0.40) + ' l6 ' + (sh * 0.30 + 4) + '" fill="none" stroke="#41645f" stroke-width=".7"/>'
    : '';
  const th = d.t > 0 && d.t * 2 < Math.min(d.w, d.h) ? d.t * scale : 0;
  const front = hasProfile
    ? (d.round
        ? '<circle cx="282" cy="62" r="' + fw / 2 + '" fill="#648d8b" stroke="#264e52"/>' + (th ? '<circle cx="282" cy="62" r="' + (fw / 2 - th) + '" fill="#f3f7f6" stroke="#264e52" stroke-width=".7"/>' : '')
        : '<rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="' + fh + '" fill="#648d8b" stroke="#264e52"/>' + (th ? '<rect x="' + (fx + th) + '" y="' + (fy + th) + '" width="' + (fw - 2 * th) + '" height="' + (fh - 2 * th) + '" fill="#f3f7f6" stroke="#264e52" stroke-width=".7"/>' : ''))
    : '';
  const dims = hasProfile
    ? '<g stroke="#526f70" fill="none" stroke-width=".7"><path d="M' + fx + ' ' + (fy + fh + 5) + ' v6 M' + (fx + fw) + ' ' + (fy + fh + 5) + ' v6 M' + fx + ' ' + (fy + fh + 8) + ' H' + (fx + fw) + '"/><path stroke="#007d6c" d="M' + (fx + fw + 4) + ' ' + fy + ' h7 M' + (fx + fw + 4) + ' ' + (fy + fh) + ' h7 M' + (fx + fw + 8) + ' ' + fy + ' V' + (fy + fh) + '"/></g><text x="282" y="115">' + number(d.w) + ' mm</text><text x="' + (fx + fw + 16) + '" y="62" transform="rotate(-90 ' + (fx + fw + 16) + ' 62)" fill="#007d6c">' + number(d.h) + ' mm</text>' + (th ? '<text x="282" y="128">wand ' + number(d.t) + ' mm</text>' : '')
    : '<text x="282" y="61">Profielmaat</text><text x="282" y="74">onbekend</text>';
  const headings = '<text x="10" y="12" text-anchor="start" font-weight="700">Zijaanzicht</text><text x="282" y="12" font-weight="700">Vooraanzicht</text><text x="10" y="24" text-anchor="start">L ' + angle(left) + '</text><text x="212" y="24" text-anchor="end">R ' + angle(right) + '</text>';
  const svg = '<svg viewBox="0 0 338 134" xmlns="http://www.w3.org/2000/svg" aria-label="Zij- en vooraanzicht op dezelfde schaal"><g font-family="system-ui,sans-serif" font-size="10" fill="#49666b" text-anchor="middle">' + headings + '<path d="M229 17 V128" stroke="#dce5e7"/><path d="' + path + '" fill="#148b77" stroke="#126b60" stroke-width=".7"/>' + br + '<path d="M' + sx + ' ' + (sy + sh + 5) + ' v6 M' + (sx + sw) + ' ' + (sy + sh + 5) + ' v6 M' + sx + ' ' + (sy + sh + 8) + ' H' + (sx + sw) + '" fill="none" stroke="#526f70" stroke-width=".7"/><text x="111" y="115">' + mm(length) + '</text><text x="111" y="128">Zaaghoogte ' + (known ? mm(h) : 'onbekend') + '</text>' + front + dims + '</g></svg>';
  const note = !known
    ? 'Schematisch: vul de zaaghoogte in voor een tekening op schaal.'
    : !hasProfile
      ? 'Zaaghoogte op schaal, vooraanzicht onbekend.'
      : Math.abs(h - d.h) > 1e-7
        ? 'Afwijkende zaaghoogte; controleer het zaagvlak.'
        : shortened
          ? 'Zelfde schaal; middenstuk is ingekort weergegeven.'
          : 'Beide aanzichten op dezelfde schaal.';
  return { svg, note };
}

function updateDiagrams() {
  document.querySelectorAll('.row-diagram').forEach((preview, i) => {
    const row = state.rows[i];
    if (!row) return;
    preview.hidden = state.showDiagrams === false;
    if (!preview.hidden) {
      const { svg, note } = drawingFor(row);
      preview.querySelector('.scaled-drawing').innerHTML = svg;
      preview.querySelector('.drawing-caption').textContent = note;
    }
    const h = zaagProfileHeight(row.profile);
    const hInput = preview.parentElement.querySelector('.height-field input');
    hInput.placeholder = h ? number(h) + ' (auto)' : 'Bijv. 40';
  });
}

function makeInput(value, placeholder, type, label, onInput, datalistId) {
  const input = el('input');
  input.type = type;
  input.value = value;
  input.placeholder = placeholder;
  input.setAttribute('aria-label', label);
  if (datalistId) input.setAttribute('list', datalistId);
  if (type === 'number') {
    input.min = '1';
    input.step = label.startsWith('Aantal') ? '1' : 'any';
  } else {
    input.maxLength = 80;
  }
  input.addEventListener('input', () => {
    onInput(input.value);
    update();
  });
  return input;
}

function renderRows() {
  const wrap = $('rows');
  wrap.replaceChildren();
  state.rows.forEach((row, i) => {
    const card = el('div', 'cut-card');
    const div = el('div', 'cut-row');
    row.left = row.left ?? 90;
    row.right = row.right ?? 90;
    row.linked = !!row.linked;

    const pInput = makeInput(row.profile || '', 'Bijv. 40x40x3', 'text', 'Profiel regel ' + (i + 1), v => { row.profile = v; }, 'profile-presets');
    const lInput = makeInput(row.length ?? '', '1250', 'number', 'Lengte regel ' + (i + 1), v => { row.length = v; });
    const qInput = makeInput(row.qty ?? '', '1', 'number', 'Aantal regel ' + (i + 1), v => { row.qty = v; });

    const actions = el('div', 'row-actions');
    const dup = el('button', 'icon-btn', '⧉');
    dup.type = 'button';
    dup.title = 'Dupliceer regel ' + (i + 1);
    dup.setAttribute('aria-label', dup.title);
    dup.onclick = () => {
      state.rows.splice(i + 1, 0, { ...row });
      renderRows();
      update();
    };
    const remove = el('button', 'remove', '×');
    remove.type = 'button';
    remove.title = 'Verwijder regel ' + (i + 1);
    remove.setAttribute('aria-label', remove.title);
    remove.onclick = () => {
      state.rows.splice(i, 1);
      renderRows();
      update();
    };
    actions.append(dup, remove);
    div.append(pInput, lInput, qInput, actions);
    card.append(div);

    const metaRow = el('div', 'cut-meta-row');
    const labelInput = makeInput(row.label || '', 'Onderdeelnaam (optioneel, bijv. Staander)', 'text', 'Onderdeelnaam regel ' + (i + 1), v => { row.label = v; });
    labelInput.className = 'label-input';
    const chips = el('div', 'angle-presets');
    [
      { label: '90°/90°', l: 90, r: 90, linked: true },
      { label: '45°/45°', l: 45, r: 45, linked: true },
      { label: '45°/135°', l: 45, r: 135, linked: false },
      { label: '45°/90°', l: 45, r: 90, linked: false }
    ].forEach(preset => {
      const chip = el('button', 'angle-chip', preset.label);
      chip.type = 'button';
      chip.onclick = () => {
        row.left = preset.l;
        row.right = preset.r;
        row.linked = preset.linked;
        renderRows();
        update();
      };
      chips.append(chip);
    });
    metaRow.append(labelInput, chips);
    card.append(metaRow);

    const angles = el('div', 'angle-row');
    const leftLabel = el('label', 'angle-field', 'Links (°)');
    const rightLabel = el('label', 'angle-field', 'Rechts (°)');
    const button = el('button', 'link-angles', row.linked ? 'Gelijk ✓' : 'Gelijk');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(row.linked));
    button.title = 'Koppel linker- en rechterhoek';

    const left = makeInput(row.left, '90', 'number', 'Linkerhoek regel ' + (i + 1), v => {
      row.left = v;
      if (row.linked) {
        row.right = v;
        right.value = v;
      }
    });
    const right = makeInput(row.right, '90', 'number', 'Rechterhoek regel ' + (i + 1), v => { row.right = v; });
    [left, right].forEach(input => {
      input.min = '0.1';
      input.max = '179.9';
      input.step = 'any';
    });
    right.disabled = row.linked;
    button.onclick = () => {
      row.linked = !row.linked;
      if (row.linked) {
        row.right = row.left;
        right.value = row.left;
      }
      right.disabled = row.linked;
      button.textContent = row.linked ? 'Gelijk ✓' : 'Gelijk';
      button.setAttribute('aria-pressed', String(row.linked));
      update();
    };
    leftLabel.append(left);
    rightLabel.append(right);
    angles.append(leftLabel, rightLabel, button);

    const heightLabel = el('label', 'height-field', 'Zaaghoogte (mm)');
    heightLabel.append(makeInput(row.height ?? '', '', 'number', 'Zaaghoogte regel ' + (i + 1), v => { row.height = v; }));

    const diag = el('div', 'row-diagram');
    diag.append(el('div', 'scaled-drawing'), el('div', 'drawing-caption'));
    card.append(angles, heightLabel, diag);
    wrap.append(card);
  });
  $('row-count').textContent = state.rows.length + ' ' + (state.rows.length === 1 ? 'regel' : 'regels');
}

function renderInventory() {
  const wrap = $('inventory-rows');
  wrap.replaceChildren();
  state.inventory.forEach((row, i) => {
    const div = el('div', 'cut-row inventory-row');
    div.append(
      makeInput(row.profile || '', 'Bijv. 40x40x3', 'text', 'Voorraad profiel regel ' + (i + 1), v => { row.profile = v; }, 'profile-presets'),
      makeInput(row.length ?? '', '2500', 'number', 'Voorraad lengte regel ' + (i + 1), v => { row.length = v; }),
      makeInput(row.qty ?? 1, '1', 'number', 'Aantal voorraad regel ' + (i + 1), v => { row.qty = v; })
    );
    const remove = el('button', 'remove', '×');
    remove.type = 'button';
    remove.title = 'Verwijder voorraadregel ' + (i + 1);
    remove.setAttribute('aria-label', remove.title);
    remove.onclick = () => {
      state.inventory.splice(i, 1);
      renderInventory();
      update();
    };
    div.append(remove);
    wrap.append(div);
  });
  if (!state.inventory.length) wrap.append(el('div', 'inventory-empty', 'Nog geen voorraad toegevoegd.'));
  $('inventory-fields').classList.toggle('inventory-disabled', state.useInventory === false);
}

function applyState() {
  $('material-type').value = ZAAG_MATERIALS[state.material] ? state.material : 'steel';
  $('stock').value = state.stock;
  $('extra-stocks').value = state.extraStocks || '';
  $('kerf').value = state.kerf;
  $('trim-start').value = state.trimStart ?? 0;
  $('trim-end').value = state.trimEnd ?? 0;
  $('min-reusable').value = state.minReusableOffcut ?? 400;
  $('density').value = state.densityKgDm3 ?? 7.85;
  $('price-meter').value = state.pricePerMeter ?? 0;
  $('cut-cost').value = state.cutCost ?? 0;
  $('project').value = state.project || '';
  $('optimize-nesting').checked = state.optimizeNesting !== false;
  $('allow-flip').checked = state.allowFlip !== false;
  $('allow-end-flip').checked = state.allowEndFlip !== false;
  $('use-inventory').checked = state.useInventory !== false;
  $('toggle-diagrams').classList.toggle('active', state.showDiagrams !== false);
  updateSideTabs();
  updateViewTabs();
  renderProjectSelect();
  renderInventory();
  renderRows();
  update();
}

function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('theme-toggle').textContent = dark ? '☀ Licht' : '☾ Donker';
  try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch {}
}

function updateSideTabs() {
  const tab = ['cuts', 'setup', 'inventory', 'all'].includes(state.sideTab) ? state.sideTab : 'cuts';
  $('side-tab-cuts').classList.toggle('active', tab === 'cuts');
  $('side-tab-setup').classList.toggle('active', tab === 'setup');
  $('side-tab-inventory').classList.toggle('active', tab === 'inventory');
  $('side-tab-all').classList.toggle('active', tab === 'all');
  $('side-tab-cuts').setAttribute('aria-selected', String(tab === 'cuts'));
  $('side-tab-setup').setAttribute('aria-selected', String(tab === 'setup'));
  $('side-tab-inventory').setAttribute('aria-selected', String(tab === 'inventory'));
  $('side-tab-all').setAttribute('aria-selected', String(tab === 'all'));

  $('panel-cuts').hidden = !(tab === 'cuts' || tab === 'all');
  $('panel-setup').hidden = !(tab === 'setup' || tab === 'all');
  $('panel-inventory').hidden = !(tab === 'inventory' || tab === 'all');
}

function updateViewTabs() {
  const isShop = state.planView === 'shopfloor';
  $('tab-visual').classList.toggle('active', !isShop);
  $('tab-visual').setAttribute('aria-selected', String(!isShop));
  $('tab-shopfloor').classList.toggle('active', isShop);
  $('tab-shopfloor').setAttribute('aria-selected', String(isShop));
  $('plan-legend').hidden = isShop;
}

function openProfileSettings(profileNameStr) {
  const key = profileNameStr.toLowerCase();
  activeProfileEditKey = key;
  const cfg = state.profileSettings[key] || {};
  $('profile-dialog-name').textContent = profileNameStr;
  $('prof-material').value = cfg.material === 'stainless' ? 'stainless304' : (['steel', 'stainless304', 'stainless316', 'aluminum'].includes(cfg.material) ? cfg.material : '');
  $('prof-stocks').value = Array.isArray(cfg.stockLengths) ? cfg.stockLengths.join(', ') : (cfg.stockLengths || '');
  $('prof-price').value = cfg.pricePerMeter ?? '';
  $('prof-kgm').value = cfg.kgPerMeter ?? '';
  $('profile-dialog').showModal();
}

function renderPlan(r) {
  const plans = $('plans');
  plans.replaceChildren();
  if (!r.profiles.length) {
    plans.append(el('div', 'empty', 'Voeg een zaagstuk toe om het zaagplan te bekijken.'));
    return;
  }

  const isShop = state.planView === 'shopfloor';

  for (const g of r.profiles) {
    const block = el('div', 'profile-block');
    const title = el('div', 'profile-title');
    title.append(
      el('strong', '', g.profile),
      el('span', '', g.fromStock + ' voorraad · ' + g.buyBars + ' nieuw · Rest ' + mm(g.waste) + (g.netWeightKg ? ' · ' + number(g.netWeightKg) + ' kg netto' : ''))
    );
    block.append(title);

    for (const [pIdx, p] of g.patterns.entries()) {
      const capacity = p.capacity;
      const source = p.source === 'inventory' ? 'Voorraad' : 'Nieuw';
      const pattern = el('div', 'pattern');
      const head = el('div', 'pattern-header');
      head.append(
        el('b', '', (p.count === 1 ? source + ' ' + p.numbers[0] : p.count + '× ' + source.toLowerCase() + ' (' + p.numbers.join(', ') + ')') + ' · ' + mm(capacity)),
        el('span', '', (p.reusable && p.remaining > 0 ? 'Herbruikbaar rest: ' : 'Rest: ') + mm(p.remaining) + ' · ' + p.cutCount + ' zaagsneden')
      );
      pattern.append(head);

      const bar = el('div', 'bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', p.cuts.map(c => cutText(c)).join(', ') + '; rest ' + mm(p.remaining));
      const geom = zaagGeometry.stockShapes(p, capacity, 1000, 100);
      const poly = (points, cls) => {
        const node = el('span', cls);
        node.style.clipPath = 'polygon(' + points.map(([x, y]) => x / 10 + '% ' + y + '%').join(',') + ')';
        bar.append(node);
        return node;
      };

      if (p.trimStart > 0) {
        poly([[0, 0], [geom.trimStartEnd, 0], [geom.trimStartEnd, 100], [0, 100]], 'stock-trim').title = 'Kop-trimtoeslag ' + mm(p.trimStart);
      }

      if (p.remaining > 0) {
        const rest = el('span', 'stock-rest' + (p.reusable ? ' reusable' : ''), p.remaining / capacity > 0.11 ? (p.reusable ? 'Herbruik ' : 'Rest ') + number(p.remaining) : '');
        rest.style.left = geom.restStart / 10 + '%';
        bar.append(rest);
      }

      geom.shapes.forEach(s => {
        const c = s.cut;
        const node = poly(s.points, 'stock-shape' + (s.index % 2 ? ' alt' : ''));
        const marks = (c.flipped ? '↻' : '') + (c.endFlipped ? '⇄' : '');
        node.title = cutText(c) + ' · Aanslag: ' + mm(c.start) + ' → ' + mm(c.end) + (marks ? ' (' + marks + ')' : '');
        if (c.length / capacity > 0.06) {
          const text = (c.label ? c.label + ' ' : '') + number(c.length) + (marks ? ' ' + marks : '');
          const label = el('span', 'stock-label', text);
          label.style.left = s.center / 10 + '%';
          bar.append(label);
        }
      });

      geom.seams.forEach(s => {
        if (s.width > 1e-8) poly(s.points, 'stock-seam');
      });

      geom.shapes.forEach(s => {
        const c = s.cut;
        if (c.kRight > 0 && !p.cuts[s.index + 1]?.sharedBefore) {
          const x = (c.start + c.length) / capacity * 1000;
          const k = c.kRight / capacity * 1000;
          poly([[x, 0], [x + k, 0], [x + k, 100], [x, 100]], 'stock-seam');
        }
      });

      pattern.append(bar);

      if (isShop) {
        const wrap = el('div', 'table-wrap');
        const tbl = el('table', 'shop-table');
        tbl.innerHTML = '<thead><tr><th>#</th><th>Onderdeel</th><th>Lengte</th><th>Start → Eind (mm)</th><th>Hoek op zaag</th><th>Oriëntatie</th><th class="no-print">Klaar</th></tr></thead>';
        const tbody = el('tbody');
        if (p.trimStart > 0) {
          const trTrim = el('tr');
          ['0', 'Kopse trimsnede', mm(p.trimStart), '0 → ' + number(p.trimStart), '90°', '—', ''].forEach(t => trTrim.append(el('td', '', t)));
          tbody.append(trTrim);
        }
        p.cuts.forEach((c, cIdx) => {
          const checkKey = (state.optimizeNesting === false ? 'invoer|' : '') + g.profile + '|' + pIdx + '|' + cIdx;
          const tr = el('tr');
          if (state.checkedCuts[checkKey]) tr.classList.add('done-cut');
          const orient = [c.flipped ? '↻ lengte-as' : '', c.endFlipped ? '⇄ kop-staart' : ''].filter(Boolean).join(' ') || 'Standaard';
          const cells = [
            String(cIdx + 1),
            c.label || 'Zaagstuk',
            mm(c.length),
            number(Math.round(c.start * 10) / 10) + ' → ' + number(Math.round(c.end * 10) / 10),
            cutAngles(c) + (c.sharedBefore ? ' (gedeeld)' : ''),
            orient
          ];
          cells.forEach(t => tr.append(el('td', '', t)));
          const tdCheck = el('td', 'no-print');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'shop-check';
          cb.checked = !!state.checkedCuts[checkKey];
          cb.setAttribute('aria-label', 'Zaagstuk ' + (cIdx + 1) + ' afvinken');
          cb.onchange = () => {
            state.checkedCuts[checkKey] = cb.checked;
            tr.classList.toggle('done-cut', cb.checked);
            save();
          };
          tdCheck.append(cb);
          tr.append(tdCheck);
          tbody.append(tr);
        });
        tbl.append(tbody);
        wrap.append(tbl);
        pattern.append(wrap);
      } else {
        const counts = new Map();
        p.cuts.forEach(c => {
          const marks = (c.flipped ? ' ↻' : '') + (c.endFlipped ? ' ⇄' : '');
          const key = cutText(c) + marks;
          counts.set(key, (counts.get(key) || 0) + 1);
        });
        const words = Array.from(counts, ([label, n]) => n + ' × ' + label).join('  ·  ');
        pattern.append(el(
          'div',
          'pattern-text',
          words +
            '  |  Benut ' + mm(p.used) +
            (p.loss ? '  |  Zaagverlies ' + mm(p.loss) : '') +
            (p.saved > 0 ? '  |  Bespaard ' + mm(p.saved) : '')
        ));
      }
      block.append(pattern);
    }
    plans.append(block);
  }
}

function renderResult(r) {
  $('error').hidden = true;
  $('bars').textContent = number(r.buyBars);
  $('util').textContent = pct(r.util);
  $('waste').textContent = number(r.waste);

  const stockInfo = r.stockLengths.length > 1
    ? r.stockLengths.map(l => number(l)).join(' / ') + ' mm'
    : 'à ' + mm(r.stock);
  $('stock-summary').textContent = (r.fromStock ? number(r.fromStock) + ' voorraad · ' : '') + number(r.totalBoughtLength / 1000) + ' m nieuw (' + stockInfo + ')';
  $('used-summary').textContent = mm(r.material) + ' materiaalequivalent';
  $('waste-summary').textContent = 'Herbruikbaar ' + mm(r.reusableWaste) + ' · Schroot ' + mm(r.scrapWaste);
  $('util-meter').style.width = Math.min(100, r.util) + '%';

  if (r.totalCost > 0) {
    $('cost-weight-label').textContent = 'Kosten & Gewicht';
    $('weight-total').textContent = euro(r.totalCost);
    $('weight-unit').textContent = '';
    $('cost-summary').textContent = (r.grossWeightKg > 0 ? number(r.netWeightKg) + ' kg netto / ' + number(r.grossWeightKg) + ' kg bruto' : 'Incl. ' + number(r.totalCuts) + ' zaagsneden');
  } else {
    $('cost-weight-label').textContent = 'Gewicht (netto / bruto)';
    $('weight-total').textContent = r.netWeightKg > 0 ? number(r.netWeightKg) : '–';
    $('weight-unit').textContent = r.netWeightKg > 0 ? 'kg' : '';
    $('cost-summary').textContent = r.grossWeightKg > 0 ? 'Bruto bestelgewicht: ' + number(r.grossWeightKg) + ' kg' : 'Gebruik profielmaat (bijv. 40x40x3) voor gewicht';
  }

  $('net').textContent = mm(r.net);
  $('loss').textContent = mm(r.loss);
  $('cuts-total').textContent = number(r.totalCuts) + ' sneden';
  $('surface-area').textContent = r.surfaceAreaM2 > 0 ? number(r.surfaceAreaM2) + ' m²' : '–';
  $('order-sub').textContent = r.profiles.length + ' ' + (r.profiles.length === 1 ? 'profiel' : 'profielen') + ' · Gepland ' + number(r.planned) + '/' + number(r.pieces) + ' stuks';
  $('plan-sub').textContent = state.planView === 'shopfloor' ? 'Stap-voor-stap aanslagmaten voor de zaagmachine' : (r.optimizeNesting ? 'Zaagverdeling per beschikbare lengte' : 'Zaagverdeling in invoervolgorde per profiel');

  const table = $('order');
  table.replaceChildren();
  if (!r.profiles.length) {
    const tr = el('tr');
    const td = el('td', 'empty', 'Nog geen zaagstukken');
    td.colSpan = 8;
    tr.append(td);
    table.append(tr);
  }
  r.profiles.forEach(g => {
    const tr = el('tr');
    const cells = [
      g.profile,
      number(g.pieces),
      number(g.fromStock),
      number(g.buyBars),
      pct(g.util),
      g.netWeightKg > 0 ? number(g.netWeightKg) + ' kg' : '–',
      g.totalCost > 0 ? euro(g.totalCost) : '–'
    ];
    cells.forEach(t => tr.append(el('td', '', t)));
    const tdOpt = el('td', 'no-print');
    const btn = el('button', 'profile-opt-btn', '⚙');
    btn.type = 'button';
    btn.title = 'Instellingen voor ' + g.profile;
    btn.setAttribute('aria-label', btn.title);
    btn.onclick = () => openProfileSettings(g.profile);
    tdOpt.append(btn);
    tr.append(tdOpt);
    table.append(tr);
  });

  renderPlan(r);

  const status = $('inventory-status');
  status.hidden = !r.totalInventory || !r.pieces;
  status.className = 'inventory-status ' + (r.buyBars || r.unplacedCount ? 'short' : 'enough');
  if (!status.hidden) {
    status.replaceChildren(
      el('strong', '', r.unplacedCount ? 'Nog niet alle stukken passen' : r.buyBars ? 'Voorraad dekt een deel van het plan' : 'Je eigen voorraad is voldoende voor dit zaagplan'),
      el('p', '', number(r.stockPieces) + ' van ' + number(r.pieces) + ' zaagstukken uit eigen voorraad · ' + number(r.buyBars) + (r.buyBars === 1 ? ' nieuwe lengte nodig' : ' nieuwe lengtes nodig'))
    );
  }

  const missing = $('unplaced');
  missing.hidden = !r.unplacedCount;
  missing.textContent = r.unplacedCount
    ? 'Niet ingepland: ' + r.profiles.flatMap(g => g.unplaced.map(c => g.profile + ' ' + c.qty + '× ' + cutText(c))).join(' · ') + '. Voeg langere voorraad of grotere handelslengte toe.'
    : '';

  $('inventory-result').hidden = !r.totalInventory;
  const inv = $('inventory-table');
  inv.replaceChildren();
  $('inventory-sub').textContent = number(r.fromStock) + ' gebruikt · ' + number(r.unusedInventory) + ' volledige lengtes over';
  for (const item of r.inventory) {
    const tr = el('tr');
    [item.profile, mm(item.length), item.available, item.used, item.unused].forEach(t => tr.append(el('td', '', String(t))));
    inv.append(tr);
  }

  const nest = $('nest-info');
  nest.hidden = !r.saved && !r.missingHeight;
  nest.textContent =
    (r.saved > 0 ? 'Verstekbesparing: ' + mm(r.saved) + ' · ' + r.shared + ' gedeelde schuine sneden. ' : '') +
    (r.missingHeight ? 'Voor ' + r.missingHeight + ' stukken is de zaaghoogte onbekend; vul deze in voor exacte verstekbesparing.' : '');

  const insight = $('single-insight');
  const same = state.rows.length > 0 && r.profiles.length === 1 && r.profiles[0].patterns.length > 0 && state.rows.every(row => Number(row.length) === Number(state.rows[0].length));
  insight.hidden = !same;
  if (same) {
    const p = r.profiles[0].patterns.reduce((best, cur) => (cur.cuts.length > best.cuts.length ? cur : best));
    insight.textContent = 'Meeste stuks per lengte in dit plan: ' + p.cuts.length + ' × ' + mm(Number(state.rows[0].length)) + ' · Rest ' + mm(p.remaining);
  }

  const reuseBox = $('reusable-box');
  reuseBox.hidden = !r.reusableOffcuts.length;
  if (!reuseBox.hidden) {
    $('reusable-text').textContent = r.reusableOffcuts.map(o => o.count + '× ' + o.profile + ' à ' + mm(o.length)).join(' · ');
  }
}

function update() {
  updateDiagrams();
  const optimize = state.optimizeNesting !== false;
  $('optimize-nesting').checked = optimize;
  $('allow-flip').disabled = $('allow-end-flip').disabled = !optimize;
  $('nest-mode').textContent = optimize ? 'Geoptimaliseerd' : 'Invoervolgorde';
  save();
  const invCount = state.inventory.reduce((sum, row) => sum + (Number.isFinite(Number(row.qty)) && Number(row.qty) > 0 ? Number(row.qty) : 0), 0);
  $('inventory-count').textContent = number(invCount) + ' lengtes';
  $('tab-badge-cuts').textContent = String(state.rows.length);
  $('tab-badge-inv').textContent = number(invCount);
  const matLabel = ZAAG_MATERIALS[state.material]?.label.split(' (')[0] || 'Staal';
  $('quick-mat-text').textContent = matLabel + ' · ' + number(Number(state.stock || 0)) + ' mm · Zaagsnede ' + number(Number(state.kerf || 0)) + ' mm';

  document.querySelectorAll('[data-stock]').forEach(b => b.classList.toggle('active', Number(b.dataset.stock) === Number(state.stock)));
  document.querySelectorAll('[data-kerf]').forEach(b => b.classList.toggle('active', state.kerf !== '' && Number(b.dataset.kerf) === Number(state.kerf)));

  try {
    result = calculateCuts(
      state.stock === '' ? NaN : Number(state.stock),
      state.kerf === '' ? NaN : Number(state.kerf),
      state.rows,
      state.allowFlip !== false,
      state.useInventory === false ? [] : state.inventory,
      {
        stockLengths: state.extraStocks,
        trimStart: Number(state.trimStart ?? 0),
        trimEnd: Number(state.trimEnd ?? 0),
        minReusableOffcut: Number(state.minReusableOffcut ?? 400),
        optimizeNesting: optimize,
        allowEndFlip: state.allowEndFlip !== false,
        material: state.material,
        densityKgDm3: Number(state.densityKgDm3 ?? 7.85),
        pricePerMeter: Number(state.pricePerMeter ?? 0),
        cutCost: Number(state.cutCost ?? 0),
        profileSettings: state.profileSettings
      }
    );
    renderResult(result);
  } catch (e) {
    result = null;
    $('single-insight').hidden = true;
    $('nest-info').hidden = true;
    $('inventory-status').hidden = true;
    $('inventory-result').hidden = true;
    $('reusable-box').hidden = true;
    $('unplaced').hidden = true;
    $('error').hidden = false;
    $('error').textContent = e.message;
    ['bars', 'util', 'waste', 'net', 'loss', 'cuts-total', 'surface-area', 'weight-total', 'stock-summary', 'used-summary', 'waste-summary', 'cost-summary'].forEach(id => {
      $(id).textContent = '—';
    });
    $('weight-unit').textContent = '';
    $('util-meter').style.width = '0';
    $('order').replaceChildren();
    $('plans').replaceChildren(el('div', 'empty', 'Corrigeer de invoer om een nieuw zaagplan te berekenen.'));
    $('order-sub').textContent = 'Berekening niet beschikbaar';
    $('plan-sub').textContent = 'Berekening niet beschikbaar';
  }
  $('copy').disabled = $('download').disabled = $('print').disabled = !result || !result.pieces;
}

function updateFramePreview() {
  const bw = Number($('frame-width').value);
  const bh = Number($('frame-height').value);
  const joint = $('frame-joint').value;
  const qty = Math.max(1, parseInt($('frame-qty').value || '1', 10));
  const profile = $('frame-profile').value.trim() || '40x40x3';
  const pwOverride = Number($('frame-profile-w').value);
  const spec = zaagParseProfileSpec(profile);
  const pw = pwOverride > 0 ? pwOverride : (spec.w || 40);

  if (!(bw > 0 && bh > 0)) {
    $('frame-preview').textContent = 'Vul geldige buitenmaten in.';
    return null;
  }
  let items;
  if (joint === 'miter45') {
    items = [
      { profile, length: bw, qty: 2 * qty, left: 45, right: 45, linked: true, label: 'Kader breedte' },
      { profile, length: bh, qty: 2 * qty, left: 45, right: 45, linked: true, label: 'Kader hoogte' }
    ];
  } else if (joint === 'butt_w') {
    const innerH = Math.max(1, bh - 2 * pw);
    items = [
      { profile, length: bw, qty: 2 * qty, left: 90, right: 90, linked: true, label: 'Kader breedte' },
      { profile, length: innerH, qty: 2 * qty, left: 90, right: 90, linked: true, label: 'Kader binnenhoogte' }
    ];
  } else {
    const innerW = Math.max(1, bw - 2 * pw);
    items = [
      { profile, length: innerW, qty: 2 * qty, left: 90, right: 90, linked: true, label: 'Kader binnenbreedte' },
      { profile, length: bh, qty: 2 * qty, left: 90, right: 90, linked: true, label: 'Kader hoogte' }
    ];
  }
  $('frame-preview').textContent = items.map(it => it.qty + '× ' + mm(it.length) + ' (' + it.left + '°/' + it.right + '° · ' + it.label + ')').join('  +  ');
  return items;
}

function parseBulkRows(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) throw Error('Plak eerst minimaal één regel.');
  const parsed = [];
  for (const [idx, line] of lines.entries()) {
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cols = line.split(sep).map(c => c.trim());
    if (cols.length < 2) throw Error('Regel ' + (idx + 1) + ': minimaal profiel en lengte nodig.');
    const num = v => Number(String(v || '').replace(',', '.'));
    const profile = cols[0] || '40x40x3';
    const length = num(cols[1]);
    const qty = cols[2] ? parseInt(cols[2], 10) : 1;
    const left = cols[3] ? num(cols[3]) : 90;
    const right = cols[4] ? num(cols[4]) : left;
    const label = cols[5] || '';
    if (!(length > 0) || !(qty >= 1)) throw Error('Regel ' + (idx + 1) + ': ongeldige lengte of aantal.');
    parsed.push({ profile, length, qty, left, right, linked: Math.abs(left - right) < 1e-6, label });
  }
  return parsed;
}

function report() {
  const r = result;
  let s = 'ZAAGPLAN PRO' + (state.project ? ' — ' + state.project : '') + '\n';
  s += 'Handelslengte nieuw: ' + mm(r.stock) + (r.stockLengths.length > 1 ? ' (opties: ' + r.stockLengths.map(mm).join(', ') + ')' : '') + ' | Zaagsnede: ' + mm(r.kerf);
  if (r.trimStart || r.trimEnd) s += ' | Trim/klem: ' + mm(r.trimStart) + ' / ' + mm(r.trimEnd);
  s += '\nBestellen: ' + r.buyBars + ' lengtes (' + number(r.totalBoughtLength / 1000) + ' m) | Uit voorraad: ' + r.fromStock + ' lengtes | Benutting: ' + pct(r.util) + '\n';
  s += 'Som stuklengtes: ' + mm(r.net) + ' | Zaagverlies: ' + mm(r.loss) + ' | Rest: ' + mm(r.waste) + ' (herbruikbaar: ' + mm(r.reusableWaste) + ')\n';
  if (r.netWeightKg > 0) s += 'Gewicht: ' + number(r.netWeightKg) + ' kg netto / ' + number(r.grossWeightKg) + ' kg bruto | Oppervlak: ' + number(r.surfaceAreaM2) + ' m²\n';
  if (r.totalCost > 0) s += 'Geschatte kosten: ' + euro(r.totalCost) + '\n';
  if (r.unplacedCount) s += 'LET OP: ' + r.unplacedCount + ' stukken niet ingepland.\n';
  if (r.totalInventory) {
    s += '\nVOORRAAD\n';
    for (const v of r.inventory) s += v.profile + ' ' + mm(v.length) + ': ' + v.used + ' gebruikt, ' + v.unused + ' over van ' + v.available + '\n';
  }
  for (const g of r.profiles) {
    s += '\n' + g.profile + ': ' + g.fromStock + ' voorraad, ' + g.buyBars + ' nieuw, ' + g.pieces + ' stuks\n';
    for (const p of g.patterns) {
      s += p.count + '× ' + (p.source === 'inventory' ? 'voorraad' : 'nieuw') + ' ' + mm(p.capacity) + ': ' +
        p.cuts.map(c => cutText(c) + ' [@' + number(Math.round(c.start * 10) / 10) + ']').join(' + ') +
        ' | Rest ' + mm(p.remaining) + ' | Verstekbesparing ' + mm(p.saved) + ' | Zaagverlies ' + mm(p.loss) + '\n';
    }
    for (const c of g.unplaced) s += 'NIET INGEPLAND: ' + c.qty + '× ' + cutText(c) + '\n';
  }
  return s;
}

function fileName(ext) {
  return 'zaagplan' + (state.project ? '-' + state.project.replace(/[^\p{L}\p{N}-]+/gu, '-') : '') + '.' + ext;
}

function downloadFile(url, ext) {
  const a = el('a');
  a.href = url;
  a.download = fileName(ext);
  document.body.append(a);
  a.click();
  a.remove();
}

// Event bindings
$('material-type').onchange = e => {
  state.material = e.target.value;
  const mat = ZAAG_MATERIALS[state.material];
  if (mat) {
    state.densityKgDm3 = mat.densityKgDm3;
    $('density').value = mat.densityKgDm3;
  }
  update();
};

$('apply-material-defaults').onclick = () => {
  const mat = ZAAG_MATERIALS[state.material];
  if (!mat) return;
  state.stock = mat.defaultStock;
  state.kerf = mat.defaultKerf;
  state.densityKgDm3 = mat.densityKgDm3;
  $('stock').value = state.stock;
  $('kerf').value = state.kerf;
  $('density').value = state.densityKgDm3;
  update();
  notify('Standaardwaarden voor ' + mat.label + ' toegepast.');
};

$('stock').oninput = e => { state.stock = e.target.value; update(); };
$('extra-stocks').oninput = e => { state.extraStocks = e.target.value; update(); };
$('kerf').oninput = e => { state.kerf = e.target.value; update(); };
$('trim-start').oninput = e => { state.trimStart = e.target.value; update(); };
$('trim-end').oninput = e => { state.trimEnd = e.target.value; update(); };
$('min-reusable').oninput = e => { state.minReusableOffcut = e.target.value; update(); };
$('density').oninput = e => { state.densityKgDm3 = e.target.value; update(); };
$('price-meter').oninput = e => { state.pricePerMeter = e.target.value; update(); };
$('cut-cost').oninput = e => { state.cutCost = e.target.value; update(); };
$('project').oninput = e => { state.project = e.target.value; save(); };
$('optimize-nesting').onchange = e => { state.optimizeNesting = e.target.checked; update(); };
$('allow-flip').onchange = e => { state.allowFlip = e.target.checked; update(); };
$('allow-end-flip').onchange = e => { state.allowEndFlip = e.target.checked; update(); };
$('use-inventory').onchange = e => { state.useInventory = e.target.checked; renderInventory(); update(); };

document.querySelectorAll('[data-stock]').forEach(b => {
  b.onclick = () => {
    state.stock = Number(b.dataset.stock);
    $('stock').value = state.stock;
    update();
  };
});

document.querySelectorAll('[data-kerf]').forEach(b => {
  b.onclick = () => {
    state.kerf = Number(b.dataset.kerf);
    $('kerf').value = state.kerf;
    update();
  };
});

$('add-inventory').onclick = () => {
  state.inventory.push({
    profile: state.inventory.at(-1)?.profile || state.rows.at(-1)?.profile || '40x40x3',
    length: '',
    qty: 1
  });
  state.useInventory = true;
  $('use-inventory').checked = true;
  renderInventory();
  update();
  $('inventory-rows').lastElementChild?.querySelectorAll('input')[1]?.focus();
};

$('add').onclick = () => {
  state.rows.push({ profile: state.rows.at(-1)?.profile || '40x40x3', length: '', qty: 1, left: 90, right: 90, linked: false, label: '' });
  renderRows();
  update();
  $('rows').lastElementChild?.querySelectorAll('input')[1]?.focus();
};

$('toggle-diagrams').onclick = () => {
  state.showDiagrams = state.showDiagrams === false;
  $('toggle-diagrams').classList.toggle('active', state.showDiagrams);
  updateDiagrams();
  save();
};

$('tab-visual').onclick = () => {
  state.planView = 'visual';
  updateViewTabs();
  save();
  if (result) renderPlan(result);
};

$('tab-shopfloor').onclick = () => {
  state.planView = 'shopfloor';
  updateViewTabs();
  save();
  if (result) renderPlan(result);
};

$('theme-toggle').onclick = () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
};

$('pill-material').onclick = () => {
  state.sideTab = 'setup';
  updateSideTabs();
  save();
};

[
  ['side-tab-cuts', 'cuts'],
  ['side-tab-setup', 'setup'],
  ['side-tab-inventory', 'inventory'],
  ['side-tab-all', 'all']
].forEach(([id, tab]) => {
  $(id).onclick = () => {
    state.sideTab = tab;
    updateSideTabs();
    save();
  };
});

$('save-offcuts').onclick = () => {
  if (!result || !result.reusableOffcuts.length) return;
  for (const off of result.reusableOffcuts) {
    const existing = state.inventory.find(
      row => String(row.profile || '').trim().toLowerCase() === off.profile.toLowerCase() && Math.abs(Number(row.length) - off.length) < 0.2
    );
    if (existing) existing.qty = Number(existing.qty || 0) + off.count;
    else state.inventory.push({ profile: off.profile, length: off.length, qty: off.count });
  }
  state.useInventory = true;
  $('use-inventory').checked = true;
  renderInventory();
  update();
  notify('Herbruikbare reststukken toegevoegd aan eigen voorraad.');
};

// Profile settings modal
$('close-profile-dialog').onclick = () => $('profile-dialog').close();
$('clear-profile-dialog').onclick = () => {
  if (activeProfileEditKey) delete state.profileSettings[activeProfileEditKey];
  $('profile-dialog').close();
  update();
};
$('save-profile-dialog').onclick = () => {
  if (!activeProfileEditKey) return;
  const entry = {};
  if ($('prof-material').value) entry.material = $('prof-material').value;
  if ($('prof-stocks').value.trim()) entry.stockLengths = $('prof-stocks').value.trim();
  if ($('prof-price').value !== '') entry.pricePerMeter = Number($('prof-price').value);
  if ($('prof-kgm').value !== '') entry.kgPerMeter = Number($('prof-kgm').value);
  if (Object.keys(entry).length) state.profileSettings[activeProfileEditKey] = entry;
  else delete state.profileSettings[activeProfileEditKey];
  $('profile-dialog').close();
  update();
};

// Frame calculator modal
$('open-frame-calc').onclick = () => {
  if (state.rows.at(-1)?.profile) $('frame-profile').value = state.rows.at(-1).profile;
  updateFramePreview();
  $('frame-dialog').showModal();
};
$('close-frame-dialog').onclick = () => $('frame-dialog').close();
['frame-profile', 'frame-width', 'frame-height', 'frame-joint', 'frame-qty', 'frame-profile-w'].forEach(id => {
  $(id).addEventListener('input', updateFramePreview);
  $(id).addEventListener('change', updateFramePreview);
});
$('add-frame-rows').onclick = () => {
  const items = updateFramePreview();
  if (!items) return;
  state.rows.push(...items);
  $('frame-dialog').close();
  renderRows();
  update();
  notify('Kaderstukken toegevoegd aan zaaglijst.');
};

// Bulk paste modal
$('open-bulk-paste').onclick = () => {
  $('bulk-error').hidden = true;
  $('bulk-dialog').showModal();
};
$('close-bulk-dialog').onclick = () => $('bulk-dialog').close();
function applyBulk(replace) {
  try {
    const items = parseBulkRows($('bulk-input').value);
    state.rows = replace ? items : state.rows.concat(items);
    $('bulk-dialog').close();
    renderRows();
    update();
    notify(items.length + ' zaagregels ingevoerd.');
  } catch (e) {
    $('bulk-error').hidden = false;
    $('bulk-error').textContent = e.message;
  }
}
$('bulk-append').onclick = () => applyBulk(false);
$('bulk-replace').onclick = () => applyBulk(true);

// Project management & backup
$('project-select').onchange = e => {
  const target = store.projects.find(p => p.id === e.target.value);
  if (!target) return;
  store.activeId = target.id;
  state = normalizeState(target.state);
  applyState();
};

$('project-save-as').onclick = () => {
  const name = prompt('Naam voor het nieuwe of gekopieerde project:', (state.project || 'Project') + ' (kopie)');
  if (!name || !name.trim()) return;
  const id = 'p-' + Date.now();
  const cloned = normalizeState(JSON.parse(JSON.stringify(state)));
  cloned.project = name.trim();
  store.projects.push({ id, name: name.trim(), state: cloned });
  store.activeId = id;
  state = cloned;
  applyState();
  notify('Project opgeslagen als "' + name.trim() + '".');
};

$('project-backup').onclick = () => {
  $('backup-status').textContent = store.projects.length + ' project(en) lokaal opgeslagen.';
  $('backup-dialog').showModal();
};
$('close-backup-dialog').onclick = () => $('backup-dialog').close();

$('backup-export').onclick = () => {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url;
  a.download = 'zaagplan-pro-backup.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

$('backup-import').onchange = async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.projects) || !data.projects.length) throw Error('Ongeldig backupbestand.');
    store = {
      activeId: data.activeId || data.projects[0].id,
      projects: data.projects.map(p => ({ id: String(p.id), name: String(p.name || 'Project'), state: normalizeState(p.state) }))
    };
    const found = store.projects.find(p => p.id === store.activeId) || store.projects[0];
    store.activeId = found.id;
    state = normalizeState(found.state);
    $('backup-dialog').close();
    applyState();
    notify('Backup hersteld (' + store.projects.length + ' projecten).');
  } catch (err) {
    $('backup-status').textContent = 'Importeren mislukt: ' + err.message;
  }
  e.target.value = '';
};

$('project-delete').onclick = () => {
  if (store.projects.length <= 1) {
    $('backup-status').textContent = 'Het laatste project kan niet verwijderd worden; gebruik "Nieuwe lijst".';
    return;
  }
  if (!confirm('Dit project definitief verwijderen?')) return;
  store.projects = store.projects.filter(p => p.id !== store.activeId);
  store.activeId = store.projects[0].id;
  state = normalizeState(store.projects[0].state);
  $('backup-dialog').close();
  applyState();
  notify('Project verwijderd.');
};

$('reset').onclick = () => {
  if (confirm('Wil je een nieuwe zaaglijst beginnen? Je eigen voorraad blijft bewaard.')) {
    state = { ...state, project: '', rows: [], checkedCuts: {} };
    applyState();
  }
};

$('copy').onclick = async () => {
  if (!result) return;
  try {
    if (typeof window.DesktopZaag !== 'undefined') await window.DesktopZaag.copyText(report());
    else await navigator.clipboard.writeText(report());
    notify('Overzicht gekopieerd.');
  } catch {
    notify('Kopiëren is niet beschikbaar. Gebruik Download.');
  }
};

$('download').onclick = () => {
  if (!result || !result.pieces) return;
  $('export-error').hidden = true;
  $('export-ready').hidden = true;
  $('export-dialog').showModal();
};
$('close-export').onclick = () => $('export-dialog').close();

document.querySelectorAll('[data-format]').forEach(button => {
  button.onclick = () => {
    const f = button.dataset.format;
    try {
      let data, type;
      if (f === 'jpg') {
        const encoded = zaagExport.createJpg(result, state.project).split(',')[1];
        if (!encoded) throw Error('Afbeelding maken lukt niet. Kies PDF.');
        data = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
        type = 'image/jpeg';
      } else if (f === 'xlsx') {
        data = zaagExport.createXlsx(result, state.project, state.rows);
        type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      } else if (f === 'pdf') {
        data = createZaagPdf(result, state.project);
        type = 'application/pdf';
      } else {
        data = zaagExport.createCsv(result, state.project);
        type = 'text/csv;charset=utf-8';
      }
      if (exportUrl) URL.revokeObjectURL(exportUrl);
      exportUrl = URL.createObjectURL(new Blob([data], { type }));
      $('export-link').href = exportUrl;
      $('export-link').download = fileName(f);
      $('export-link').textContent = 'Download ' + fileName(f);
      $('export-open').href = exportUrl;
      $('export-open').hidden = !(f === 'jpg' || f === 'pdf');
      $('export-ready').hidden = false;
      $('export-error').hidden = true;
      downloadFile(exportUrl, f);
    } catch (e) {
      $('export-ready').hidden = true;
      $('export-error').hidden = false;
      $('export-error').textContent = e.message || 'Download mislukt. Probeer een ander formaat.';
    }
  };
});

function preparePdf() {
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  pdfUrl = URL.createObjectURL(new Blob([createZaagPdf(result, state.project)], { type: 'application/pdf' }));
  $('open-pdf').href = pdfUrl;
  $('open-pdf').hidden = false;
}

$('print').onclick = () => {
  if (!result || !result.pieces) return;
  preparePdf();
  $('print-dialog').showModal();
};
$('close-print').onclick = () => $('print-dialog').close();
$('download-pdf').onclick = () => downloadFile(pdfUrl, 'pdf');
$('native-print').onclick = () => {
  $('print-dialog').close();
  $('print-meta').textContent =
    (state.project ? 'Project: ' + state.project + ' · ' : '') +
    'Handelslengte: ' + mm(result.stock) +
    ' · Zaagsnede: ' + mm(result.kerf) +
    (result.netWeightKg ? ' · Gewicht: ' + number(result.netWeightKg) + ' kg' : '') +
    (result.totalCost ? ' · Kosten: ' + euro(result.totalCost) : '');
  const before = document.title;
  document.title = 'Zaagplan' + (state.project ? ' - ' + state.project : '');
  window.print();
  document.title = before;
};

try {
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');
} catch {
  applyTheme('light');
}
initProjects();
applyState();
