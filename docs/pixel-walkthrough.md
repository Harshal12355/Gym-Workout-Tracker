# Pixel walkthrough

Test the live app at https://gym-workout-tracker-hts.web.app in Chrome on the Pixel. You need two accounts (A and B); a second Google account or an email/password account both work. Note the step number and what you saw for anything that fails.

1. Open the app in Chrome. Expected: the sign-in screen fits the screen with no sideways scrolling.
2. Chrome menu → Add to Home screen, then open the app from the new icon. Expected: it opens full screen without the browser bar.
3. Tick "Keep workouts on this trusted device", then sign in with account A. Expected: "Your routines" opens.
4. Create a routine "Push test" with two exercises. Tap "Superset" between them, set rest to 30 seconds on the second one, and save. Expected: the routine appears in the list.
5. Start it. Expected: both exercises appear inside one "Superset" group; the first says "No rest — next: …".
6. Log set 1 of the first exercise. Expected: the rest card still says "Ready when you are".
7. Log set 1 of the second exercise. Expected: a 0:30 rest countdown starts.
8. Lock the phone for 60 seconds, then unlock. Expected: the countdown has finished and shows "Ready when you are". Note whether the phone vibrated while locked (expected: no; alerts only fire with the screen on).
9. Turn on Voice in the rest card, log another set and keep the screen on until rest ends. Expected: the phone vibrates and says "Rest over. Next set."
10. Turn on airplane mode. Log two more sets, then pull down to reload. Expected: both sets are still shown and the status reads "Queued on this device".
11. Turn airplane mode off. Expected: the status changes to "Cloud confirmed" within about 30 seconds.
12. Finish the workout. Expected: "Workout complete" with the logged sets; it also appears under History.
13. Start "Push test" again. Expected: each set row shows last time's values under "Previous", and a "Next:" hint appears under each exercise that has a suggestion. Finish this workout too.
14. Open Records. Expected: each exercise shows its records and, with two workouts logged, a small 1RM chart.
15. Open Muscles. Expected: the trained body parts show sets in the "7 days" column.
16. Settings → Download backup. Expected: a file named gym-backup-YYYY-MM-DD.json downloads.
17. With airplane mode on, log a set in a new workout, then tap Sign out. Expected: sign-out is refused and says changes are waiting for the cloud. Reconnect and sign out.
18. Sign in with account B. Settings → Restore from backup, choose the file. Expected: a summary appears; after Restore, History shows account A's workouts.
19. Restore the same file again. Expected: everything is reported as already in the account.
20. After the next deploy, reopen the installed app. Expected: "A new version of the app is ready" with a Reload button that loads the new version.

## Report back

Post in the project thread:

- The numbers of any failed steps, with what you saw.
- Screenshots of steps 5, 8, 13, 14 and anything that failed.
- For step 8: whether anything fired while locked, and what the timer showed on unlock.
- Your Chrome version (Settings → About Chrome) and Pixel model.
