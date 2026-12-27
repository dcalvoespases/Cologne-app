# Cologne

A personal cologne app for Android (and iPhone). Photograph a bottle and it tells you which cologne it is, shows what it smells like in everyday words and when to wear it (with an Expert view for notes, scores and clones), keeps track of what you own and want, recommends colognes for the current season and lists cheaper clones of expensive ones. Everything is free: its own catalog plus the free Scento Perfume API, no paid services. What each screen does is in [FEATURES.md](FEATURES.md).

## Technologies

- **App (frontend/):** TypeScript, React Native with Expo SDK 58 and Expo Router. One codebase builds the Android app, the iPhone app and a web version. Translations with i18next (English, Spanish, Catalan). Animations with Reanimated.
- **Server (backend/):** TypeScript run directly by Node 24, Hono for the API, SQLite (built into Node) for the catalog, PaddleOCR to read bottle labels and SigLIP to compare how bottles look, both free, open source and running on the server (through ONNX Runtime).
- **Data:** 14,123 colognes from 517 houses, in three files in `backend/catalog`: `colognes.json` (93 well-known ones described by hand), `houses.json` (2,828 from the big houses, put together by hand and from [Wikipedia](https://en.wikipedia.org/wiki/List_of_perfumes) (CC BY-SA), [Wikidata](https://www.wikidata.org) (CC0) and the [Scento open dataset](https://www.scento.com) (CC BY 4.0, Scento Team)) and `market.json` (11,202 read from the brands' own online shops). More are added on demand from the free [Scento Perfume API](https://www.scento.com/developers/perfume-api). Pictures are not in this repository, only links to them: the server fetches a small copy of each. Some come from [Open Beauty Facts](https://world.openbeautyfacts.org) (CC BY-SA); the rest belong to their brands or shops.
- **Docker:** one image; the server also serves the web version of the app.

## Run in development

You need Node 24 or newer. Start the server and the app in two terminals.

The first start downloads the recognition models (about 130 MB) and then learns what the bottles look like, the best-known colognes first. With about 7,600 pictures (about 160 MB in `backend/data`) that takes 20 to 25 minutes in the background; the app already works meanwhile, and if you stop it, it continues where it was. After that it starts in seconds.

**Server in Docker instead** (no Node needed for the server): from the project folder run the command below. It serves the API on port 8787, keeps its data in a Docker volume and uses the files in `backend/src` and `backend/catalog` directly: after editing them, run `docker compose restart` (on Linux and Mac it restarts by itself). Then run only the app (`cd frontend && npx expo start`).

```bash
docker compose up --build -d
```

Stop it with `docker compose down` (add `-v` to also erase its data).

Bash:

```bash
cd backend && npm install && npm run dev
```

```bash
cd frontend && npm install && npx expo start
```

PowerShell:

```powershell
cd backend; npm install; npm run dev
```

```powershell
cd frontend; npm install; npx expo start
```

Then:

- **Android or iPhone:** install **Expo Go** from the store, make sure the phone is on the same Wi-Fi as the computer, and scan the QR code shown in the terminal. The app finds the server on your computer by itself.
- **Browser:** press `w` in the Expo terminal.

Other commands (run them inside `backend/`):

```bash
npm test          # backend tests
npm run typecheck # type check
npm run catalog   # read the brands' shops again: new colognes, prices and pictures (a few minutes)
```

In `frontend/`: `npx tsc --noEmit` and `npx expo lint`.

Settings live in environment variables, all optional. See [.env.example](.env.example): `PORT`, `DATA_DIR` (where the SQLite file goes), `SCENTO_ENABLED` (set `false` to use only the built-in catalog) and `EXPO_PUBLIC_API_URL` (only if the phone can't find the server).

## Deployment

**Website** (what the app is, privacy policy and terms): https://dcalvoespases.github.io/Cologne-app/. It lives in `site/` and GitHub Pages publishes it by itself after every push to `main`, with the current catalog numbers, shops, season colors and latest changes read from the app. Texts are edited in `site/*.html`; `site/shots.mjs` retakes the phone pictures after a visible change. To see it before publishing, run the command below and open `site/dist/index.html`:

```bash
node site/build.mjs
```

**App:** not deployed yet. The app keeps your collection on the phone; the server only holds the public catalog.

**Recommended: your home computer or server with Docker, reached from the phone through Tailscale.** Free, private, and no ports open to the internet.

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Updating after a change is the same command. The catalog database lives in the `cologne-data` volume and survives updates. The app is then at `http://<computer>:8787` (web version) and the phone app uses that address as its server.

To use it away from home, install [Tailscale](https://tailscale.com) (free for personal use) on the computer and the phone, and build the phone app with `EXPO_PUBLIC_API_URL=http://<tailscale-name>:8787`.

**Alternative: a small managed host such as Fly.io or Render**, if you want it reachable by other people later. Check their current free limits first; it would also need a login added before going public, since photo recognition uses server CPU.

**Installable Android app (APK) without the Expo Go app:**

```bash
cd frontend && npx eas-cli@latest build -p android --profile preview
```

This uses Expo's free build service (needs a free Expo account). It produces an APK you install directly on the phone. iPhone builds need an Apple developer account.
