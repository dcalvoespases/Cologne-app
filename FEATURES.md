# Features

What the app does today, screen by screen, and the decisions behind it. The numbers match the feature list in the original brief.

## The look

**A painted shop cabinet.** Each screen is a piece of furniture painted in the colour of the season: deep green in winter, sage in spring, gold in summer, wine red in autumn. Information about a cologne is on white blocks, with its smells as coloured squares with drawings. The font is Familjen Grotesk, and boxes, magazines and bottles are printed in their own letters. There is no dark mode yet.

**14. Seasonal color.** The season comes from the date, and every shelf, niche, rack and the bottom bar take its colour. In Settings you can follow the year or keep one season, and say which hemisphere you live in.

**Simple and Expert.** A switch on every cologne page (also in Settings) decides how much you see, and the app remembers it. It starts in **Simple**, in everyday words. **Expert** adds the notes in three groups (Opening, Heart, Base), scores out of 5, strength, perfumer, year, sizes, every clone and the gaps in your collection.

**Moving around.** The bottom bar is five small boxes on a shelf, each with a drawing and its name; the box of the screen you are on opens and its bottle pops up in the same colour. Boxes, magazines and covers open with a short movement; "Reduce motion" turns it off.

**Pictures.** Bottles of your own are drawn in 3D on your phone, beside their box. Elsewhere you see the shop's photo, and a drawn bottle in the colour of its smell when there is none.

## On your phone and your computer

Cologne is a website that installs like an app: its own icon, full screen, no store. The icon is a bottle with one band per season.

- **One collection on every device.** Each device keeps its own copy and sends it to your server, which joins them. For each cologne the latest change wins, removals included. If a browser clears its data, the collection comes back the next time you open the app. Settings (language, color, detail) stay separate on each device.
- **Without a connection** the installed app still opens and shows your collection. What you change is sent when it can reach the server again: at the next change, when the connection returns, or when you come back to the app. Search, suggestions and photos need the server.
- **Updates arrive by themselves** the next time you open it.
- The server belongs to one person: it has no accounts, so everybody who can open it shares the same collection. It turns away requests coming from other websites, answers only at names that can only be its own (this computer, an address, the home network, Tailscale, or the names in `ALLOWED_HOSTS`) and limits how big a request can be.

The same code still builds native Android and iPhone apps.

## Screens

### 1. Today (home feed)

- A niche of the shelf with today's bottle beside its box. At night a lamp is on. **Today / Tonight** follows the clock (evening from 18:00 to 05:00).
- One sentence says why this one, from the season, the hour and what you wore yesterday.
- Below it, what it smells like and **Wear it today**, with **Undo**.
- Up to three more of yours on the shelf under it, then good picks for the season.

### 2. Identify (camera)

1. Take a photo or pick one from the gallery.
2. The app shrinks it and sends it to the server.
3. The server looks at two things. It **reads the label** (PaddleOCR, made for text in photos) and it **compares how the bottle looks** with the pictures of the catalog (SigLIP). Both are free, open source and run on your own server, so photos go nowhere else.
4. The two are combined: a bottle with hardly any text, like Invictus, is found by its shape, and two similar bottles are told apart by their label. Typos, words read together and short forms like YSL, JPG or MFK are understood.
5. If the first look isn't enough, it looks closer at the middle of the photo and then tries it turned on its side.
6. Sure of the match: it opens the cologne page. Not sure: "Is it one of these?" with the closest candidates. Nothing found: it offers a search with the words it read already filled in. An error offers Try again with the same photo.

The screen is an empty place on the shelf: tap the camera in it, and your photo appears there while it looks. If the bottle isn't found you can add it yourself with its name, shape, colour and photo, and say if it is a copy; the server then looks for its brand and smell.

Measured on 51 real photos taken by shoppers (Open Beauty Facts) against the whole catalog: the right cologne came first in 49 and was among the choices in 50; 44 opened directly, none of them wrong. The matching was tuned on those same photos, so expect somewhat less on new ones.

Known limits: only colognes in the catalog can be recognized, and those without a picture only by their label. Two versions whose labels say the same (Cool Water for men and for women) can be confused. When the label's house can't be read and several houses sell that name ("Legend"), it asks instead of guessing. Houses that sell hundreds of versions in one same bottle (divain, for example) are recognized by the number or name on it, not by its shape.

### 3. Search

Results appear as you type, and the last ones stay on screen until the new ones arrive. It tolerates typos and missing accents ("sauvge", "egoiste"). It searches names, brands and notes, although the field only mentions the first two to keep it simple. Below, "Not in the catalog yet" lists matches from the Scento database; tapping one adds it to the catalog and opens it. That is how the catalog grows.

### 4. Cologne page

Shown only when the data exists (empty fields are hidden):

At the top, the bottle (beside its box when it is yours) on a shelf; under it, the cologne's own carton in its colour, read from front to back.

Simple shows:

- Brand, name, what it smells like, the seasons and time of day, and the approximate price.
- **I own it** and **Save**. Removing one of yours, from the menu at the top, can be undone.
- For cheaper versions: which original it copies and how much less it costs.
- How long it lasts and how far others notice it, when known; the same smell for less; similar colognes.

Expert adds to that:

- Longevity and projection out of 5, all its seasons and occasions, bottle sizes, strength, main accords, perfumer and year.
- How it changes on you: opening, heart and base notes, in three still groups with their times, with who lists them: Scento, the brand itself, or entered by hand. Colognes without a published pyramid don't show it.
- Scento's description, every cheaper version, and which notes similar ones share.
- When a house copies known perfumes but doesn't say which one this follows, the page says so.

