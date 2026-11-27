# ProxyCon weekend QA implementation plan

1. Separate name selection from event membership with a repeatable database migration. Keep invitation continuation and existing memberships.
2. Make Room, tournament detail, and personal assignments agree on whether the final needs a winner. Explain the early Finish prerequisite before displaying the place form.
3. Show enough draft seats for the joined field. Give participant controls unique names and require confirmation before a drop.
4. Show Commander alongside its variant across active games, results, and replay. Preserve stored format IDs.
5. Check date retention, event day filters, return navigation, and export evidence. Run focused database, rules, and workflow regressions plus the production build. Record device and deployment checks separately.

## Implementation and verification

| Finding | Result |
| --- | --- |
| F01 · Event membership | The repeatable [migration](../scripts/sql/weekend_explicit_membership.sql) removes automatic membership writes from name selection and creation. PostgreSQL fixture checks cover existing membership, new names, re-selection, and house mode. |
| F02 · Drawn final | Room and tournament detail show “Final needs a winner” with a route to correction. Player assignments point to the final. A browser fixture checks that the Finish action is absent. |
| F03 · Early Finish | Room and tournament detail explain that started tables need results. The browser fixture checks that the places form stays hidden while tables are open. |
| F04 · Initial seats | Setup reserves at least one numbered seat per joined player. Rules tests cover eight/twelve-player capacity and retaining claimed seat numbers. |
| F05 · Accessible names | Seat, deck, and drop controls include the participant name. |
| F06 · Drop confirmation | The named confirmation explains what happens to open matches or posted pairings. The browser fixture checks disclosure and cancellation. |
| F07 · Commander labels | Play, personal assignments, history, game detail, and replay use a shared display label. A rules regression covers the $15 and custom labels. |

Create-event validation retained both entered future dates after an invalid submission in the 390px browser fixture. Agenda saves read the day from the submitted form. The event day list now reaches the last date of longer ranges. A successful future-dated save in the hosted environment still needs verification.

Room’s Play link no longer prefetches its destination. The earlier stale-return report still needs a multi-device reproduction. Browser fixtures downloaded the recap PNG, generated a print PDF, and checked Room at 320, 768, 1024, and 1366px. At 1366×768, all eight standings rows and four report controls remained visible in both themes.

TypeScript, the production build, focused lint, and weekend, identity, and database regressions passed. The hosted migration and deployment are pending. Apply the migration after `roster_phone_sessions.sql` and verify that an invitation joins only its own event. Physical phones, hosted invitation and house flows, and a multi-device refresh rehearsal remain open.
