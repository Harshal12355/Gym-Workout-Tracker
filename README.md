# Gym workout tracker

A mobile-first workout and food tracker, live at **https://gym-workout-tracker-hts.web.app**. It covers:

- Workouts: 510 exercises, ready-made plans, custom routines, set logging, rest timers, history, records and a muscle map.
- Food: logging with weighed ingredients, barcode scanning, body weight, and calorie and weight trends.

Built with React, strict TypeScript, Vite and the Firebase web SDK.

## Where your data lives

The live app uses the real Firebase project `gym-workout-tracker-hts`:

- **Sign-in:** Firebase Authentication with Google, email or phone.
- **Storage:** Cloud Firestore in us-east4. Each account can only read and write its own data, enforced by `firestore.rules`.
- **Hosting:** Firebase Hosting serves the app. It installs as a PWA and keeps working offline; changes made offline upload when the connection returns.

Everything runs on the free Spark plan.

## Local emulators are for testing only

The automated tests run against the Firebase **emulators**. These are local copies of Auth and Firestore that run on your machine and are thrown away when they stop. Tests use them so they can create fake accounts, try to break the security rules and wipe the data, without touching real accounts, real data or the free quota.

Builds run as follows:

| Command | Talks to | Used for |
| --- | --- | --- |
| `npm run dev`, `npm run build` | local emulators | development and automated tests |
| `npm run build:firebase` | real Firebase (`.env.firebase`) | the deployed app |

An emulator build shows "Local emulators" at the top of the screen and refuses to run on any host other than localhost. Its "Google" button is the emulator's fake sign-in, not real Google.

## Deploy

```sh
export PATH="$PWD/.tools/runtime/node-v24.22.1-darwin-arm64/bin:$PATH"
npm run deploy
```

This builds against real Firebase, then deploys the Firestore rules and the site. The web config in `.env.firebase` is public by design; access is controlled by sign-in and the rules, not by keeping it secret.

## Develop and test

Use Node 24.22.1 and a full JDK 21+, which the Firestore emulator needs. This workspace already has both under `.tools/runtime`:

```sh
export JAVA_HOME="$PWD/.tools/runtime/jdk-21.0.13.1+2/Contents/Home"
export PATH="$PWD/.tools/runtime/node-v24.22.1-darwin-arm64/bin:$JAVA_HOME/bin:$PATH"
npm ci
npm run emulators      # terminal 1
npm run dev            # terminal 2, then open the URL it prints
```

Checks to run before deploying:

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run verify:emulators
```

`verify:emulators` starts its own emulators, runs the security-rule and browser tests, then stops them. If emulators are already running, run `npm run test:rules` and `npm run test:e2e` directly instead.

## More

- [Validation record](docs/validation.md): test results.
- [Pixel walkthrough](docs/pixel-walkthrough.md): steps for checking the app on a phone.
- [Provenance](docs/provenance.md): where the exercise, food and barcode data comes from, and the licenses.
- [Roadmap](docs/roadmap.md) and `research/features.csv`: feature coverage against the reference app.

## REA research

The reference APK is private. It is ignored by Git and excluded from the build. To check the reverse-engineering setup:

```sh
python3 tools/setup_rea.py --check --configure-codex
node tools/rea_client.mjs discover
```

## Known limits

- Rest alerts only fire while the screen is on.
- Meal-text reading with Gemini needs App Check set up first. Until then it uses the built-in parser.
- Clearing browser storage while changes are still waiting to upload can lose them.
