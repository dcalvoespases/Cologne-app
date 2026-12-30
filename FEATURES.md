# Features

What the app does today, screen by screen, and the decisions behind it. The numbers match the feature list in the original brief.

## The look

**The bottle, on white.** Every cologne is shown the same way: its shop's own photo, uncut, on a plain white tile with rounded corners, and its name underneath in ordinary text. Only on My shelf is it cut to its base, to stand on the line. The page itself is a calm light grey all year. There is no painted wall, no window light, no shadows and no colored cards. The font is Familjen Grotesk in two weights and four sizes. There is no dark mode yet.

**14. Seasonal color.** The accent follows the season by date: ice blue in winter (`#0288D1`), emerald in spring (`#2ECC71`), amber in summer (`#FFB300`) and burnt orange in autumn (`#E65100`). It only colors what you can press or have chosen: buttons, links, the chosen tab or segment, and states like "In my collection". Winter and autumn buttons use one step deeper (`#0277BD` and `#C74600`) so their labels can be white; spring and summer buttons have dark labels. Colored text uses a deeper shade of the same color, because amber or emerald letters on a light background can't be read (every text is at least 4.5:1). On Today, the top of the screen with the pick sits on a pale tint of the season. Settings lets you fix one season's color or switch the hemisphere.

**Simple and Expert.** A switch on every cologne page (also in Settings) decides how much you see, and the app remembers it. It starts in **Simple**, which uses everyday words only: "Smells like black pepper, lemon and orange", "Lasts long", "Others notice it: across a table". **Expert** adds the notes in three groups (Opening, Heart, Base, with their times), scores out of 5, strength (EDT, EDP...), main accords, perfumer, year, sizes, Scento's description, every clone and the notes shared with similar ones, and in the collection the gaps by season and occasion. Nothing was removed for people who know: it is one tap away, with a short explanation of each term.

**Moving around.** Almost nothing moves. The bottom bar is five line icons without words (a sun on the horizon, four squares, a viewfinder, a bottle, a page), each with its name for screen readers and as a tooltip on a computer; the chosen one fills with the accent color and a short line glides under it. A new screen fades in quickly, never slides, and keeps its scroll position. Buttons and tiles sink slightly while pressed, and phones give a light tick when you change tab. Once shown, the pick for today never changes under you, and wearing a bottle never reorders anything. "Reduce motion" turns the glide, the fade and the press effect off.

**Pictures.** The server fetches each picture once from the shop it comes from, trims its empty edges, centers it on a white square and keeps a small copy. On white it looks like the original. Photos taken on a dark or colored background simply fill their tile. When there is no picture, a **flat drawn bottle** takes its place: its body in the one color of its smell (Fresh turquoise, Floral pink, Fruity lilac, Sweet yellow, Warm orange, Woody green), neck and cap in black. While a picture loads its tile is already there at its final size, so nothing below it jumps.

## On your phone and your computer

Cologne is a website that installs like an app: its own icon, full screen, no store. The icon is a bottle with one band per season.

- **One collection on every device.** Each device keeps its own copy and sends it to your server, which joins them. For each cologne the latest change wins, removals included. If a browser clears its data, the collection comes back the next time you open the app. Settings (language, color, detail) stay separate on each device.
- **Without a connection** the installed app still opens and shows your collection. What you change is sent when it can reach the server again: at the next change, when the connection returns, or when you come back to the app. Search, suggestions and photos need the server.
- **Updates arrive by themselves** the next time you open it.
- The server belongs to one person: it has no accounts, so everybody who can open it shares the same collection. It turns away requests coming from other websites, answers only at names that can only be its own (this computer, an address, the home network, Tailscale, or the names in `ALLOWED_HOSTS`) and limits how big a request can be.

The same code still builds native Android and iPhone apps.

## Screens

### 1. Today (home feed)

- **Today and Tonight** are the title and the switch at once. It follows the clock (evening from 18:00 to 05:00); a choice you make lasts for the rest of that day.
- **One big pick:** the bottle on its white tile, its brand and name, and one true sentence about why, such as "The best of yours for daytime this winter". If none of yours is made for the season it says so and shows the one that comes closest. A tap on the bottle opens its page.
- The pick comes from the seasons and the time of day each cologne is made for. The one you wore yesterday isn't suggested again when another one suits, and the sentence says so. A day ends at 05:00, so 00:30 still belongs to last night.
- **Wear it today** (or tonight) notes it; the button becomes "Wearing it today" with an **Undo** beside it, which brings back the previous count and date for the rest of that day, also after a reload. What you wore in this part of the day stays shown as a fact.
- **More of yours:** up to three other bottles you own, with a link to see them all.
- **Good picks right now:** one sentence about the season and five rows, each with which of yours it is close to. No more than two of the same smell while there are others.
- With nothing owned yet: "Which one do you have?", **Identify a bottle** and Search by name. Without a connection the pick still works from the device.

### 2. Identify (camera)

1. Take a photo or pick one from the gallery.
2. The app shrinks it and sends it to the server.
3. The server looks at two things. It **reads the label** (PaddleOCR, made for text in photos) and it **compares how the bottle looks** with the pictures of the catalog (SigLIP). Both are free, open source and run on your own server, so photos go nowhere else.
4. The two are combined: a bottle with hardly any text, like Invictus, is found by its shape, and two similar bottles are told apart by their label. Typos, words read together and short forms like YSL, JPG or MFK are understood.
5. If the first look isn't enough, it looks closer at the middle of the photo and then tries it turned on its side.
6. Sure of the match: it opens the cologne page. Not sure: "Is it one of these?" with the closest candidates. Nothing found: it offers a search with the words it read already filled in. An error offers Try again with the same photo.

