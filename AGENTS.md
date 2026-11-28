# Project instructions

## Product

Build a mobile-first gym workout tracker for Harshal's Pixel and Planet Fitness workflow. Use React, TypeScript, Vite, Firebase Authentication with Google, Cloud Firestore, and Firebase Hosting. Deliver an independently written app with the requested workout features and unrestricted routines/catalog access.

Read `CODEX_START.md`, `docs/architecture.md`, `docs/roadmap.md`, and `research/state.md` before implementation. The Firebase architecture supersedes the earlier local-only/Dexie proposal.

## Skills and code quality

Use Ponytail in full mode for implementation decisions. Apply AI Deslop to human-facing prose and comments, preserving structure in agent instructions. Run the code-focused Deslop review on each completed change. Exact sources and pinned revisions are in `docs/skills.json`; read those skills before claiming to use them. If the destination has a different skill with the same name, disclose the source difference.

Keep one application and a feature-based source layout. Add abstractions when the existing code demonstrates a need. Use descriptive names, explicit public types, small cohesive functions, and straightforward control flow. Preserve validation at untrusted inputs, authorization checks, accessibility, and errors that protect workout data. Put comments where they explain a non-obvious decision.

Use TypeScript strict mode, ESLint, and Prettier. Resolve type errors in the model rather than suppressing them or casting to `any`. Keep dependencies, imports, and exported APIs used. Avoid speculative services, duplicate synchronization systems, generic base repositories, and unrelated refactors.

Test substantive calculations, persistence/recovery behavior, and access control. Review the final diff after the checks pass. Report actual test results and remaining limits. Skills guide reviews; they do not establish that the code is defect-free.

## REA evidence

Use the supplied APK with its recorded SHA-256. Reuse matching evidence, discover exact raw class/method names, and choose overloads from inventories. Save evidence before closing sessions. Distinguish static observations, device observations, inferences, and our design choices. Keep coverage and unresolved questions visible in `research/features.csv`.

Research all relevant user-facing features. Inventory advertising/billing dependencies, but build no ad or subscription gate for this personal app. Match behavior through independently written code. Record rights/provenance for instructional content and media; avoid depending on undocumented private services.

## Firebase

Use the modular Firebase web SDK directly for auth and user data. Firestore owns persistence and synchronization. Keep transient form/timer display state in React. Bundle the factual exercise catalog as versioned static data. Add server functions only for a concrete privileged operation that cannot safely run in the client.

Scope private Firestore paths by authenticated UID. Test unauthenticated access, cross-user access, field validation, and allowed owner operations with the emulator. Keep admin credentials server-side. Web app configuration is public configuration, not an authorization mechanism.

Preserve stable session and set IDs for retry-safe writes. Keep historical session snapshots independent from editable routines. Use absolute timestamps for timers and define offline conflict behavior. Display local/queued/cloud-confirmed states honestly. Test sign-out/account switching and persistent-cache cleanup.

Use a project selected by the user and inspect its existing resources before deployment. Preserve existing configuration and data. Show the build, data rules, and target before any final deployment step if a platform approval is required. Do not invent a deployment URL or claim Google OAuth was tested with the emulator alone.

## Scope and reporting

Complete milestones in `docs/roadmap.md`, and update their evidence and acceptance status. Work through core implementation without repeatedly requesting confirmation for reversible changes. Surface account access, unavailable device behavior, or other concrete blockers while continuing independent work.
