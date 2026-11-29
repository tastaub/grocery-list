(() => {
  'use strict';

  const STORE_KEY = 'grocery-list:v2';
  const OLD_KEY = 'grocery-list:v1';
  const $ = (s) => document.querySelector(s);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* =====================================================================
     Dates — weeks are keyed by their shopping Sunday ("YYYY-MM-DD").
     ===================================================================== */
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const sundayOnOrBefore = (d) => addDays(d, -d.getDay());
  const sundayOnOrAfter = (d) => addDays(d, (7 - d.getDay()) % 7);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const shortDate = (s) => { const d = parseYmd(s); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };

  /* =====================================================================
     State
     recipes: the recipe book   [{id, name, url, image, ingredients[], created}]
     weeks:   one per Sunday    [{id, start, recipeIds[], items[]}]
     item:    {id, key, name, section, checked, parts:[{qty, unit, note, src, srcName}]}
     ===================================================================== */
  let state; // loaded at the bottom, once every helper below is defined

  function blankWeek(start) { return { id: uid(), start, recipeIds: [], items: [] }; }

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && Array.isArray(s.weeks) && s.weeks.length && Array.isArray(s.recipes)) return s;
    } catch (_) { /* fall through */ }
    return migrate();
  }

  // Bring a v1 list (one flat list + recipes) forward into this week.
  function migrate() {
    const week = blankWeek(ymd(sundayOnOrBefore(today())));
    const s = { v: 2, recipes: [], weeks: [week], currentWeekId: week.id, relay: '' };
    try {
      const old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (old && Array.isArray(old.recipes)) {
        s.recipes = old.recipes.map((r) => ({ ...r, image: '', created: Date.now() }));
        const byName = new Map(s.recipes.map((r) => [r.name, r.id]));
        week.items = (old.items || []).map((i) => {
          const srcs = i.sources || [];
          srcs.forEach((n) => { const id = byName.get(n); if (id && !week.recipeIds.includes(id)) week.recipeIds.push(id); });
          return {
            id: i.id, key: i.key, name: i.name, section: i.section || categorize(i.name, i.parts[0]?.unit), checked: !!i.checked,
            parts: i.parts.map((p, n) => {
              const srcName = srcs[Math.min(n, srcs.length - 1)] || '';
              return { qty: p.qty, unit: p.unit || '', note: p.note || '', src: byName.get(srcName) || null, srcName };
            }),
          };
        });
      }
    } catch (err) { console.error('Could not migrate the old list', err); }
    return s;
  }

  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) {} }
  const week = () => state.weeks.find((w) => w.id === state.currentWeekId) || state.weeks[0];
  const recipeById = (id) => state.recipes.find((r) => r.id === id);

  /* =====================================================================
     Ingredient parsing
     ===================================================================== */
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
    stalk: 'stalk', stalks: 'stalk', wedge: 'wedge', wedges: 'wedge', pack: 'pack', packs: 'pack',
    block: 'block', blocks: 'block', carton: 'carton', cartons: 'carton', dozen: 'dozen',
  };
  const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?\s*[½⅓⅔¼¾⅛⅜⅝⅞]?|[½⅓⅔¼¾⅛⅜⅝⅞])`;
  const QTY_RE = new RegExp(String.raw`^(${NUM})(?:\s*(?:-|–|to)\s*(${NUM}))?\s*`);
  const unitOf = (w) => (Object.hasOwn(UNITS, w) ? UNITS[w] : Object.hasOwn(UNITS, w.toLowerCase()) ? UNITS[w.toLowerCase()] : '');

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

  // Read a leading amount ("1 ½ cups …") off the front of text.
  function takeQty(text) {
    const m = text.match(QTY_RE);
    if (!m) return { qty: null, unit: '', rest: text, range: false };
    const qty = parseNum(m[2] || m[1]); // ranges ("2-3") use the larger number
    let rest = text.slice(m[0].length);
    rest = rest.replace(/^\(([^)]*)\)\s*/, ''); // "1 (15 oz) can" → drop size note
    let unit = '';
    const u = rest.match(/^([A-Za-z]+)\.?(?:\s+(?:of\s+)?|$)/);
    if (u && unitOf(u[1])) { unit = unitOf(u[1]); rest = rest.slice(u[0].length); }
    return { qty, unit, rest, range: !!m[2] };
  }

  function parseIngredient(raw) {
    let text = cleanLine(raw);
    if (!text) return null;
    let { qty, unit, rest } = takeQty(text);
    let note = '';
    text = rest;
    // Amount written after the name: "Lemons (3)", "Celery (3 stalks)", "Sour cream (8 oz)".
    if (qty == null) {
      const tail = text.match(/\s*\(([^()]*)\)\s*$/);
      if (tail && tail.index > 0) {
        const inner = tail[1].trim();
        const t = takeQty(inner);
        if (t.qty != null && !t.rest.trim() && !t.range) { qty = t.qty; unit = t.unit; }
        else note = inner; // keep as written: "8 oz block", "2 × 15 oz", "small carton"
        text = text.slice(0, tail.index);
      }
    }
    const name = shopName(text.trim()) || raw.trim();
    return { name, qty, unit, note, key: keyFor(name) };
  }

  // Strip cooking instructions a shopper doesn't need:
  // "limes, cut into wedges" → "limes", "chopped fresh cilantro" → "fresh cilantro".
  // Keeps real descriptions like "boneless, skinless chicken thighs" or "sausage, hot or sweet".
  const PREP = '(?:diced|minced|chopped|sliced|grated|shredded|juiced|zested|cut|halved|quartered|peeled|seeded|cored|trimmed|drained|rinsed|divided|melted|softened|beaten|crumbled|cubed|torn|thawed|patted|pitted|smashed|crushed|finely|thinly|roughly|coarsely|plus|at|to|for|optional|or more|about|room|cooked|warmed|separated|packed|lightly|well|stems?|leaves|tough|ends|skin|bones|thawed|chilled)';
  function shopName(name) {
    let n = name
      .replace(new RegExp(`,\\s*${PREP}\\b.*$`, 'i'), '')
      .replace(/\s+(?:to taste|for serving|for garnish|as needed|plus more.*)$/i, '')
      .replace(/^(?:(?:finely|thinly|roughly|coarsely|freshly)\s+)?(?:chopped|minced|diced|sliced|grated|shredded|cubed|crumbled|torn)\s+/i, '')
      .trim();
    return n || name;
  }

  function keyFor(name) {
    let k = name.toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .split(/,| - | for | to taste/)[0]
      .replace(/\b(fresh|freshly|boneless|skinless|large|medium|small|chopped|diced|minced|sliced|grated|shredded|peeled|ripe|optional|finely|thinly|roughly)\b/g, ' ')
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

  /* =====================================================================
     Aisles — every item lands in a store section automatically.
     Order of the rules matters ("chicken stock" is canned, not meat).
     ===================================================================== */
  const AISLES = ['Produce', 'Meat & Seafood', 'Dairy & Eggs', 'Bakery', 'Pasta & Grains', 'Canned & Jarred',
    'Pantry', 'Frozen', 'Beverages', 'Snacks', 'Household', 'Other'];
  const AISLE_RULES = [
    ['Household', /\b(paper towels?|toilet paper|tissues|napkins|foil|plastic wrap|parchment|trash bags?|garbage bags?|zip-?lock|ziploc|sandwich bags|dish soap|dishwasher|detergent|sponges?|bleach|cleaner|wipes|batteries|light bulbs?|soap|shampoo|conditioner|toothpaste|deodorant|razors?)\b/],
    ['Frozen', /\bfrozen\b|\bice cream\b/],
    ['Pantry', /\b(dried|powder|flakes?|peanut butter|almond butter|extract|salt|black pepper|white pepper|peppercorns?|cayenne|vinegar|oils?|sugar|flour|baking|cornstarch|honey|syrup|soy sauce|tamari|fish sauce|hot sauce|worcestershire|sriracha|mustard|mayo|mayonnaise|ketchup|spices?|seasoning|bouillon|cumin|paprika|cinnamon|nutmeg|turmeric|oregano|bay leaf|bay leaves|curry|sesame seeds?|panko|bread ?crumbs|yeast|cocoa|chocolate|nuts|almonds|walnuts|pecans|cashews|pine nuts|raisins|gochujang|miso|tahini|harissa)\b/],
    ['Canned & Jarred', /\b(canned|tomato paste|crushed tomatoes|tomato sauce|marinara|passata|broth|stock|chickpeas?|garbanzo|cannellini|black beans?|kidney beans?|pinto beans?|white beans?|lentils?|coconut milk|artichoke|olives?|capers?|salsa|pickles?|tuna|anchov\w*|roasted red peppers?|chipotles?|sun-dried)\b/],
    ['Pasta & Grains', /\b(pasta|spaghetti|penne|linguine|fettuccine|rigatoni|orzo|macaroni|noodles?|lasagna|orecchiette|campanelle|ziti|gnocchi|rice|quinoa|couscous|farro|barley|oats?|oatmeal|grits|polenta|cereal)\b/],
    ['Bakery', /\b(bread|baguettes?|buns?|rolls?|tortillas?|pitas?|naan|bagels?|croissants?|sourdough|brioche|english muffins?|ciabatta|focaccia)\b/],
    ['Meat & Seafood', /\b(chicken|beef|pork|sausages?|bacon|turkey|lamb|steaks?|ham|salmon|shrimp|prawns?|fish|cod|tilapia|halibut|scallops?|mussels?|clams?|prosciutto|chorizo|pancetta|veal|ribs?|brisket|meatballs?|crab|lobster|thighs?|breasts?|drumsticks?)\b/],
    ['Dairy & Eggs', /\b(milk|butter|cream|cheese|cheddar|parmesan|parmigiano|mozzarella|feta|ricotta|pecorino|gruyere|gruyère|yogurt|yoghurt|eggs?|buttermilk|half-and-half|ghee|mascarpone|cr[eè]me fra[iî]che|burrata|halloumi)\b/],
    ['Produce', /\b(apples?|avocados?|bananas?|basil|bean sprouts|bell peppers?|red peppers?|green peppers?|jalape[nñ]os?|poblanos?|serranos?|berries|blueberries|strawberries|raspberries|broccoli|broccolini|rabe|cabbage|carrots?|cauliflower|celery|cilantro|chives?|cucumbers?|dill|eggplants?|garlic|ginger|grapes?|herbs?|kale|leeks?|lemons?|lettuce|limes?|mangos?|mangoes|mint|mushrooms?|onions?|oranges?|parsley|peach(es)?|pears?|potato(es)?|rosemary|sage|scallions?|shallots?|spinach|squash|thyme|tomato(es)?|zucchini|arugula|romaine|fennel|radish(es)?|corn|beets?|asparagus|green beans|snap peas|peas|bok choy|chard|watercress|tomatillos?|plantains?|pineapple|melon|watermelon|cherries|lemongrass|microgreens|sprouts|greens)\b/],
    ['Beverages', /\b(wine|beer|juice|coffee|tea|soda|seltzer|sparkling|kombucha|sake|vermouth|brandy|rum|vodka|tequila|bourbon)\b/],
    ['Snacks', /\b(chips|crackers|pretzels|popcorn|cookies|granola bars?)\b/],
  ];
  function categorize(name, unit, key = keyFor(name)) {
    const remembered = state && state.aisleMemory && state.aisleMemory[key];
    if (remembered) return remembered;
    const n = name.toLowerCase();
    if (unit === 'can' || unit === 'jar') return 'Canned & Jarred';
    for (const [aisle, re] of AISLE_RULES) if (re.test(n)) return aisle;
    // Nothing matched: borrow a remembered choice for the same main word
    // (you moved "extra-firm tofu" → "silken tofu" follows).
    const head = key.split(' ').pop();
    const mem = (state && state.aisleMemory) || {};
    const similar = Object.keys(mem).find((k) => k.split(' ').pop() === head);
    return similar ? mem[similar] : 'Other';
  }
  // Map a pasted heading ("DAIRY", "MEAT & SEAFOOD") onto our aisle names so groups don't double up.
  function canonicalSection(h) {
    const s = h.toLowerCase();
    const map = [[/produce|veg|fruit/, 'Produce'], [/meat|seafood|fish|butcher|deli/, 'Meat & Seafood'],
      [/dairy|egg|cheese/, 'Dairy & Eggs'], [/bak|bread/, 'Bakery'], [/pasta|grain|rice/, 'Pasta & Grains'],
      [/canned|jar/, 'Canned & Jarred'], [/pantry|spice|baking|dry goods/, 'Pantry'], [/frozen|freezer/, 'Frozen'],
      [/drink|beverage|wine|beer|liquor|alcohol/, 'Beverages'], [/snack/, 'Snacks'], [/household|cleaning|paper goods|personal care|toiletr/, 'Household']];
    for (const [re, name] of map) if (re.test(s)) return name;
    return h.trim();
  }

  /* =====================================================================
     List operations (always on the current week)
     ===================================================================== */
  function addToList(raw, src, section) {
    const p = parseIngredient(raw);
    if (!p) return false;
    const w = week();
    let item = w.items.find((i) => !i.checked && i.key === p.key);
    if (!item) {
      item = { id: uid(), key: p.key, name: p.name, section: section || categorize(p.name, p.unit, p.key), parts: [], checked: false };
      w.items.push(item);
    }
    item.parts.push({
      qty: p.note ? null : p.qty, unit: p.note ? '' : p.unit, note: p.note,
      src: src ? src.id : null, srcName: src ? src.name : '',
    });
    return item;
  }

  function addRecipeToWeek(recipe) {
    const w = week();
    if (w.recipeIds.includes(recipe.id)) return false;
    w.recipeIds.push(recipe.id);
    recipe.ingredients.forEach((l) => addToList(l, recipe));
    return true;
  }

  // Take a recipe back out of the week, along with the amounts it put on the list.
  function removeRecipeFromWeek(recipeId, w = week()) {
    w.recipeIds = w.recipeIds.filter((id) => id !== recipeId);
    for (const item of w.items) item.parts = item.parts.filter((p) => p.src !== recipeId);
    w.items = w.items.filter((i) => i.parts.length);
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

  const PLURAL_UNITS = /^(cup|can|jar|bottle|box|bag|clove|bunch|head|stick|slice|sprig|stalk|wedge|pack|block|carton|pint|quart|gallon|pinch|dash|handful)$/;
  const plural = (u, q) => (q > 1 && PLURAL_UNITS.test(u) ? u + (/(ch|sh|x)$/.test(u) ? 'es' : 's') : u);

  function amountText(item) {
    const byUnit = new Map();
    let uncounted = 0;
    const notes = [];
    for (const { qty, unit, note } of item.parts) {
      if (note) { notes.push(note); continue; }
      if (qty == null) { uncounted++; continue; }
      byUnit.set(unit, (byUnit.get(unit) || 0) + qty);
    }
    const bits = [...byUnit].map(([u, q]) => formatQty(q) + (u ? ' ' + plural(u, q) : '')).concat(notes);
    if (bits.length === 0) return item.parts.length > 1 ? `×${item.parts.length}` : '';
    if (uncounted) bits.push(`+${uncounted}`);
    return bits.join(' + ');
  }
  const sourceNames = (item) => [...new Set(item.parts.map((p) => (p.src && recipeById(p.src)?.name) || p.srcName).filter(Boolean))];

  /* =====================================================================
     Recipe import from a link.
     Recipe sites publish their ingredients as schema.org JSON-LD; we read that.
     Browsers block reading other sites from a web page, so we try the site
     directly, then your own relay (Settings), then a few public relays.
     ===================================================================== */
  const decodeHtml = (s) => new DOMParser().parseFromString(String(s), 'text/html').documentElement.textContent.replace(/\s+/g, ' ').trim();

  function findRecipeNode(node, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 6) return null;
    if (Array.isArray(node)) { for (const n of node) { const r = findRecipeNode(n, depth + 1); if (r) return r; } return null; }
    const types = [].concat(node['@type'] || []).map(String);
    if (types.some((t) => /(^|\/)Recipe$/i.test(t))) return node;
    for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
      const r = findRecipeNode(node[k], depth + 1); if (r) return r;
    }
    return null;
  }

  function imageUrl(img) {
    if (!img) return '';
    if (typeof img === 'string') return img;
    if (Array.isArray(img)) return imageUrl(img[0]);
    return img.url || img.contentUrl || '';
  }

  function parseRecipeHtml(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    let name = '', ingredients = [], image = '';
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try { data = JSON.parse(s.textContent.trim()); }
      catch (_) { try { data = JSON.parse(s.textContent.trim().replace(/[\u0000-\u001f]+/g, ' ')); } catch (_) { continue; } }
      const r = findRecipeNode(data);
      if (!r) continue;
      name = decodeHtml(r.name || r.headline || '');
      ingredients = [].concat(r.recipeIngredient || r.ingredients || []).map(decodeHtml).filter(Boolean);
      image = imageUrl(r.image);
      if (ingredients.length) break;
    }
    if (!ingredients.length) { // microdata fallback
      ingredients = [...doc.querySelectorAll('[itemprop="recipeIngredient"],[itemprop="ingredients"]')]
        .map((e) => decodeHtml(e.textContent)).filter(Boolean);
    }
    if (!ingredients.length) return null;
    if (!name) name = decodeHtml(doc.querySelector('meta[property="og:title"]')?.content || doc.title || '');
    if (!image) image = doc.querySelector('meta[property="og:image"]')?.content || '';
    try { if (image) image = new URL(image, pageUrl).href; } catch (_) { image = ''; }
    // The page's own address, so a page shared without its link still gets one.
    const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || doc.querySelector('meta[property="og:url"]')?.content || '';
    return { name: name || prettyUrl(pageUrl), ingredients, image, url: /^https?:\/\//i.test(canonical) ? canonical : '' };
  }

  function recipeFromNode(r, url) {
    const ingredients = [].concat(r.recipeIngredient || r.ingredients || []).map(decodeHtml).filter(Boolean);
    if (!ingredients.length) return null;
    return { name: decodeHtml(r.name || r.headline || '') || nameFromUrl(url), ingredients, image: imageUrl(r.image) };
  }

  function parseShared(text, url = '') {
    if (!text) return null;
    const t = text.trim();
    if (/<(script|html|head|body|div|li)\b/i.test(t)) {
      const rec = parseRecipeHtml(t, url || location.href);
      if (rec) return rec;
      // No recipe data: turn the HTML into lines of text and look for the ingredients section.
      const asText = new DOMParser().parseFromString(
        t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr|\/dt|\/dd)\b[^>]*>/gi, '\n'), 'text/html').documentElement.textContent;
      return parseShared(asText, url);
    }
    if (/^[[{]/.test(t)) {
      try { const node = findRecipeNode(JSON.parse(t)); if (node) return recipeFromNode(node, url); } catch (_) {}
    }
    const ingredients = extractIngredients(t);
    if (!ingredients) return null;
    const title = (t.match(/^Title:\s*(.+)$/m) || [])[1];
    const name = nameFromUrl(url) || (title ? title.replace(/\s*[-|–]\s*(NYT Cooking|Recipe).*$/i, '').replace(/\s+Recipe$/i, '') : '') ||
      t.split(/\n/).map((l) => l.trim()).find((l) => l && !/^https?:/i.test(l)) || 'Shared recipe';
    return { name: name.slice(0, 120), ingredients, image: '' };
  }

  function relayRoutes(url) {
    const e = encodeURIComponent(url);
    const routes = [url];
    const custom = (state.relay || '').trim();
    if (custom) routes.push(custom.includes('{url}') ? custom.replace('{url}', e) : custom + e);
    routes.push(`https://corsproxy.io/?url=${e}`, `https://api.allorigins.win/raw?url=${e}`,
      `https://r.jina.ai/${url}`, // loads the page in a real browser and returns its text
      `https://api.codetabs.com/v1/proxy?quest=${e}`);
    return routes;
  }

  async function fetchRecipe(url) {
    for (const route of relayRoutes(url)) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), route.includes('r.jina.ai') ? 25000 : 10000);
      try {
        const res = await fetch(route, { signal: ctrl.signal, credentials: 'omit' });
        if (!res.ok) continue;
        const rec = parseShared(await res.text(), url);
        if (rec) return rec;
      } catch (_) { /* try next route */ }
      finally { clearTimeout(timer); }
    }
    return null;
  }

  function normalizeUrl(u) {
    u = u.trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u;
  }
  const sameUrl = (a, b) => {
    const n = (u) => { try { const x = new URL(normalizeUrl(u)); return (x.hostname.replace(/^www\./, '') + x.pathname).replace(/\/$/, '').toLowerCase(); } catch (_) { return u; } };
    return !!a && !!b && n(a) === n(b);
  };
  function prettyUrl(u) {
    try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname.replace(/\/$/, '') : ''); }
    catch (_) { return u; }
  }
  // "…/recipes/794511004-curried-lentils-with-sweet-potatoes" → "Curried Lentils With Sweet Potatoes"
  function nameFromUrl(u) {
    try {
      const seg = new URL(u).pathname.split('/').filter(Boolean).pop() || '';
      const words = decodeURIComponent(seg).replace(/\.\w+$/, '').replace(/^\d+[-_]?/, '').split(/[-_]+/).filter(Boolean);
      if (words.length < 2) return '';
      return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
    } catch (_) { return ''; }
  }

  // Pull the ingredient lines out of a whole copied recipe page:
  // everything between an "Ingredients" heading and "Preparation"/"Directions"/etc.
  // Returns null when the text doesn't look like a recipe page.
  const QTY_ONLY = /^[\d½⅓⅔¼¾⅛⅜⅝⅞\s\/.,–-]+$/;
  function extractIngredients(text) {
    const lines = text.split(/\r?\n/).map((l) => l
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')          // markdown images
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')        // markdown links → text
      .replace(/^#{1,6}\s*/, '').replace(/\*\*|__/g, '') // headings / bold
      .replace(/\s+/g, ' ').trim()).filter(Boolean);
    const start = lines.findIndex((l) => /^ingredients\b[\s:]*$/i.test(l) || /^ingredients\s*\(/i.test(l));
    if (start < 0) return null;
    let end = lines.findIndex((l, i) => i > start && /^(preparation|directions|instructions|method|steps|how to make( it)?|step 1|nutritional information|notes?)\b[\s:]*$/i.test(l));
    if (end < 0) end = lines.length;
    const out = [];
    const section = lines.slice(start + 1, Math.min(end, start + 80));
    for (let i = 0; i < section.length; i++) {
      let l = section[i];
      if (/^(yield|serves|servings|makes|total time|prep time|cook time|active time)\b/i.test(l)) continue;
      if (/^(about )?[\d½¼¾–\s-]+(servings?|people|portions|cups? total)\b/i.test(l)) continue; // "4 servings" under "Yield:"
      if (/:$/.test(l) || (/^for (the |serving|garnish)/i.test(l) && !/\d/.test(l))) continue; // sub-headings
      if (QTY_ONLY.test(l) && i + 1 < section.length) { l = `${l} ${section[++i]}`; } // "1" + "tablespoon oil"
      out.push(cleanLine(l));
    }
    return out.filter(Boolean).length ? out.filter(Boolean) : null;
  }

  function extractUrls(text) {
    const found = text.match(/https?:\/\/[^\s<>"']+/gi);
    if (found) return [...new Set(found.map((u) => u.replace(/[),.;]+$/, '')))];
    const t = text.trim();
    return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? [normalizeUrl(t)] : [];
  }

  /* =====================================================================
     Rendering
     ===================================================================== */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeHref = (u) => (/^https?:\/\//i.test(u) ? esc(u) : '#');
  let view = 'week';

  function renderHeader() {
    const w = week();
    const titles = { week: shortDate(w.start), book: 'Recipe Book', weeks: 'Weeks' };
    $('#title').textContent = titles[view];
    $('#kicker').textContent = view === 'week' ? 'Week of' : '';
    $('#kicker').hidden = view !== 'week';
    const total = w.items.length, done = w.items.filter((i) => i.checked).length;
    const badge = $('#badge');
    badge.hidden = view !== 'week' || !total;
    badge.textContent = `${done}/${total}`;
    $('#tab-count').textContent = total - done || '';
  }

  function renderWeekRecipes() {
    const w = week();
    const list = w.recipeIds.map(recipeById).filter(Boolean);
    $('#week-recipes').innerHTML = list.map((r, n) => `
      <li class="wr c${n % 4}" data-id="${r.id}">
        ${r.image ? `<img src="${esc(r.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-letter="${esc(r.name.slice(0, 1))}">` : `<span class="wr-dot">${esc(r.name.slice(0, 1))}</span>`}
        <span class="wr-body">
          <b>${esc(r.name)}</b>
          ${r.url ? `<a href="${safeHref(r.url)}" target="_blank" rel="noopener">${esc(prettyUrl(r.url).split('/')[0])} ↗</a>` : `<small>${r.ingredients.length} ingredients</small>`}
        </span>
        <button class="wr-x" data-remove="${r.id}" aria-label="Remove ${esc(r.name)} from this week">×</button>
      </li>`).join('');
  }

  function renderList() {
    const w = week();
    const ul = $('#items');
    const todo = w.items.filter((i) => !i.checked);
    const done = w.items.filter((i) => i.checked);
    const row = (i) => {
      const qty = amountText(i);
      const srcs = sourceNames(i);
      return `<li class="item${i.checked ? ' checked' : ''}" data-id="${i.id}">
        <span class="box">${i.checked ? '✓' : ''}</span>
        <span class="body">
          <span class="name">${qty ? `<span class="qty">${esc(qty)}</span>` : ''}${esc(i.name)}</span>
          ${srcs.length ? `<span class="src">${esc(srcs.join(' · '))}</span>` : ''}
        </span>
        ${i.checked ? '' : `<button class="aisle-btn" data-aisle="${i.id}" aria-label="Change aisle">⇅</button>`}
        <button class="del" data-del="${i.id}" aria-label="Remove">×</button>
      </li>`;
    };
    // Group by aisle: store order first, then any custom headings in first-seen order.
    const present = [...new Set(todo.map((i) => i.section || 'Other'))];
    const order = [...AISLES.filter((a) => present.includes(a) && a !== 'Other'),
      ...present.filter((s) => !AISLES.includes(s)), ...(present.includes('Other') ? ['Other'] : [])];
    ul.innerHTML = order.map((s) => `<li class="section-label">${esc(s)}</li>` +
      todo.filter((i) => (i.section || 'Other') === s).map(row).join('')).join('') +
      (done.length ? `<li class="group-label">In cart (${done.length})</li>` + done.map(row).join('') : '');

    const total = w.items.length;
    $('#list-empty').style.display = total ? 'none' : '';
    $('#list-actions').style.display = total ? '' : 'none';
    $('#list-summary').textContent = total ? `${todo.length} to get · ${done.length} in cart` : '';
    renderHeader();
  }

  function timesCooked(id) { return state.weeks.filter((w) => w.recipeIds.includes(id)).length; }
  function lastCooked(id) {
    const ws = state.weeks.filter((w) => w.recipeIds.includes(id)).map((w) => w.start).sort();
    return ws.length ? ws[ws.length - 1] : '';
  }
  function matches(r, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.toLowerCase().includes(q)) || (r.url || '').toLowerCase().includes(q);
  }
  const bookOrder = () => [...state.recipes].sort((a, b) =>
    (lastCooked(b.id) || '').localeCompare(lastCooked(a.id) || '') || (b.created || 0) - (a.created || 0));

  function renderBook() {
    const q = $('#book-search').value.trim();
    const inWeek = new Set(week().recipeIds);
    const list = bookOrder().filter((r) => matches(r, q));
    $('#recipes').innerHTML = list.map((r) => {
      const n = timesCooked(r.id), last = lastCooked(r.id);
      return `
      <li class="recipe" data-id="${r.id}">
        ${r.image ? `<img class="recipe-img" src="${esc(r.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
        <h3>${esc(r.name)}</h3>
        ${r.url ? `<a href="${safeHref(r.url)}" target="_blank" rel="noopener">${esc(prettyUrl(r.url))}</a>` : ''}
        <div class="meta">${r.ingredients.length} ingredient${r.ingredients.length === 1 ? '' : 's'}${n ? ` · made ${n}× · last ${shortDate(last)}` : ''}</div>
        <ul class="ing">${r.ingredients.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <div class="actions">
          ${inWeek.has(r.id)
            ? `<button class="btn small in-week" data-act="unweek">✓ In this week</button>`
            : `<button class="btn small" data-act="add">Add to week</button>`}
          <button class="btn small ghost" data-act="toggle">Show</button>
          <button class="btn small ghost" data-act="edit">Edit</button>
          <button class="btn small ghost danger" data-act="delete">Delete</button>
        </div>
      </li>`;
    }).join('');
    $('#recipes-empty').style.display = state.recipes.length ? 'none' : '';
    $('#relay').value = state.relay || '';
  }

  function renderWeeks() {
    const sorted = [...state.weeks].sort((a, b) => b.start.localeCompare(a.start));
    $('#weeks').innerHTML = sorted.map((w) => {
      const done = w.items.filter((i) => i.checked).length;
      const names = w.recipeIds.map(recipeById).filter(Boolean).map((r) => r.name);
      const current = w.id === state.currentWeekId;
      return `<li class="wk${current ? ' current' : ''}" data-id="${w.id}">
        <div class="wk-date"><small>Week of</small>${esc(shortDate(w.start))}</div>
        <div class="wk-body">
          ${current ? '<span class="wk-tag">Open</span>' : ''}
          <b>${w.recipeIds.length} recipe${w.recipeIds.length === 1 ? '' : 's'} · ${done}/${w.items.length} items</b>
          ${names.length ? `<span>${esc(names.join(' · '))}</span>` : '<span>No recipes</span>'}
        </div>
        ${state.weeks.length > 1 ? `<button class="wk-x" data-delweek="${w.id}" aria-label="Delete week">×</button>` : ''}
      </li>`;
    }).join('');
  }

  function render() { renderWeekRecipes(); renderList(); renderBook(); renderWeeks(); renderHeader(); }

  /* ---------- toast with undo ---------- */
  let toastTimer;
  function toast(msg, undo, ms = 3500, label = 'Undo') {
    const t = $('#toast');
    t.innerHTML = esc(msg) + (undo ? ` <button>${esc(label)}</button>` : '');
    if (undo) t.querySelector('button').onclick = () => { undo(); t.classList.remove('show'); };
    t.classList.add('show');
    clearTimeout(toastTimer);
    if (ms) toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }
  const snapshot = () => JSON.stringify(state);
  function restore(snap) { state = JSON.parse(snap); save(); render(); }
  function commit() { save(); render(); }

  /* =====================================================================
     Events: tabs
     ===================================================================== */
  function show(v) {
    view = v;
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
    document.querySelectorAll('.view').forEach((s) => s.classList.toggle('active', s.id === 'view-' + v));
    render();
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab').forEach((btn) => btn.addEventListener('click', () => show(btn.dataset.view)));

  /* =====================================================================
     Events: week recipes
     ===================================================================== */
  const failedQueue = [];

  $('#link-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#link-input');
    const urls = extractUrls(input.value);
    if (!urls.length) { toast('Paste a link that starts with https://'); return; }
    const go = $('#link-go');
    go.disabled = true; go.classList.add('busy');
    const snap = snapshot();
    const added = [];
    for (const [n, url] of urls.entries()) {
      toast(urls.length > 1 ? `Reading recipe ${n + 1} of ${urls.length}…` : 'Reading recipe…', null, 0);
      let recipe = state.recipes.find((r) => sameUrl(r.url, url));
      if (!recipe) {
        const got = await fetchRecipe(url);
        if (!got) { failedQueue.push(url); continue; }
        recipe = { id: uid(), name: got.name, url, image: got.image, ingredients: got.ingredients, created: Date.now() };
        state.recipes.push(recipe);
      }
      if (addRecipeToWeek(recipe)) added.push(recipe);
    }
    go.disabled = false; go.classList.remove('busy');
    input.value = '';
    commit();
    if (added.length) {
      const count = added.reduce((s, r) => s + r.ingredients.length, 0);
      toast(added.length === 1 ? `Added ${added[0].name} · ${count} items` : `Added ${added.length} recipes · ${count} items`, () => restore(snap), 5000);
    } else if (!failedQueue.length) {
      toast('Already in this week');
    } else {
      $('#toast').classList.remove('show');
    }
    openNextFailed();
  });

  // Something shared to us as text: the Share shortcut's clipboard (link on the first line,
  // then the page), or a whole recipe page someone copied. Returns true when handled.
  async function importShared(text) {
    // Link on the first line (older shortcut), else the page's own canonical link,
    // else (plain text only) the first link in it. Never guess from inside HTML.
    const firstLine = extractUrls(text.split('\n')[0] || '')[0] || '';
    const isHtml = /<(html|head|body|script)\b/i.test(text);
    let got = parseShared(text, firstLine);
    const url = firstLine || (got && got.url) || (!isHtml && extractUrls(text)[0]) || '';
    if (!got) {
      if (url) { $('#link-input').value = url; $('#link-form').requestSubmit(); return true; }
      return false;
    }
    const snap = snapshot();
    let recipe = url && state.recipes.find((r) => sameUrl(r.url, url));
    if (!recipe) {
      recipe = { id: uid(), name: got.name, url, image: got.image, ingredients: got.ingredients, created: Date.now() };
      state.recipes.push(recipe);
    }
    const added = addRecipeToWeek(recipe);
    commit();
    if (view !== 'week') show('week');
    toast(added ? `Added ${recipe.name} · ${recipe.ingredients.length} items` : `${recipe.name} is already this week`, added ? () => restore(snap) : null, 5000);
    return true;
  }

  $('#paste-shared').addEventListener('click', async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch (_) { /* permission refused */ }
    if (!text.trim()) {
      $('#link-input').focus();
      toast('Long-press the box above and tap Paste', null, 5000);
      return;
    }
    if (!(await importShared(text))) toast("Didn't find a recipe on the clipboard", null, 5000);
  });

  // Pasting a whole page (not just links) into the link box imports it straight away.
  $('#link-input').addEventListener('paste', async (e) => {
    const text = (e.clipboardData || window.clipboardData).getData('text');
    if (!/\n/.test(text.trim()) || text.length < 200) return; // just link(s): normal behavior
    e.preventDefault();
    if (!(await importShared(text))) toast("Didn't find a recipe in what you pasted", null, 5000);
  });

  const shortcutDialog = $('#shortcut-dialog');
  document.querySelectorAll('[data-open-shortcut]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); shortcutDialog.showModal(); }));
  $('#shortcut-close').addEventListener('click', () => shortcutDialog.close());

  // A page we couldn't read opens the editor with the link filled in.
  function failMsg(url) {
    return `<b>${esc(prettyUrl(url).split('/')[0])} didn't let us read it automatically.</b> ` +
      `<a href="${safeHref(url)}" target="_blank" rel="noopener">Open the recipe ↗</a>, select all and copy, ` +
      `then paste into Ingredients. The ingredients get picked out for you. ` +
      `<a href="#" data-open-shortcut-inline>Tip: the Share button does this in one tap.</a>`;
  }

  function openNextFailed() {
    const url = failedQueue.shift();
    if (!url) return;
    openEditor(null, { url, name: nameFromUrl(url), msg: failMsg(url), addToWeek: true });
  }

  $('#week-recipes').addEventListener('click', (e) => {
    const x = e.target.closest('[data-remove]');
    if (!x) return;
    const r = recipeById(x.dataset.remove);
    const snap = snapshot();
    removeRecipeFromWeek(r.id);
    commit();
    toast(`Removed ${r.name} and its items`, () => restore(snap));
  });

  $('#type-recipe').addEventListener('click', () => openEditor(null, { addToWeek: true }));

  /* ---------- pick from recipe book ---------- */
  const pickDialog = $('#pick-dialog');
  function renderPick() {
    const q = $('#pick-search').value.trim();
    const inWeek = new Set(week().recipeIds);
    const list = bookOrder().filter((r) => matches(r, q));
    $('#pick-list').innerHTML = list.map((r) => {
      const last = lastCooked(r.id);
      return `<li class="pick${inWeek.has(r.id) ? ' on' : ''}" data-id="${r.id}">
        <span class="box">${inWeek.has(r.id) ? '✓' : ''}</span>
        <span class="body"><b>${esc(r.name)}</b><small>${r.ingredients.length} ingredients${last ? ` · last ${shortDate(last)}` : ''}</small></span>
      </li>`;
    }).join('');
    $('#pick-empty').hidden = state.recipes.length > 0;
  }
  $('#pick-from-book').addEventListener('click', () => { $('#pick-search').value = ''; renderPick(); pickDialog.showModal(); });
  $('#pick-search').addEventListener('input', renderPick);
  $('#pick-list').addEventListener('click', (e) => {
    const li = e.target.closest('.pick');
    if (!li) return;
    const r = recipeById(li.dataset.id);
    if (week().recipeIds.includes(r.id)) removeRecipeFromWeek(r.id); else addRecipeToWeek(r);
    commit(); renderPick();
  });

  /* =====================================================================
     Events: shopping list
     ===================================================================== */
  // Headings ("Produce:", or an un-bulleted ALL-CAPS line in a bulleted list) become
  // aisle sections instead of items.
  const BULLET_RE = /^\s*(?:[-*•·▢□☐◦‣]|\d+[.)]\s|\[[ xX]?\])/;
  function splitBulk(text) {
    const raw = text.split(/\r?\n/).filter((l) => l.trim());
    const bulleted = raw.some((l) => BULLET_RE.test(l));
    const isHeading = (l) => /:\s*$/.test(l) ||
      (bulleted && !BULLET_RE.test(l) && /[A-Z]{3}/.test(l) && l === l.toUpperCase());

    if (raw.length === 1 && !isHeading(raw[0])) {
      // "bread, butter, jam" splits; "2 cloves garlic, minced" (starts with an amount) doesn't.
      const one = cleanLine(raw[0]);
      const parts = QTY_RE.test(one) ? one.split(';') : one.split(/[,;](?![^()]*\))/);
      return parts.map(cleanLine).filter(Boolean).map((t) => ({ text: t, section: '' }));
    }
    const out = [];
    let section = '';
    for (const l of raw) {
      if (isHeading(l)) { section = canonicalSection(cleanLine(l).replace(/:\s*$/, '')); continue; }
      for (const t of l.split(';').map(cleanLine).filter(Boolean)) out.push({ text: t, section });
    }
    return out;
  }

  function addMany(entries) {
    if (!entries.length) return;
    const snap = snapshot();
    const items = entries.map((e) => addToList(e.text, null, e.section)).filter(Boolean);
    commit();
    if (entries.length > 1) toast(`Added ${entries.length} items`, () => restore(snap));
    else if (items[0]) toast(`${items[0].name} → ${items[0].section}`, () => openAisle(items[0].id), 5000, 'Change');
  }

  $('#quick-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#quick-input');
    addMany(splitBulk(input.value));
    input.value = '';
  });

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
    const w = week();
    const aisleBtn = e.target.closest('[data-aisle]');
    if (aisleBtn) { openAisle(aisleBtn.dataset.aisle); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      const snap = snapshot();
      w.items = w.items.filter((i) => i.id !== del.dataset.del);
      commit();
      toast('Item removed', () => restore(snap));
      return;
    }
    const li = e.target.closest('.item');
    if (!li) return;
    const item = w.items.find((i) => i.id === li.dataset.id);
    item.checked = !item.checked;
    if (navigator.vibrate) navigator.vibrate(10);
    save(); renderList();
  });

  /* ---------- move an item to another aisle (and remember it) ---------- */
  const aisleDialog = $('#aisle-dialog');
  let aisleItemId = null;
  function knownAisles() {
    const custom = new Set();
    state.weeks.forEach((w) => w.items.forEach((i) => i.section && !AISLES.includes(i.section) && custom.add(i.section)));
    Object.values(state.aisleMemory || {}).forEach((s) => !AISLES.includes(s) && custom.add(s));
    return [...AISLES.filter((a) => a !== 'Other'), ...custom, 'Other'];
  }
  function openAisle(id) {
    const item = week().items.find((i) => i.id === id);
    if (!item) return;
    aisleItemId = id;
    $('#aisle-item').textContent = item.name;
    $('#aisle-name').textContent = item.name;
    $('#aisle-remember').checked = true;
    $('#aisle-new').value = '';
    $('#aisle-options').innerHTML = knownAisles().map((a) =>
      `<button type="button" class="aisle-opt${a === (item.section || 'Other') ? ' on' : ''}" data-pick="${esc(a)}">${esc(a)}</button>`).join('');
    aisleDialog.showModal();
  }
  function moveTo(section) {
    section = section.trim().replace(/\s+/g, ' ');
    if (!section) return;
    const item = week().items.find((i) => i.id === aisleItemId);
    if (!item) return;
    const canonical = AISLES.find((a) => a.toLowerCase() === section.toLowerCase()) || section;
    item.section = canonical;
    if ($('#aisle-remember').checked) {
      state.aisleMemory = { ...(state.aisleMemory || {}), [item.key]: canonical };
      // same ingredient elsewhere in this week follows along
      week().items.forEach((i) => { if (i.key === item.key && !i.checked) i.section = canonical; });
    }
    commit();
    aisleDialog.close();
    toast(`${item.name} → ${canonical}${$('#aisle-remember').checked ? ' (remembered)' : ''}`);
  }
  $('#aisle-options').addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) moveTo(b.dataset.pick); });
  $('#aisle-new-go').addEventListener('click', () => moveTo($('#aisle-new').value));
  $('#aisle-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); moveTo(e.target.value); } });

  $('#forget-aisles').addEventListener('click', () => {
    const n = Object.keys(state.aisleMemory || {}).length;
    if (!n) return toast('No aisle choices saved yet');
    const snap = snapshot();
    state.aisleMemory = {};
    save();
    toast(`Forgot ${n} aisle choice${n === 1 ? '' : 's'}`, () => restore(snap));
  });

  $('#clear-checked').addEventListener('click', () => {
    const w = week();
    const n = w.items.filter((i) => i.checked).length;
    if (!n) return toast('Nothing checked yet');
    const snap = snapshot();
    w.items = w.items.filter((i) => !i.checked);
    commit();
    toast(`Cleared ${n} item${n === 1 ? '' : 's'}`, () => restore(snap));
  });

  $('#clear-all').addEventListener('click', () => {
    const w = week();
    if (!w.items.length) return;
    const snap = snapshot();
    w.items = [];
    commit();
    toast('List cleared', () => restore(snap));
  });

  /* =====================================================================
     Events: recipe editor
     ===================================================================== */
  const dialog = $('#recipe-dialog');
  let editingId = null;

  function openEditor(recipe, { url = '', name = '', msg = '', addToWeek = false } = {}) {
    editingId = recipe ? recipe.id : null;
    $('#recipe-dialog-title').textContent = recipe ? 'Edit recipe' : 'New recipe';
    $('#r-name').value = recipe ? recipe.name : name;
    $('#r-url').value = recipe ? recipe.url || '' : url;
    $('#r-ingredients').value = recipe ? recipe.ingredients.join('\n') : '';
    $('#r-add').checked = recipe ? week().recipeIds.includes(recipe.id) : addToWeek;
    $('#recipe-msg').hidden = !msg;
    $('#recipe-msg').innerHTML = msg; // msg is built from escaped parts
    $('#recipe-msg').querySelector('[data-open-shortcut-inline]')?.addEventListener('click', (e) => {
      e.preventDefault(); dialog.close(); shortcutDialog.showModal();
    });
    dialog.dataset.image = recipe ? recipe.image || '' : '';
    dialog.showModal();
  }

  $('#new-recipe').addEventListener('click', () => openEditor(null, { addToWeek: false }));
  $('#r-cancel').addEventListener('click', () => { dialog.close(); openNextFailed(); });

  $('#r-fetch').addEventListener('click', async () => {
    const url = normalizeUrl($('#r-url').value);
    if (!url) return;
    const btn = $('#r-fetch');
    btn.disabled = true; btn.textContent = '…';
    const got = await fetchRecipe(url);
    btn.disabled = false; btn.textContent = 'Fetch';
    const msg = $('#recipe-msg');
    msg.hidden = false;
    if (!got) {
      msg.innerHTML = failMsg(url);
      if (!$('#r-name').value.trim()) $('#r-name').value = nameFromUrl(url);
      return;
    }
    if (!$('#r-name').value.trim()) $('#r-name').value = got.name;
    $('#r-ingredients').value = got.ingredients.join('\n');
    dialog.dataset.image = got.image;
    msg.textContent = `Found ${got.ingredients.length} ingredients.`;
  });

  $('#r-ingredients').addEventListener('paste', (e) => {
    const text = (e.clipboardData || window.clipboardData).getData('text');
    const found = extractIngredients(text);
    if (!found) return; // ordinary paste
    e.preventDefault();
    $('#r-ingredients').value = found.join('\n');
    const msg = $('#recipe-msg');
    msg.hidden = false;
    msg.textContent = `Picked out ${found.length} ingredients from the page. Check them, then Save.`;
  });

  $('#recipe-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#r-name').value.trim();
    if (!name) return;
    const url = normalizeUrl($('#r-url').value);
    const ingredients = $('#r-ingredients').value.split('\n').map(cleanLine).filter(Boolean);
    const image = dialog.dataset.image || '';
    const wantInWeek = $('#r-add').checked;

    let recipe = editingId && recipeById(editingId);
    if (recipe) {
      const wasInWeek = week().recipeIds.includes(recipe.id);
      if (wasInWeek) removeRecipeFromWeek(recipe.id); // re-add below with the edited ingredients
      Object.assign(recipe, { name, url, ingredients, image });
      if (wasInWeek && wantInWeek) addRecipeToWeek(recipe);
    } else {
      recipe = { id: uid(), name, url, ingredients, image, created: Date.now() };
      state.recipes.push(recipe);
    }
    if (wantInWeek && !week().recipeIds.includes(recipe.id)) {
      addRecipeToWeek(recipe);
      toast(`Added ${recipe.name} · ${ingredients.length} items`);
    }
    commit();
    dialog.close();
    openNextFailed();
  });

  /* ---------- recipe book ---------- */
  $('#book-search').addEventListener('input', renderBook);

  $('#recipes').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const li = btn.closest('.recipe');
    const recipe = recipeById(li.dataset.id);
    switch (btn.dataset.act) {
      case 'add': {
        const snap = snapshot();
        addRecipeToWeek(recipe);
        commit();
        toast(`Added to week of ${shortDate(week().start)}`, () => restore(snap));
        break;
      }
      case 'unweek': {
        const snap = snapshot();
        removeRecipeFromWeek(recipe.id);
        commit();
        toast('Removed from this week', () => restore(snap));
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
        removeRecipeFromWeek(recipe.id); // past weeks keep their lists as they were
        state.weeks.forEach((w) => { w.recipeIds = w.recipeIds.filter((id) => id !== recipe.id); });
        state.recipes = state.recipes.filter((r) => r.id !== recipe.id);
        commit();
        toast('Recipe deleted', () => restore(snap));
        break;
      }
    }
  });

  /* =====================================================================
     Events: weeks
     ===================================================================== */
  const weekDialog = $('#week-dialog');
  function suggestedSunday() {
    let d = sundayOnOrAfter(today());
    const taken = new Set(state.weeks.map((w) => w.start));
    while (taken.has(ymd(d))) d = addDays(d, 7);
    return ymd(d);
  }
  $('#new-week').addEventListener('click', () => {
    $('#w-date').value = suggestedSunday();
    const left = week().items.filter((i) => !i.checked).length;
    $('#w-carry-n').textContent = left;
    $('#w-carry').checked = false;
    $('#w-carry-row').hidden = !left;
    weekDialog.showModal();
  });
  $('#w-cancel').addEventListener('click', () => weekDialog.close());
  $('#week-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const start = $('#w-date').value;
    if (!start) return;
    const existing = state.weeks.find((w) => w.start === start);
    const prev = week();
    let w = existing;
    if (!w) {
      w = blankWeek(start);
      if ($('#w-carry').checked) {
        w.items = prev.items.filter((i) => !i.checked).map((i) => ({
          ...i, id: uid(), parts: i.parts.map((p) => ({ ...p, src: null, srcName: p.srcName || '' })),
        }));
      }
      state.weeks.push(w);
    }
    state.currentWeekId = w.id;
    save();
    weekDialog.close();
    show('week');
    toast(existing ? `Opened week of ${shortDate(start)}` : `New week · ${shortDate(start)}`);
  });

  $('#weeks').addEventListener('click', (e) => {
    const x = e.target.closest('[data-delweek]');
    if (x) {
      const snap = snapshot();
      state.weeks = state.weeks.filter((w) => w.id !== x.dataset.delweek);
      if (!state.weeks.some((w) => w.id === state.currentWeekId)) {
        state.currentWeekId = [...state.weeks].sort((a, b) => b.start.localeCompare(a.start))[0].id;
      }
      commit();
      toast('Week deleted', () => restore(snap));
      return;
    }
    const li = e.target.closest('.wk');
    if (!li) return;
    state.currentWeekId = li.dataset.id;
    save();
    show('week');
  });

  /* =====================================================================
     Settings & backup
     ===================================================================== */
  $('#relay').addEventListener('change', (e) => { state.relay = e.target.value.trim(); save(); toast(state.relay ? 'Link helper saved' : 'Link helper cleared'); });

  $('#export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `grocery-list-${ymd(new Date())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.weeks) || !data.weeks.length || !Array.isArray(data.recipes)) throw new Error('bad file');
      const snap = snapshot();
      state = data; commit();
      toast('Imported', () => restore(snap));
    } catch (_) {
      toast('That file could not be imported');
    }
    e.target.value = '';
  });

  // Recipe photos that fail to load: letter tile on the week card, nothing in the book.
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.classList.contains('recipe-img')) { img.remove(); return; }
    if (img.dataset.letter != null) {
      const dot = document.createElement('span');
      dot.className = 'wr-dot'; dot.textContent = img.dataset.letter;
      img.replaceWith(dot);
    }
  }, true);

  // sync across browser tabs
  window.addEventListener('storage', (e) => { if (e.key === STORE_KEY) { state = load(); render(); } });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  state = load();
  save();
  render();

  // exposed for testing in the console
  window.__grocery = { parseIngredient, keyFor, categorize, splitBulk, parseRecipeHtml, parseShared, extractUrls, extractIngredients, nameFromUrl };
})();
