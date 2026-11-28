# Gym workout tracker

A Codex handoff for a mobile workout web app with Google login, Firestore data, and Firebase Hosting. The project includes the reference APK, a 510-exercise factual catalog, previous findings, saved REA evidence, and a portable REA setup.

This is an investigation and project handoff. The React app, Firebase project, and deployed site have not been created yet.

## Continue in Codex

1. Extract the complete folder and open it in Codex desktop or CLI. Read `CODEX_START.md` and send its prompt as the first task.
2. For Codex Cloud, place the project in a private connected repository first. The APK is excluded from Git; provide it privately in the chosen environment and keep it out of public commits.
3. Read `AGENTS.md`, `docs/architecture.md`, `docs/roadmap.md`, and `research/state.md`.
4. Prepare the pinned REA tools, verify the live MCP tool list, and continue from the saved evidence.

Desktop/CLI example, run from the directory containing this folder:

```sh
codex -C "gym workout tracker"
```

## Prepare REA in a fresh environment

The setup expects Git, Python 3.11+, a Node version supported by the pinned REA package, and a full JDK 17+ to exist. It downloads the source, installs its locked dependencies, builds it, verifies the Android engine, and can write project-scoped Codex MCP configuration.

```sh
python3 tools/setup_rea.py --configure-codex
node tools/rea_client.mjs discover
```

Allow the project's MCP configuration through Codex's normal project-trust controls. Configuration does not override the host's permissions or network policy. The local client is also available when the host does not load project MCP configuration.

The setup uses the official source revision recorded in `research/state.md`. `.tools/` and the generated absolute-path Codex configuration are local environment files and are excluded from Git. The checker and client discovery were tested against the existing Linux installation; a full fresh installation on other operating systems has not been tested.

## Firebase setup

Use a Firebase project owned by your Google account. Enable Google Authentication, create Firestore in a deliberately selected region, register the web app, and populate the public web configuration in `.env.local` using `.env.example`. Configure authorized domains before testing deployed Google login.

Develop against Firebase Auth and Firestore emulators before using production data. Set up Firebase Hosting after the app passes its acceptance tests. No Firebase connection, cloud resources, billing changes, or deployments were made during this handoff.

## Project inputs

- `reference/`: the private APK and its checksum.
- `catalog/`: exercise names and factual metadata for the new app.
- `research/`: existing evidence, feature findings, and investigation coverage.
- `docs/`: architecture, roadmap, and skill provenance.
- `tools/`: REA preparation and a working local MCP client.

The catalog excludes copied instructional prose and media. Content used in the shipped app needs its own provenance and reuse permission.
