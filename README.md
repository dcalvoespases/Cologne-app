# Cologne

A personal cologne website you install on your phone like an app. Photograph a bottle and it tells you which cologne it is, what it smells like in everyday words and when to wear it. Your bottles stand on a 3D shelf, it picks one for today or tonight, and every screen is painted in the colour of the season. Everything is free, with no accounts and no ads. What each screen does is in [FEATURES.md](FEATURES.md).

## Technologies

- **App (frontend/):** TypeScript, React Native with Expo SDK 58 and Expo Router. The version in use is the web one, installable and able to open without a connection; the same code also builds native Android and iPhone apps. Translations with i18next (English, Spanish, Catalan). Animations with Reanimated; the 3D shelf and bottles with three.js, drawn on the phone.
- **Server (backend/):** TypeScript run directly by Node 24, Hono for the API, SQLite (built into Node) for the catalog and your collection, PaddleOCR to read bottle labels and SigLIP to compare how bottles look, both free, open source and running on the server (through ONNX Runtime).
- **Data:** 14,123 colognes from 517 houses, in three files in `backend/catalog`: `colognes.json` (93 well-known ones described by hand), `houses.json` (2,828 from the big houses, put together by hand and from [Wikipedia](https://en.wikipedia.org/wiki/List_of_perfumes) (CC BY-SA), [Wikidata](https://www.wikidata.org) (CC0) and the [Scento open dataset](https://www.scento.com) (CC BY 4.0, Scento Team)) and `market.json` (11,202 read from the brands' own online shops). More are added on demand from the free [Scento Perfume API](https://www.scento.com/developers/perfume-api). Pictures are not in this repository, only links to them: the server fetches a small copy of each. Some come from [Open Beauty Facts](https://world.openbeautyfacts.org) (pictures CC BY-SA, data ODbL), which is also asked, with Scento, about a cologne you add by name; the rest belong to their brands or shops.
- **Presentation page (site/):** plain HTML, CSS and a little JavaScript, with no libraries. It has small try-it versions of some screens, with made-up colognes.
- **Docker:** one image; the server also serves the website. **Tailscale** gives it a private, secure address.

## Run in development

You need Node 24 or newer. Start the server and the app in two terminals.

The first start downloads the recognition models (about 130 MB) and then learns what the bottles look like, the best-known colognes first. With about 7,600 pictures (about 160 MB in `backend/data`) that takes about 50 minutes in the background, on one processor core so the computer stays usable; the app already works meanwhile, and if you stop it, it continues where it was. After that it starts in seconds.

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

In `frontend/`: `npm test` (app logic tests), `npx tsc --noEmit` and `npx expo lint`.

Settings live in environment variables, all optional. See [.env.example](.env.example): `PORT`, `DATA_DIR` (where the SQLite file goes), `SCENTO_ENABLED` (set `false` to use only the built-in catalog), `ALLOWED_HOSTS` (extra names the website may be opened at, comma separated; this computer, IP addresses, names without dots, `*.local` and `*.ts.net` always work), `APP_BIND` (only for `docker-compose.prod.yml`: `0.0.0.0` also opens it to your Wi-Fi) and `EXPO_PUBLIC_API_URL` (only if the phone can't find the server).

## Deployment

**Website** (what the app is, privacy policy and terms): https://dcalvoespases.github.io/Cologne-app/. It lives in `site/` and GitHub Pages publishes it by itself after every push to `main`, with the current catalog numbers, shops, season colors, furniture pictures and latest changes read from the app. Texts are edited in `site/*.html`, the try-it screens in `site/main.js`. To see it before publishing, run these and open http://localhost:8099:

```bash
node site/build.mjs
npx http-server site/dist -p 8099
```

**App:** runs at home, on your own computer, reached through Tailscale: free, private (only your own devices can open it, at home or away) and no ports open to the internet. The computer has to be on and awake for searches and photos; without it, the installed app still opens and shows your collection. The release branch is `release/1.0`.

### On Windows, without Docker

Needs Node 24 or newer. From the project folder, this builds the app the first time and starts it, for this computer only. The collection is kept in `backend/data`.

```powershell
.\start-home.ps1
```

Then do steps 2 to 4 below for the secure address and the phone.

Start it by itself when you sign in to Windows (run once, from the project folder):

```powershell
Register-ScheduledTask -TaskName Cologne -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Action (New-ScheduledTaskAction -Execute powershell.exe -Argument "-WindowStyle Hidden -File `"$PWD\start-home.ps1`"") -Settings (New-ScheduledTaskSettingsSet -ExecutionTimeLimit 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)
```

Stop it (to stop it starting by itself: `Unregister-ScheduledTask Cologne`):

```powershell
Get-NetTCPConnection -LocalPort 8787 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

Update: stop it, get the new release and start it again with a rebuild:

```powershell
git pull; .\start-home.ps1 -Build
```

### With Docker (Linux, Mac or Windows)

Docker keeps the collection in its own volume, so don't switch between the two without moving it.

1. Start the server, from the latest release branch (`git switch release/1.0`). Updating after a change is the same command. The development server uses the same port, so stop it first with `docker compose down`.

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

   **Only to try it on a phone, on your own Wi-Fi:** start it like this instead and open `http://<this computer's address>:8787` on the phone. There is no password, so anybody on that Wi-Fi can open it. Installing it and using it without a connection need the secure address of the next steps. The command above closes it to the Wi-Fi again.

```bash
APP_BIND=0.0.0.0 docker compose -f docker-compose.prod.yml up -d --build
```

```powershell
$env:APP_BIND = '0.0.0.0'; docker compose -f docker-compose.prod.yml up -d --build; $env:APP_BIND = $null
```

2. Install [Tailscale](https://tailscale.com) on that computer (free for personal use). On Windows:

```powershell
winget install --id Tailscale.Tailscale
```

On Linux:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
```

3. In a new terminal, sign in and give the app its address. The first line opens a sign-in page; the second may show a link to turn on HTTPS once, and prints the address, like `https://cologne.<your-network>.ts.net`. It keeps working after a restart. (On Linux, put `sudo` in front.)

```bash
tailscale up --hostname=cologne
tailscale serve --bg 8787
```

The secure address needs a certificate, and certificates are listed publicly with their name. That is why the computer is called `cologne` here instead of its own name. Being listed doesn't let anyone in.

4. On the phone, install the Tailscale app, sign in with the same account and open the address. **Android (Chrome):** menu, *Add to home screen*, *Install*. **iPhone (Safari):** Share, *Add to Home Screen*.

One server holds one collection: everybody who opens it sees and changes the same one. It is stored in the `cologne-data` volume, which survives updates, and on each device.

**Always on, without your own computer: a small rented server with Tailscale.** For example [Hetzner Cloud](https://www.hetzner.com/cloud), Ubuntu with 4 GB of memory, about €5.50 to €6.50 a month (checked 1 January 2027; prices and availability change, so look before ordering). It stays private: no port is opened to the internet and the app needs no changes. Create the server with your SSH key, sign in with `ssh root@<its address>` and run (these commands have not been tried on a rented server yet):

```bash
curl -fsSL https://get.docker.com | sh
git clone -b release/1.0 https://github.com/dcalvoespases/Cologne-app.git && cd Cologne-app
docker compose -f docker-compose.prod.yml up -d --build
curl -fsSL https://tailscale.com/install.sh | sh
tailscale up --hostname=cologne
tailscale serve --bg 8787
```

Then do step 4. To update: `git pull && docker compose -f docker-compose.prod.yml up -d --build`.

**Alternative: a managed host such as [Fly.io](https://fly.io/docs/about/pricing/)** (about $7 a month for 1 GB of memory, more for 2 GB, plus storage). It gives the app a public address, and the app has no password: it would need a login and separate collections first.

**Native Android app (APK)**, if you ever prefer it to the website. Put the address of your server in `EXPO_PUBLIC_API_URL` first:

```bash
cd frontend && npx eas-cli@latest build -p android --profile preview
```

This uses Expo's free build service (needs a free Expo account). It produces an APK you install directly on the phone. iPhone builds need an Apple developer account.