### 5. Saved, and 6. My shelf

Your collection is a 3D shelf of boxes: tap one and it opens and the bottle comes out with its facts. A switch turns it into a **row** of bottles, and the first ones fly from their boxes into place. A list of the same bottles serves keyboards and screen readers. **Saved** holds the ones you like; a saved one can be marked as planned to buy. Both work offline and are the same on every device through your own server.

For colognes you own: your rating and "wore it today" with a count and last date. Expert adds compliments, bottle size, price paid and a note. **Your taste** says what you go for and which season you have nothing for.

### 7. Similar colognes

Similarity compares accords and notes, with base notes weighing more than top notes because they are what stays on skin. Each result says which notes it shares, and colognes whose notes are listed rank above those we only know the accords of.

### 8. Clones

Clones are part of the catalog: 4,491, of which 823 are linked to the original they copy. The rest come from houses that only make their own versions of known perfumes; they are never recommended as originals. The original's page lists its clones with the saving; the clone's page links back. The filters separate originals from cheaper versions. The app calls them "cheaper versions" and explains once that fans call them clones; it links only to inspired-by alternatives, never to counterfeits that copy a brand's packaging.

### 9. Where to buy

Each cologne links to a search for it at Notino, Douglas, Amazon and Google Shopping. No payments in the app. The store list is a small file (`backend/catalog/stores.json`) you can edit. There is no free source of live prices, so prices are approximate retail prices from the catalog.

### 10. News

A magazine rack with three tabs: **Newest** (arrivals in the brands' own shops, each a magazine with its date), **Popular** (the best-known colognes) and **Reading** (articles from the Scento journal, as papers). A magazine or paper opens its cover to show what is inside.

### 11. Seasonal recommendations

1. The season comes from the date (and hemisphere).
2. Your taste is built from the accords and notes of what you own (full weight) and saved (a bit less).
3. Every cologne you don't have is scored: 65 % taste match, 35 % how well it suits the season, plus a head start for well-known ones.
4. Each pick says which of your colognes it is close to.

With an empty collection it suggests the best seasonal colognes.

### 12. Browse with filters

It asks "What do you like to smell?" with a pile of six printed boxes, one per family. Tap one: its lid lifts and you see what is inside. Behind one Filters button are the rest, which you can combine: season, occasion, price ceiling, original or cheaper version, brand and note (type to find one in the list), and four orders, most popular first. What you choose appears above the list, and a tap removes it. Results load 20 at a time as you scroll; the app never downloads the whole catalog.

### 13. The database

**What I looked for first.** There is no free public dataset that covers every perfume ever sold, and the biggest ones can't be used:

| Source | Result |
|---|---|
| Fragrantica | No official API and protected against scraping. Used only as the reference experience. |
| Parfumo (Kaggle / TidyTuesday dataset) | 59,000 perfumes, but removed in 2026 at Parfumo's request. Not used, nor copies of it. |
| FragDB on Hugging Face | Only a 10-row free sample, non-commercial licence; the full data is paid. |
| Aromatheca | Open licence, but still an early prototype with little data. |
| **Scento Perfume API** | Free, no key, about 1,400 perfumes with verified note pyramids, family, seasons and day or evening. Its terms allow apps that read from it, ask for caching and polite request rates, and forbid copying it wholesale. |

**What the app does.** Its own SQLite database with 14,123 colognes from 517 houses, built from four sources:

1. **Curated catalog** (`backend/catalog/colognes.json`): 93 colognes from 48 houses, 20 of them clones. It holds what no free source has: clone-to-original links, seasons ranked, occasions, longevity, projection, approximate price, bottle sizes and a consensus line.
2. **Brand shops** (`market.json`): 11,202 perfumes of 227 houses that openly publish the product list of their own online shop. `npm run catalog` reads them again and refreshes names, prices, sizes, links and pictures; the list of shops is `shops.json`. Only facts are taken, never their texts. The best seasons are worked out from the accords.
3. **Big houses** (`houses.json`): 2,828 perfumes of houses that don't publish one (Dior, Chanel, Armani, Tom Ford, Guerlain...), from Wikipedia, Wikidata, Scento's open dataset and a list made by hand. The hand-made part gives name, who it's for and main accords from general knowledge, so details can be off; the year is only there when a source confirms it.
4. **Scento**, on demand: when a cologne is opened, its verified note pyramid and description are fetched once and stored. A search for something not in the catalog can add it. Requests are spaced about one second apart and every answer is cached.

The database file is rebuilt from the catalog at start and never committed; your additions and the cached data live in the `data/` folder or the Docker volume. Adding a cologne by hand means adding one line to `colognes.json`.

## Languages

English by default. Spanish and Catalan are included; Settings switches language instantly and remembers it. Adding a language means adding one JSON file in `frontend/src/i18n/locales/`.

## Ideas from the brief, status

- Collection gaps: done (My shelf, Expert).
- Wishlist with prices and a spending cap: done (Saved, "I plan to buy it").
- Personal notes, rating, wear log and compliments: done.
- Scent profile: done.

## Not covered yet

- Live prices: no free source found.
- Community ratings: no free source; the app shows a curated consensus line instead and does not invent numbers.
- Every perfume in the world: new ones come out daily, and discontinued ones and houses without an open shop are only partly covered. Search adds missing ones from Scento.
- Real pictures for most colognes of the big houses: they show the drawn bottle, and the camera can only recognize them by their label.
- Notifications and a home screen widget.
