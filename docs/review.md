# M0–M2 correctness and security review

A fresh-context reviewer inspected `180fe22..7ab0c68` without authoring context or write access. It reviewed types, error paths, offline completion, ownership rules, takeover and account switching. It did not rerun the tests. The implementation author ran the checks recorded in validation.md and reviewed the final changes for Ponytail and code Deslop criteria.

All three important findings were fixed:

1. An old queued no-op control could effectively change only device ownership and pass the takeover rule. Sessions now carry a monotonically increasing writer version. Ordinary writes preserve it; explicit takeover increments it. The rules test reproduced the accepted stale update before the fix and rejects it afterward.
2. Sign-out waited only writes already queued, while form controls remained active. Sign-out now freezes the workout fieldset and rejects all newly submitted mutations before draining. The browser regression observes disabled set controls while acknowledgment is blocked.
3. Pending-write error callbacks disappeared after offline reload. Trusted-device submission receipts now retain intended values without replaying or synchronizing them. Reconnect compares those values with server state, exposes rejected/replaced values for download, and blocks cache clearing until reviewed. The two-browser rejection test covers reload, takeover, reconnect, retained values and blocked sign-out. A mutation run disables reconciliation to verify that this test detects its absence.

A later full-suite run exposed an editor navigation race: a delayed save acknowledgment could redirect to Routines after the user selected History. The save callback now redirects only while its original route remains active. The history test reproduced the timeout and passes with the route check.

No findings were dismissed. The reviewer set aside advanced features/backups (M3–M4), real OAuth/hosting/physical Pixel behavior (external validation), and full simultaneous-session-start arbitration (M4). Those remain explicit limits rather than claims of completion. No minor findings were deferred.

These are prototype Security Rules, tested against the emulator for ownership, schemas and state transitions. A human still needs to review production rules and approve any future PR; this review is not a human approval.

A final recovery test caught a false conflict when starting a cached routine offline, logging a set, and reloading: the session receipt still expected the original rest deadline. Set logging now records both documents in its batch receipt. The regression failed at sign-out before the fix; it requires successful reconciliation and sign-out afterward.
