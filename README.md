# Grocery List

A mobile-first grocery list organized by week. Paste the links to this week's recipes and it
pulls out every ingredient, merges them into one list sorted by aisle, and saves the recipes
to your recipe book for next time.

Live at **https://tastaub.github.io/grocery-list/** — add it to your phone's home screen.

## How it works

**List tab — this week**
- **Paste recipe links** (one or several at once). The app reads each recipe's ingredients,
  adds them to the list, and saves the recipe in your book. If a site can't be read, the recipe
  form opens with the link filled in so you can paste the ingredients.
- **From recipe book** — tick old favorites to add them to the week.
- **Type one in** — add a recipe by hand.
- Removing a recipe (×) takes its ingredients back off the list.
- The list merges duplicates (`1 cup` + `½ cup` milk → `1½ cups`), drops cooking notes
  ("limes, cut into wedges" → "limes"), shows which recipes need each item, and groups
  everything by aisle: Produce, Meat & Seafood, Dairy & Eggs, Bakery, Pasta & Grains,
  Canned & Jarred, Pantry, Frozen, Beverages, Snacks, Household.
- **Fix an aisle with ⇅** on any item (or *Change* right after you type one in). Pick an aisle or
  make your own (e.g. "Costco"). The app remembers it — that ingredient goes there from now on,
  and similar ones follow ("extra-firm tofu" → "silken tofu" too). *Forget aisle choices* is in
  Book → Settings & backup.
- Tap to check items off; they drop into "In cart". Every delete has Undo.
- **Quick add** / **Paste a whole list** for extra items. Pasted lists keep their headings
  (`PRODUCE`, `Dairy:`) and read amounts like `Lemons (3)` or `Cream cheese (8 oz block)`.

**Weeks tab**
- Each week is named for its shopping Sunday and keeps its own recipes and list.
- **Start new week** picks the next free Sunday and starts empty. Optionally bring over
  anything you didn't get. Older weeks stay saved — tap one to reopen it.

**Book tab**
- Every recipe you've used, most recent first, with how often you've made it.
  Search by name or ingredient, add to this week, edit, or delete.
- **Settings & backup**: export/import everything as a JSON file, and set an optional link helper.

Data lives in your phone's browser (localStorage), so use Export to back it up or move phones.

## Recipe links

Recipe sites publish their ingredients in a standard format (schema.org JSON-LD), which the app
reads. Browsers don't let a web page read other websites directly, so the app tries the site
itself, then your own relay if you set one, then a few free public relays (corsproxy.io,
allorigins.win, codetabs.com). Those public relays see which recipe pages you open.

As a last resort it uses r.jina.ai, which opens the page in a real browser and returns its text.

### Share button (iPhone) — best for NYT Cooking and other sites that block us
There's no "Grocery List" app inside Shortcuts — you build a 2-action shortcut (Get Contents of URL →
Copy to Clipboard) and it shows up in the Share menu under its name. It puts **Add to Grocery List** in the Share menu of Safari, NYT Cooking, etc.
Your phone fetches the recipe itself, copies it, and you tap **Paste shared recipe** in the app.
Setup steps are in the app: List tab → *Set up the Share button on iPhone*. (It goes through the
clipboard because home-screen web apps keep their data separate from Safari.)

You can also copy a whole recipe page yourself and paste it into the link box.

Some sites (NYT Cooking, for one) block these fetches. When that happens the recipe form opens
with the name filled in from the link and an **Open the recipe** button: on the recipe page,
select all and copy, then paste into Ingredients — the app keeps just the ingredients section.

If the public relays are ever unreliable, run your own relay for free:
1. Create a Cloudflare account → **Workers & Pages → Create → Worker**.
2. Replace the code with [`relay/worker.js`](relay/worker.js) and deploy.
3. In the app: **Book → Settings & backup → Recipe link helper**, enter
   `https://<your-worker>.workers.dev/?url=`

## Host on GitHub Pages

**Settings → Pages → Deploy from a branch → `main` / `(root)` → Save.**
No build step — just static files.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```