The screen shows a frame where the photo will go, so you see how to take it; your photo then appears in that same place while it looks.

Measured on 51 real photos taken by shoppers (Open Beauty Facts) against the whole catalog: the right cologne came first in 49 and was among the choices in 50; 44 opened directly, none of them wrong. The matching was tuned on those same photos, so expect somewhat less on new ones.

Known limits: only colognes in the catalog can be recognized, and those without a picture only by their label. Two versions whose labels say the same (Cool Water for men and for women) can be confused. When the label's house can't be read and several houses sell that name ("Legend"), it asks instead of guessing. Houses that sell hundreds of versions in one same bottle (divain, for example) are recognized by the number or name on it, not by its shape.

### 3. Search

Results appear as you type, and the last ones stay on screen until the new ones arrive. It tolerates typos and missing accents ("sauvge", "egoiste"). It searches names, brands and notes, although the field only mentions the first two to keep it simple. Below, "Not in the catalog yet" lists matches from the Scento database; tapping one adds it to the catalog and opens it. That is how the catalog grows.

### 4. Cologne page

Shown only when the data exists (empty fields are hidden):

Simple shows:

- The bottle on white, brand, name, and what it smells like in everyday words, translated to the app's language.
- Two buttons: **I own it** (the main one) and **Save**. Once owned, a quiet line says "In my collection" with Remove; removing shows **Undo**, which puts it back exactly as it was. Once saved, "I plan to buy it" adds the price you would pay.
- For cheaper versions (clones): which original it copies, how much less it costs, and that it usually fades sooner.
- Best season, day or evening, how long it lasts, from how far others notice it, and the approximate price. The last ones only for the colognes described by hand.
- What people think: one line that sums up the general opinion (written by hand, in English, not a rating count).
- Where to buy, starting with the official website. Three (Rasasi and Fragrance World) go to the brand's home page, and Maison Alhambra has no link because no working official site was found.
- Up to three cheaper versions and three similar colognes.

Expert adds to that:

- Longevity and projection out of 5, all its seasons and occasions, bottle sizes, strength, main accords, perfumer and year.
- How it changes on you: opening, heart and base notes, in three still groups with their times, with who lists them: Scento, the brand itself, or entered by hand. Colognes without a published pyramid don't show it.
- Scento's description, every cheaper version, and which notes similar ones share.
- When a house copies known perfumes but doesn't say which one this follows, the page says so.

### 5. Saved, and 6. My shelf

**Mine** shows every bottle you own standing in rows on one thin line, cut to its base, with its name and how often you wore it under the line. A photo that keeps its own background is shown as it is, its bottom on the line; only colognes without any photo get the flat drawn bottle. The bottle and its name are one touch target. **Saved** shows the ones you like as white tiles with their brand. A saved one can be marked as planned to buy. They are stored on the device, so they work offline, and on your own server, so every device shows the same ones.

For colognes you own: your own rating and "wore it today" with a count and last date. Expert adds compliments received, bottle size, price paid and a personal note.

Below the owned ones, **Your taste** says in one sentence what you go for, and which season you have nothing for, with one suggestion. Expert shows the notes you keep coming back to and the full table of seasons and occasions. Below the saved ones you see cheaper versions of them, and what the ones you plan to buy add up to against the limit set in Settings.

### 7. Similar colognes

Similarity compares accords and notes, with base notes weighing more than top notes because they are what stays on skin. Each result says which notes it shares, and colognes whose notes are listed rank above those we only know the accords of.

### 8. Clones

Clones are part of the catalog: 4,491, of which 823 are linked to the original they copy. The rest come from houses that only make their own versions of known perfumes; they are never recommended as originals. The original's page lists its clones with the saving; the clone's page links back. The filters separate originals from cheaper versions. The app calls them "cheaper versions" and explains once that fans call them clones; it links only to inspired-by alternatives, never to counterfeits that copy a brand's packaging.

### 9. Where to buy

Each cologne links to a search for it at Notino, Douglas, Amazon and Google Shopping. No payments in the app. The store list is a small file (`backend/catalog/stores.json`) you can edit. There is no free source of live prices, so prices are approximate retail prices from the catalog.

### 10. News

Three tabs: **Newest** (the latest arrivals in the brands' own shops, with their date and photo, newest first), **Popular** (the best-known colognes in the catalog, by the catalog's own fame list, not by what you tap) and **Reading** (articles from the Scento journal about the current season and new releases, cached for 12 hours). `npm run catalog` refreshes the newest arrivals.

### 11. Seasonal recommendations

1. The season comes from the date (and hemisphere).
2. Your taste is built from the accords and notes of what you own (full weight) and saved (a bit less).
3. Every cologne you don't have is scored: 65 % taste match, 35 % how well it suits the season, plus a head start for well-known ones.
4. Each pick says which of your colognes it is close to.

With an empty collection it suggests the best seasonal colognes.

### 12. Browse with filters

It asks "What do you like to smell?" and offers the six families with a drawing and three examples each. Behind one Filters button are the rest, which you can combine: season, occasion, price ceiling, original or cheaper version, brand and note (type to find one in the list), and four orders, most popular first. What you choose appears above the list, and a tap removes it. Results load 20 at a time as you scroll; the app never downloads the whole catalog.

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
