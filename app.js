(() => {
  'use strict';

  const STORE_KEY = 'grocery-list:v1';
  const $ = (s) => document.querySelector(s);

  // ---------- state ----------
  let state = load();

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && Array.isArray(s.items) && Array.isArray(s.recipes)) return s;
    } catch (_) { /* fall through */ }
    return { items: [], recipes: [] };
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) {}
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- ingredient parsing ----------
  const UNICODE_FRAC = { '½': .5, '⅓': 1/3, '⅔': 2/3, '¼': .25, '¾': .75, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875 };
  const UNITS = {
    cup: 'cup', cups: 'cup', c: 'cup',
    tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', T: 'tbsp',
    teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp', t: 'tsp',
    ounce: 'oz', ounces: 'oz', oz: 'oz',
    pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb',
    gram: 'g', grams: 'g', g: 'g', kilogram: 'kg', kilograms: 'kg', kg: 'kg',
    milliliter: 'ml', milliliters: 'ml', ml: 'ml', liter: 'l', liters: 'l', l: 'l',
    pint: 'pint', pints: 'pint', quart: 'quart', quarts: 'quart', gallon: 'gallon', gallons: 'gallon',
    can: 'can', cans: 'can', jar: 'jar', jars: 'jar', bottle: 'bottle', bottles: 'bottle',
    package: 'pkg', packages: 'pkg', pkg: 'pkg', pkgs: 'pkg', box: 'box', boxes: 'box', bag: 'bag', bags: 'bag',
    clove: 'clove', cloves: 'clove', bunch: 'bunch', bunches: 'bunch', head: 'head', heads: 'head',
    stick: 'stick', sticks: 'stick', slice: 'slice', slices: 'slice', sprig: 'sprig', sprigs: 'sprig',
    pinch: 'pinch', dash: 'dash', handful: 'handful',
  };
  const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?\s*[½⅓⅔¼¾⅛⅜⅝⅞]?|[½⅓⅔¼¾⅛⅜⅝⅞])`;
  const QTY_RE = new RegExp(String.raw`^(${NUM})(?:\s*(?:-|–|to)\s*(${NUM}))?\s*`);

  function parseNum(s) {
    s = s.trim();
    let total = 0;
    for (const ch of Object.keys(UNICODE_FRAC)) {
      if (s.includes(ch)) { total += UNICODE_FRAC[ch]; s = s.replace(ch, '').trim(); }
    }
    for (const part of s.split(/\s+/).filter(Boolean)) {
      if (part.includes('/')) { const [a, b] = part.split('/').map(Number); if (b) total += a / b; }
      else total += Number(part) || 0;
    }
    return total;
  }

  function cleanLine(line) {
    return line
      .replace(/^\s*(?:[-*•·▢□☐◦‣]|\d+[.)](?=\s))\s*/, '') // bullets / numbered steps
      .replace(/^\[[ xX]?\]\s*/, '')                       // "[ ]" / "[x]" checkboxes
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseIngredient(raw) {
    let text = cleanLine(raw);
    if (!text) return null;
    let qty = null, unit = '';
    const m = text.match(QTY_RE);
    if (m) {
      qty = parseNum(m[2] || m[1]); // ranges ("2-3") use the larger number
      text = text.slice(m[0].length);
      text = text.replace(/^\(([^)]*)\)\s*/, ''); // "1 (15 oz) can" → drop size note
      const u = text.match(/^([A-Za-z]+)\.?\s+(?:of\s+)?/);
      const unitOf = (w) => (Object.hasOwn(UNITS, w) ? UNITS[w] : Object.hasOwn(UNITS, w.toLowerCase()) ? UNITS[w.toLowerCase()] : '');
      if (u && unitOf(u[1])) {
        unit = unitOf(u[1]);
        text = text.slice(u[0].length);
      }
    }
    const name = text.trim() || raw.trim();
    return { name, qty, unit, key: keyFor(name) };
  }

  function keyFor(name) {
    let k = name.toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .split(/,| - | for | to taste/)[0]
      .replace(/\b(fresh|large|medium|small|chopped|diced|minced|sliced|grated|shredded|peeled|ripe|optional)\b/g, ' ')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    k = k.split(' ').map(singular).join(' ');
    return k || name.toLowerCase().trim();
  }
  function singular(w) {
    if (w.length <= 3 || /ss$|us$|is$/.test(w)) return w;
    if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (/(oes|ches|shes|xes)$/.test(w)) return w.slice(0, -2);
    if (/s$/.test(w)) return w.slice(0, -1);
    return w;
  }

  // ---------- list operations ----------
  function addToList(raw, source) {
    const p = parseIngredient(raw);
    if (!p) return false;
    let item = state.items.find((i) => !i.checked && i.key === p.key);
    if (!item) {
      item = { id: uid(), key: p.key, name: p.name, parts: [], sources: [], checked: false };
      state.items.push(item);
    }
    item.parts.push({ qty: p.qty, unit: p.unit });
    if (source && !item.sources.includes(source)) item.sources.push(source);
    return true;
  }

  function formatQty(n) {
    const whole = Math.floor(n + 1e-9);
    const frac = n - whole;
    const fracs = [[.125, '⅛'], [.25, '¼'], [1/3, '⅓'], [.375, '⅜'], [.5, '½'], [.625, '⅝'], [2/3, '⅔'], [.75, '¾'], [.875, '⅞']];
    if (frac < 0.02) return String(whole);
    if (frac > 0.98) return String(whole + 1);
    const hit = fracs.find(([v]) => Math.abs(v - frac) < 0.02);
    if (hit) return (whole ? whole : '') + hit[1];
    return String(Math.round(n * 100) / 100);
  }

  function amountText(item) {
    const byUnit = new Map();
    let uncounted = 0;
    for (const { qty, unit } of item.parts) {
      if (qty == null) { uncounted++; continue; }
      byUnit.set(unit, (byUnit.get(unit) || 0) + qty);
    }
    const bits = [...byUnit].map(([u, q]) => formatQty(q) + (u ? ' ' + u : ''));
    if (bits.length === 0) return item.parts.length > 1 ? `×${item.parts.length}` : '';
    if (uncounted) bits.push(`+${uncounted}`);
    return bits.join(' + ');
  }

  // ---------- rendering ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function renderList() {
    const ul = $('#items');
    const todo = state.items.filter((i) => !i.checked);
    const done = state.items.filter((i) => i.checked);
    const row = (i) => {
      const qty = amountText(i);
      return `<li class="item${i.checked ? ' checked' : ''}" data-id="${i.id}">
        <span class="box">${i.checked ? '✓' : ''}</span>
        <span class="body">
          <span class="name">${qty ? `<span class="qty">${esc(qty)}</span>` : ''}${esc(i.name)}</span>
          ${i.sources.length ? `<span class="src">${esc(i.sources.join(' · '))}</span>` : ''}
        </span>
        <button class="del" data-del="${i.id}" aria-label="Remove">×</button>
      </li>`;
    };
    ul.innerHTML = todo.map(row).join('') +
      (done.length ? `<li class="group-label">In cart (${done.length})</li>` + done.map(row).join('') : '');

    const total = state.items.length;
    $('#list-empty').style.display = total ? 'none' : '';
    $('#list-actions').style.display = total ? '' : 'none';
    $('#list-summary').textContent = total ? `${todo.length} to get · ${done.length} in cart` : '';
    $('#tab-count').textContent = todo.length || '';
    const badge = $('#badge');
    badge.hidden = !total || !$('#view-list').classList.contains('active');
    badge.textContent = total ? `${done.length}/${total}` : '';
  }

  function renderRecipes() {
    const ul = $('#recipes');
    ul.innerHTML = state.recipes.map((r) => `
      <li class="recipe" data-id="${r.id}">
        <h3>${esc(r.name)}</h3>
        ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(prettyUrl(r.url))}</a>` : ''}
        <div class="meta">${r.ingredients.length} ingredient${r.ingredients.length === 1 ? '' : 's'}</div>
        <ul class="ing">${r.ingredients.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <div class="actions">
          <button class="btn small" data-act="add">Add to list</button>
          <button class="btn small ghost" data-act="toggle">Show</button>
          <button class="btn small ghost" data-act="edit">Edit</button>
          <button class="btn small ghost danger" data-act="delete">Delete</button>
        </div>
      </li>`).join('');
    $('#recipes-empty').style.display = state.recipes.length ? 'none' : '';
  }

  function prettyUrl(u) {
    try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname : ''); }
    catch (_) { return u; }
  }

  function render() { renderList(); renderRecipes(); }

  // ---------- toast with undo ----------
  let toastTimer;
  function toast(msg, undo) {
    const t = $('#toast');
    t.innerHTML = esc(msg) + (undo ? ' <button>Undo</button>' : '');
    if (undo) t.querySelector('button').onclick = () => { undo(); t.classList.remove('show'); };
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
  }
  function snapshot() { return JSON.stringify(state); }
  function restore(snap) { state = JSON.parse(snap); save(); render(); }

  // ---------- events: tabs ----------
  document.querySelectorAll('.tab').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + btn.dataset.view));
    $('#title').textContent = btn.dataset.view === 'list' ? 'Grocery List' : 'Recipes';
    renderList();
    window.scrollTo(0, 0);
  }));

  // ---------- events: list ----------
  // Turn pasted text into individual items. Newlines always split; commas split
  // only when the whole thing is one line ("milk, eggs, bread"), so recipe-style
  // lines like "2 cloves garlic, minced" stay intact.
  function splitBulk(text) {
    let lines = text.split(/\r?\n/).map(cleanLine).filter(Boolean);
    if (lines.length === 1) lines = lines[0].split(/[,;]/);
    else lines = lines.flatMap((l) => l.split(';'));
    return lines.map(cleanLine).filter((l) => l && !/:$/.test(l)); // skip headings like "Produce:"
  }

  function addMany(lines) {
    if (!lines.length) return;
    const snap = snapshot();
    lines.forEach((l) => addToList(l));
    save(); renderList();
    if (lines.length > 1) toast(`Added ${lines.length} items`, () => restore(snap));
  }

  $('#quick-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#quick-input');
    addMany(splitBulk(input.value));
    input.value = '';
  });

  // Pasting several lines into the quick-add box opens the bulk sheet to review.
  $('#quick-input').addEventListener('paste', (e) => {
    const text = (e.clipboardData || window.clipboardData).getData('text');
    if (!/\n/.test(text.trim())) return;
    e.preventDefault();
    openBulk(text);
  });

  const bulkDialog = $('#bulk-dialog');
  function updateBulkCount() {
    const n = splitBulk($('#bulk-text').value).length;
    $('#bulk-submit').textContent = n ? `Add ${n} item${n === 1 ? '' : 's'}` : 'Add items';
  }
  function openBulk(text = '') {
    $('#bulk-text').value = text;
    updateBulkCount();
    bulkDialog.showModal();
    if (!text) $('#bulk-text').focus();
  }
  $('#bulk-open').addEventListener('click', () => openBulk());
  $('#bulk-cancel').addEventListener('click', () => bulkDialog.close());
  $('#bulk-text').addEventListener('input', updateBulkCount);
  $('#bulk-form').addEventListener('submit', (e) => {
    e.preventDefault();
    addMany(splitBulk($('#bulk-text').value));
    $('#quick-input').value = '';
    bulkDialog.close();
  });

  $('#items').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      const snap = snapshot();
      state.items = state.items.filter((i) => i.id !== del.dataset.del);
      save(); renderList();
      toast('Item removed', () => restore(snap));
      return;
    }
    const li = e.target.closest('.item');
    if (!li) return;
    const item = state.items.find((i) => i.id === li.dataset.id);
    item.checked = !item.checked;
    if (navigator.vibrate) navigator.vibrate(10);
    save(); renderList();
  });

  $('#clear-checked').addEventListener('click', () => {
    const n = state.items.filter((i) => i.checked).length;
    if (!n) return toast('Nothing checked yet');
    const snap = snapshot();
    state.items = state.items.filter((i) => !i.checked);
    save(); renderList();
    toast(`Cleared ${n} item${n === 1 ? '' : 's'}`, () => restore(snap));
  });

  $('#clear-all').addEventListener('click', () => {
    if (!state.items.length) return;
    const snap = snapshot();
    state.items = [];
    save(); renderList();
    toast('List cleared', () => restore(snap));
  });

  // ---------- events: recipes ----------
  const dialog = $('#recipe-dialog');
  let editingId = null;

  function openEditor(recipe) {
    editingId = recipe ? recipe.id : null;
    $('#recipe-dialog-title').textContent = recipe ? 'Edit recipe' : 'New recipe';
    $('#r-name').value = recipe ? recipe.name : '';
    $('#r-url').value = recipe ? recipe.url : '';
    $('#r-ingredients').value = recipe ? recipe.ingredients.join('\n') : '';
    $('#r-add').checked = !recipe;
    dialog.showModal();
  }

  $('#new-recipe').addEventListener('click', () => openEditor(null));
  $('#r-cancel').addEventListener('click', () => dialog.close());

  $('#recipe-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#r-name').value.trim();
    if (!name) return;
    let url = $('#r-url').value.trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    const ingredients = $('#r-ingredients').value.split('\n').map(cleanLine).filter(Boolean);

    let recipe;
    if (editingId) {
      recipe = state.recipes.find((r) => r.id === editingId);
      Object.assign(recipe, { name, url, ingredients });
    } else {
      recipe = { id: uid(), name, url, ingredients };
      state.recipes.unshift(recipe);
    }
    if ($('#r-add').checked) {
      ingredients.forEach((l) => addToList(l, name));
      toast(`Added ${ingredients.length} items to list`);
    }
    save(); render();
    dialog.close();
  });

  $('#recipes').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const li = btn.closest('.recipe');
    const recipe = state.recipes.find((r) => r.id === li.dataset.id);
    switch (btn.dataset.act) {
      case 'add': {
        const snap = snapshot();
        recipe.ingredients.forEach((l) => addToList(l, recipe.name));
        save(); renderList();
        toast(`Added ${recipe.ingredients.length} items`, () => restore(snap));
        break;
      }
      case 'toggle':
        li.classList.toggle('open');
        btn.textContent = li.classList.contains('open') ? 'Hide' : 'Show';
        break;
      case 'edit':
        openEditor(recipe);
        break;
      case 'delete': {
        const snap = snapshot();
        state.recipes = state.recipes.filter((r) => r.id !== recipe.id);
        save(); renderRecipes();
        toast('Recipe deleted', () => restore(snap));
        break;
      }
    }
  });

  // ---------- backup ----------
  $('#export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `grocery-list-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.items) || !Array.isArray(data.recipes)) throw new Error('bad file');
      const snap = snapshot();
      state = data; save(); render();
      toast('Imported', () => restore(snap));
    } catch (_) {
      toast('That file could not be imported');
    }
    e.target.value = '';
  });

  // sync across tabs
  window.addEventListener('storage', (e) => { if (e.key === STORE_KEY) { state = load(); render(); } });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  render();

  // expose parser for testing in the console
  window.__grocery = { parseIngredient, keyFor };
})();
