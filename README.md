# Grocery List

A mobile-first grocery list that builds itself from your recipes.

- **Recipes** – save a recipe name, a link to the original, and its ingredients (paste them one per line).
- **Build a list** – tap *Add to list* on any recipe. Matching ingredients are merged
  (e.g. `1 cup milk` + `½ cup milk` → `1½ cup milk`) and each item shows which recipe it came from.
- **Shop** – tap an item to check it off; checked items drop to an "In cart" section.
  *Clear checked* removes them. Every delete has an Undo.
- **Quick add** – type one-off items at the top of the list.
- **Bulk add** – tap *Paste a whole list* (or paste several lines into the quick-add box) to add
  many items at once. One per line, or comma-separated on a single line. Bullets, `[ ]` checkboxes
  are cleaned up, and duplicates merge. Headings (`Produce:` or an ALL-CAPS line like `DAIRY`)
  become aisle sections on the list, and amounts written after the name — `Lemons (3)`,
  `Cream cheese (8 oz block)` — are read as quantities.
- **Works offline** and can be added to your phone's home screen.
- **Backup** – data lives in your browser (localStorage). Use *Recipes → Backup & restore* to export/import JSON.

No build step, no dependencies — just static files.

## Host on GitHub Pages

1. Push this repo to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
4. After a minute the site is live at `https://<your-username>.github.io/grocery-list/`.
5. On your phone, open that URL and use **Share → Add to Home Screen** (iOS) or **⋮ → Add to Home screen** (Android).

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```
