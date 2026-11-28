# M0–M2 progress

Plan: docs/superpowers/plans/2026-11-28-core-workout.md. Baseline: 180fe22. Branch: codex/m0-m2.

- Environment: complete. Verified hashes/catalog, restored pinned REA and matched engine, configured local runtime and emulators, preserved raw evidence.
- Contracts: specified. Routine serializer/deserializer, save callers, clone behavior, model inventories, logger lifecycle and timer VM inspected. Android/server-only gaps remain named in research/core-contracts.md.
- Core flow: implemented with direct Firebase SDK, immutable snapshots, stable sets, trusted-device persistence, app-shell cache and history.
- Verification: domain RED→GREEN 4/4; deny-all owner tests RED→GREEN; rules 7/7. Final browser suite: 9/9 passed in 15.8 seconds; review fixes have dedicated regressions. Exact final outputs are in validation.md.
- Fresh-context review: three important findings fixed; no findings dismissed and no minor findings deferred. An additional navigation race found in the full suite was fixed.
- Review boundaries: advanced features/backups remain M3–M4; real OAuth/hosting/Pixel need external validation; full simultaneous-start arbitration remains M4. Their cost is recorded in the remaining-work sections of README.md and core-contracts.md.

No deployment, billing changes, public repository, PR, or cloud resources were created.
