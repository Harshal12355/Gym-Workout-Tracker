# Gym workout tracker

A mobile-first workout journal with 510 exercises, routine editing, set logging, rest/workout timers, offline session recovery, and frozen workout history. React, strict TypeScript, Vite, and the modular Firebase SDK. M0–M2 run locally; no cloud resources have been created or deployed.

## Run locally

Use Node 24.22.1 and a full JDK 21+. Java is required by the Firestore emulator and REA. This workspace already has both under `.tools/runtime`; on this Mac:

```sh
export JAVA_HOME="$PWD/.tools/runtime/jdk-21.0.13.1+2/Contents/Home"
export PATH="$PWD/.tools/runtime/node-v24.22.1-darwin-arm64/bin:$JAVA_HOME/bin:$PATH"
npm ci
npm run emulators
```

In a second terminal, run `npm run dev` and open the URL it prints. Choose a trusted device if you want offline persistence. Use a local test name to enter a stable emulator identity, or choose Google to open the emulator's provider flow. These are local identities, not real OAuth.

For offline app-shell testing, use `npm run build` followed by `npx vite preview --host 127.0.0.1 --port 5173`; the production build registers a service worker. The development server does not provide a cached production shell.

Create a routine, add exercises, choose targets and save. Start it, enter weight/reps and log each set. The edit icon indicates the set has reached the local SDK state. The status separately identifies queued, cached, or cloud-confirmed data. Finish and reopen it from History. Enter 0 weight for bodyweight movements.

Emulator data is ephemeral when emulators stop. Production Firestore persistence and browser caches are separate from emulator storage.

## Verify

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npx playwright install chromium
npm run verify:emulators
```

`verify:emulators` starts its own Auth/Firestore emulators, runs rules and browser tests, then stops them. Stop manually running emulators first. With emulators already running, use `npm run test:rules` and `npm run test:e2e` directly.

See [the validation record](docs/validation.md) for actual results and [the contracts](research/core-contracts.md) for model/recovery decisions. `research/features.csv` tracks the broader investigation. The APK is private, ignored by Git, and excluded from the build; factual catalog provenance is in [docs/provenance.md](docs/provenance.md).

## REA research

The setup pins the source and verifies the Android engine hash. Use the runtime exports above, then:

```sh
python3 tools/setup_rea.py --check --configure-codex
node tools/rea_client.mjs discover
```

On a new machine, install the Node version in `.tools/rea/.nvmrc` (24.22.1 at this pin) and full JDK first, then run `python3 tools/setup_rea.py --configure-codex`. The generated `.codex/config.toml` is local and ignored; it is not proof the desktop host loaded that MCP server. The direct MCP client has been verified. Saved research requests can be rerun with `node tools/rea_client.mjs research/requests/core-inventory.json`.

## Remaining work

Real Google OAuth and Firebase Hosting need a user-selected project and provider/domain configuration. Set `VITE_USE_EMULATORS=false` and fill `.env.local` only after selecting it. Local demo builds refuse to run on a non-local hostname. No deployment command is run by these scripts.

M3–M5 include the advanced features, backup/restore, full concurrent-start arbitration, broader offline/device testing, and deployment. The app has been tested at Pixel dimensions in Chromium; a physical Pixel, Android screen-off alarms, and full reference parity remain unverified. Clearing browser storage or closing the tab can remove local recovery receipts; they are not backups.
