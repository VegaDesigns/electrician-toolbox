# Electrician Toolbox — project-state handoff

## Current TestFlight upload — 0.9.4 (13), calculator fraction fixes, October 7, 2026

**Save, GitHub push, iPhone build and App Store Connect upload are complete.** The built application source is [e7779d6ec94c5fa672a44779690662896376b49a](https://github.com/VegaDesigns/electrician-toolbox/commit/e7779d6ec94c5fa672a44779690662896376b49a) on `fix/reliability-and-ux`. The working tree was clean at source upload. This receipt is a documentation-only follow-up to that source.

| Receipt | Verified value |
| --- | --- |
| Build | [9cda56b4-f11a-4df9-904e-3bd7921a3c1a](https://expo.dev/accounts/brokecoderlabs/projects/electrician-toolbox/builds/9cda56b4-f11a-4df9-904e-3bd7921a3c1a) — `FINISHED` |
| Version / iOS build / runtime | `0.9.4` / `13` / `0.9.4` |
| Profile / distribution / update channel | `fieldtest` / `STORE` / `fieldtest` |
| Identity | `com.brokecoderlabs.electriciantoolbox`; Apple app `6817173668` |
| Build created / completed | October 7, 2026, 23:34:04 UTC / 23:39:22 UTC |
| Submission | [42dd7afb-27e9-4117-b253-92eb5c64e88a](https://expo.dev/accounts/brokecoderlabs/projects/electrician-toolbox/submissions/42dd7afb-27e9-4117-b253-92eb5c64e88a) — `FINISHED`, exact build above |
| Submission created / completed | October 7, 2026, 23:40:34 UTC / 23:40:50 UTC |

Existing remote signing and submission credentials were reused; none were created, revoked or changed. Apple profile validation returned 401 during preparation, but EAS accepted the saved signing profile, completed the build, and subsequently completed the upload with the existing API key. Do not treat the earlier validation warning as an upload failure.

The first submission-scheduling attempt with testing notes was rejected because Expo restricted the `changelog` parameter to Enterprise plans. Retrying the same exact binary without notes succeeded; no plan upgrade or second build was requested. No groups/invitations were created and no public App Store submission, external-beta review request or OTA update was sent. Apple processing, build assignment/availability for testers, beta review and actual installation are **not verified** by a successful upload receipt.

Next: once Apple makes this build available, update Electrician Toolbox from TestFlight and confirm **0.9.4 (13)**. Recheck both calculator sequences below, long-entry/caret behavior, and existing saved data. Do not delete the installed app as a routine update step. Testing notes can be entered manually in App Store Connect if needed: confirm the fraction stays visible after `in`, and that replacing `1/2` with `.5` leaves no hidden space.

### Approved scope and validation

**Read this section before historical entries.** The owner reviewed the local fixes and approved saving, pushing and uploading a new TestFlight build. Use the active `Documents/Coding/ElectricianToolbox` checkout, branch `fix/reliability-and-ux`, and existing `fieldtest` build/submit profiles. App version/runtime remains `0.9.4`; EAS assigns a new remote iOS build number. No merge to main, OTA publication, public App Store release, new tester invitation or security-credential change is included.

- `src/components/workpad/CalcDisplay.tsx`: normal keypad entry is painted from the actual equation using a passive text layer while the persistent native input retains tap-to-caret editing. This addresses the iPhone report that the selected fraction disappeared visually after `in` although arithmetic retained it. Mirrors are hidden from accessibility; display geometry and fast-entry sizing remain stable.
- `src/utils/calc/engine.ts` and `equationEdit.ts`: deleting the final mixed-fraction digit also removes its separator, so `5ft - 32 1/2`, three backspaces, then `.5` becomes `5ft - 32.5` without a hidden space. Normal keypad and cursor-edit paths are covered without removing unrelated spacing.
- `entry.test.ts`, `equationEdit.test.ts` and `scripts/check-web.cjs`: regressions cover fraction/unit visibility, decimal correction, selected fractions, cursor editing, real tap-through, long rapid entry and a fresh history result for each calculation. Browser checks passed at 320×667, 390×844 and 440×956. ESLint, TypeScript and all **208 tests** passed again before saving. An independent read-only review found no field-test release blocker.
- Expected checks: `153.5 - 138 3/8in = 15.125in`; corrected `5ft - 32.5 = 27.5in`. Owner preview acceptance is recorded; recheck the newly installed iPhone binary for fraction visibility, caret positioning and retained saved work. Browser checks are not proof of UIKit behavior. Public-release, electrical-review and monetization gates are unchanged.

Previous binary verified with EAS: [0.9.4 (12)](https://expo.dev/accounts/brokecoderlabs/projects/electrician-toolbox/builds/2ed5a4ff-f8b3-4ec2-8934-74f60a7d0266), `FINISHED`, `fieldtest` / `STORE`, bundle `com.brokecoderlabs.electriciantoolbox`, source `fee667cb42bc278283ed4df823ba6f0a89d20338`, completed September 29, 2026 at 02:22:23 UTC. The owner subsequently reported successful TestFlight upload and installation. This supersedes the historical signing-blocked status below. Record the new exact build and submission receipts after they complete; do not call a queued build installable.

The previous submission was also verified live: `08139870-398e-4a88-9a5b-d540ca115f0b`, `FINISHED` September 29 at 02:31:18 UTC, for that exact build and Apple app ID `6817173668`. `eas.json` now pins this verified existing Apple app ID in the `fieldtest` submission profile for repeatable non-interactive uploads. This is a non-secret app identifier, not an API key. Reuse the existing remote submission credential; do not generate/revoke credentials automatically.

## Local project organization — current location

The owner-approved active checkout is now **Documents → Coding → ElectricianToolbox** under the owner's Windows user profile (`%USERPROFILE%\Documents\Coding\ElectricianToolbox`). Open this folder in VS Code and run all development/build commands here. The entire standalone repository, Git history, installed dependencies and local files were moved intact; branch `fix/reliability-and-ux` and starting commit `fee667c` were preserved. Older archived checkout folders were left untouched. Do not use them for new work.

This is a local organization change, not an app rename or release. Bundle identifier, Expo project, app version, source behavior and installed phone data are unchanged. Old machine-specific handoff paths were replaced with portable repository-relative links; earlier Git commits can still contain the original paths. TestFlight remains at the owner-assisted signing step recorded below. No build, upload or GitHub push is part of this organization pass.

Post-move verification: ESLint, TypeScript and all 201 tests pass from the new folder; Git HEAD and remote are unchanged. VS Code was opened on ElectricianToolbox. The old Expo Go process was stopped normally and restarted from the new location with a cleared cache on port 8081; its status endpoint returned HTTP 200. Only README.md and this handoff have uncommitted documentation edits. No application source changes were needed.

## Current checkpoint — 0.9.4 saved; TestFlight signing needs owner — September 28, 2026

The bilingual source was committed and pushed successfully as [6790a5928c14f455a702d43df548e0eaf26a176a](https://github.com/VegaDesigns/electrician-toolbox/commit/6790a5928c14f455a702d43df548e0eaf26a176a) on `fix/reliability-and-ux`. GitHub verification confirmed the connected account owns this repository; the remote branch matched the starting commit before the push. The repository is public; no personal tester contact or signing secrets were added.

The first store-distribution build attempt used the verified existing Expo project `@brokecoderlabs/electrician-toolbox` (`412fb0c1-3331-4880-b7ee-a5c298810996`), the `fieldtest` profile and frozen existing credentials. EAS advanced the remote iOS build counter from 9 to 10 and created the configured `fieldtest` update channel/branch, then stopped before source upload/build creation: **Credentials are not set up. Run this command again in interactive mode.** No signing credentials were generated or changed. A subsequent build listing confirmed no new build; the latest completed binary is still 0.9.3 (9) below. Build number 10 is a consumed counter value, not a completed binary; allow normal auto-increment on retry.

Next: the owner signs into their Apple Developer account through the interactive EAS flow and reviews the store-signing setup prompts. Do not assume the supplied tester feedback email is their Apple sign-in ID. Do not create or revoke security credentials, accept agreements, change account access or purchase anything without the necessary owner approval. After signing is configured, create the `fieldtest` build and record its exact ID/version/source before submitting the verified binary to the matching App Store Connect record. The numeric Apple app ID and submission authentication are still unverified. No TestFlight upload, tester invitation or public release has occurred. Supersedes the older local-only status immediately below.

## TestFlight preparation authorization — September 28, 2026

The owner approved proceeding with TestFlight after reviewing the Spanish preview and the proposed save/push/build sequence. The bilingual 0.9.4 checkpoint is being saved on `fix/reliability-and-ux`; use the existing `fieldtest` store-distribution profile and separate update channel. The owner supplied a feedback email in conversation for Apple's tester feedback fields only; do not copy that personal address into public repository documentation or silently make it the app's public support contact.

Final pre-save TypeScript, ESLint and all 201 tests passed; the independent release-hygiene review found no blocker. Native signing, cloud build, App Store Connect upload/processing and beta review still need live confirmation. No completed TestFlight build or invitation is claimed here. Stop for account details, required agreements, or changes to security-sensitive access. Coworker invitations and public App Store release require a separate confirmation. Public-launch and monetization gates remain open.

## Current local work — Spanish support, 0.9.4 (not built or pushed)

September 28, 2026. The owner requested Spanish for a mixed-country crew, standard-term Spanish dictionary translations and a way to suggest additional words. This local pass starts from `56c78288049cbbfd2d2058a19c5dd18395d62850` on `fix/reliability-and-ux` in the authoritative September 13 checkout. It has **not** been committed, pushed or put into a new installable binary. The installed 0.9.3 (9) receipt below remains valid but does not contain Spanish.

- Settings now offers Automatic / English / Español for the same offline app. The optional language value is saved in the existing appearance record and included in the existing nine-domain backup; legacy records remain valid.
- All main tools, Help, Backup, errors, safety warnings and presentation/share labels are translated. User-entered notes/names/equations, IDs, calculations and U.S. units remain unchanged. Box Fill volume inputs also accept a decimal comma from regional native keyboards.
- Trade Talk has Spanish presentations for all 43 entries, bilingual accent-insensitive search, unchanged favorite IDs, and four translated quiz questions. English slang aliases remain visible. A new suggestion form previews the exact payload before manual Copy/native Share; it sends nothing automatically and has no backend, publishing or persistent draft store. Tester-to-owner sharing is the local-first default; public inbox/moderation and future question generation remain undecided.
- Added `expo-localization` with English/Spanish native locales. Local version/runtime is 0.9.4; this needs a new native binary, not an OTA-only update to 0.9.3. Native build/upload/invitations are not authorized by this turn.
- Checks: 201 tests, TypeScript, ESLint, 21/21 Expo Doctor, and production bundle exports for iOS/Android/web pass. Browser checks cover language persistence, panel results, fill selection, ampacity settings, Workpad controls, bending, dictionaries, suggestions and unchanged user content. Actual iPhone Spanish layouts/keyboard/VoiceOver and qualified bilingual electrician review remain pending.

See **LOCALIZATION.md** for architecture, changed file groups, decisions, QA evidence and limitations. Next: owner/coworker language review in the refreshed Expo Go preview, then fix reported wording/layout issues; only save/push/build when requested. No public-release gate or payment flag was cleared.

## Current iPhone field-test build — 0.9.3 (9), September 28, 2026

The owner approved saving/pushing the current work and creating a new **internal iPhone preview** for their already-registered phone. This supersedes the previous section's pending save/build status, not its open public-release gates. The source includes the calculator caret fixes, timed Undo, fraction-friendly bending entry and launch groundwork described below. Final pre-save checks passed: TypeScript, ESLint and all 175 automated tests; an independent file/config review found no release-hygiene blocker. App version/runtime is 0.9.3; remote iOS build numbering remains automatic.

The requested build **finished successfully**. Open [the exact install/build page](https://expo.dev/accounts/brokecoderlabs/projects/electrician-toolbox/builds/807a8f1e-a1d5-43a7-8e73-4be2cbd853a1) in Safari on the already-registered iPhone. Install over the existing app, not after deleting it. Older installers and Expo Go sessions are not this binary. Saved data and native backup acceptance still need actual phone checks.

| Receipt | Verified value |
| --- | --- |
| Build ID and result | `807a8f1e-a1d5-43a7-8e73-4be2cbd853a1` — `FINISHED` |
| App version / iOS build | `0.9.3` / `9` |
| Update runtime policy | `appVersion`, configured version `0.9.3` |
| Built source | [f5ddff1c6dd4a68ea1eeca7129784129de2ff546](https://github.com/VegaDesigns/electrician-toolbox/commit/f5ddff1c6dd4a68ea1eeca7129784129de2ff546), saved and pushed before upload |
| Branch | `fix/reliability-and-ux`; no merge to main |
| Profile / distribution / configured channel | `preview` / `INTERNAL` / `preview` |
| App identity | `com.brokecoderlabs.electriciantoolbox` |
| Signing | Existing remote ad hoc certificate/profile reused for the previously registered iPhone |
| Created / finished | September 28, 2026, 21:53:16 UTC / 21:59:07 UTC |
| Installer availability | HTTP 200; 12,286,841 bytes, checked after completion |

This receipt is a documentation-only follow-up to the built source. The working tree was clean at upload. No App Store Connect upload, public submission, coworker invitation or OTA update was performed. Next: install, check existing lists/presets/history, export to Files and test restore with disposable data, then collect real-device feedback. Do not close native backup or electrical review gates merely because the cloud build passed.

Coworker distribution was requested as guidance only. Recommend a separate store-distribution `fieldtest` build and TestFlight external tester group after owner authorization, required contact/testing metadata and Apple beta review. Do not upload to App Store Connect or invite coworkers under this phone-build request. Internal ad hoc links work only for devices included in that build's provisioning profile.

## Version 1 launch groundwork — September 28, 2026 (local 0.9.3, not released)

**Read this section before historical entries.** Authoritative checkout: `Documents/Coding/ElectricianToolbox (under the owner's user profile)`, branch `fix/reliability-and-ux`. The August checkout is not the baseline. This pass preserves the earlier uncommitted calculator, Undo and bending improvements and adds release groundwork. Local app/package version is **0.9.3**, not a declaration that public Version 1.0 is ready. No commit, push, native build, upload, TestFlight invitation, OTA publication or public submission was performed in this pass. The last installed-build receipt remains **0.9.2 (8)** below and does not include these changes.

### Approved scope and decisions

- Initial plan: United States iPhone users, offline-first tools, no mandatory account, no ads and manual backup/restore. No new widgets while release-readiness work proceeds. Store territory still requires App Store Connect configuration.
- Working app name remains Electrician Toolbox. Brokecoderlabs is the intended brand, not a verified legal entity. The owner has an individual Apple membership and still needs to decide public name, seller path, support contact and policy pages.
- The owner can recruit coworkers for qualified electrical review and approximately 5–10 field testers. This confirms availability, not completed review or testing.
- Payments, subscriptions, entitlements and the proposed AI tool remain disabled/unimplemented. Benefits, pricing and purchase lifecycle testing are a separate approval; no account or paywall placeholder was added.
- A weekly Monday 9 a.m. thread follow-up is configured for meaningful launch/homework updates. It does not inspect private business/Apple accounts, register a company, accept agreements or purchase anything.

### Architecture and changed areas

- **Backup & restore:** `app/backup.tsx`, `src/screens/backup/BackupScreen.tsx` and `src/utils/backup/` implement manual versioned JSON export/import for nine persisted app domains: appearance, Workpad preferences/history, panel presets, Wire Guide, Trade Talk, bender setup, current Jobsite Lists and the retained legacy Job Board. Preview and explicit confirmation precede replacement; no merge is promised. Session-only forms/fill drafts are excluded. Exported files are not encrypted by the app and may contain sensitive job notes.
- **Data protection:** `src/utils/storage/access.ts`, `appStorage.ts` and `maintenance.ts` gate ordinary I/O, settle pending saves and coordinate participants. Restore validates input, journals exact originals, verifies applied records and rolls back failures. Startup recovery runs before tools load; failed recovery protects data and offers Retry instead of resetting it. Shared stores, history, theme and the legacy Job Board queue participate. Storage key formats remain unchanged.
- **Root integration:** `src/components/BackupBoundary.tsx` wraps ThemeProvider/navigation in `app/_layout.tsx`. Successful restore unlocks storage before resetting cached participants and remounting the app, so restored preferences cannot be overwritten by stale screen state. `src/components/BackupNotice.tsx` presents a themed restoration/recovery acknowledgement. Its Continue action clears the notice without another epoch change or data reset. Session-only drafts clear after accepted restore.
- **Customer essentials:** `app/settings.tsx` replaces the fake Account area with Backup & restore and Help & app information plus runtime version/build. `app/help.tsx`, `src/screens/help/HelpScreen.tsx` and `src/utils/support/` provide quickstart, local storage/sharing limitations, electrical cautions and a feedback composer. Users review the exact payload before Copy or Share. Only entered feedback and visible non-identifying app metadata are included—no automatic job data, history, preset attachment, screenshot or device identifier.
- **Release gates:** `src/config/release.ts` has ten unresolved public-release gates and null contact/legal URLs. Real configured links alone become actionable; no fake inbox or dead policy button. Electrical review, commercial content rights, external field testing and native backup acceptance are independent approvals. `scripts/check-release.ts` / `npm run release:check` intentionally report blockers until actual evidence and owner decisions exist. Do not flip flags merely to make this check pass.
- **Native/build setup:** `package.json`, lockfile and `app.json` move the local checkpoint to 0.9.3 and add Expo document-picker, file-system and sharing modules with compatible SDK 57 maintenance patches. Under the existing appVersion runtime policy this requires a fresh native build. Do not send an incompatible OTA update to installed 0.9.2. `eas.json` prepares `fieldtest` with store distribution and a separate `fieldtest` channel; existing internal `preview` and `production` remain separate. Configuration is not a completed build/upload.
- **Release documentation:** `docs/V1_LAUNCH_TRACKER.md` owns remaining homework and release sequence; `V1_FIELD_TEST_GUIDE.md` provides coworker tasks and issue records; `V1_ELECTRICAL_REVIEW.md` separates current regression expectations from qualified review; `V1_PRIVACY_INVENTORY.md` inventories data/SDKs; `V1_STORE_LISTING.md` is a reviewable listing draft. README and `RELIABILITY_TEST_PLAN.md` now describe current behavior. Older handoff entries are retained as history, including outdated paths and test counts.

### Preserved field-test behavior

Jobsite removal Undo is a **five-second pausable countdown**, not an indefinite bar. It pauses during saves/errors, covering forms and backgrounding, with accessibility allowances. Workpad retains direct tap-to-caret equation editing through the existing calculator keys; no Smart Entry popup. Existing stable shrinking/scrolling, rapid-entry protections, common fraction entry, answers-first bending presentation and Studio/Jobsite themes remain. Keep shared semantic colors, FeedbackPressable controls, reachable safe-area actions and user data protection as the design contract.

### Verification and remaining risk

- Final root-integrated checks: **175 automated tests, ESLint and TypeScript passed**. Expo Doctor passed **21/21**.
- Local production exports compiled successfully for **iOS, Android and web**, with **15 static routes**. These are bundle/compilation checks, not native phone builds or installation acceptance. `release:check` returned expected exit code 1 with ten unresolved gates.
- Independent backup fault exercise: **150 scenarios** outside the automated suite, with no mixed old/new saved records observed. These are software checks, not native-device or electrical certification.
- Browser Help compose/review/Copy was checked. An isolated `127.0.0.1` origin restored a disposable fixture with one list, one material, one note and Ocean/Dark appearance; the user's `localhost` records were not the restore target.
- The historical **15 browser flows, 33 route/viewport checks and 110 themed-screen checks** below were not rerun as full suites this pass and do not cover new routes automatically. Extend/rerun before release. Browser success does not prove native Files/share/picker, iPhone safe areas, VoiceOver, device interruptions or recovery.
- Current npm audit: **15 moderate**, no high/critical findings. Keep upstream advisories visible; do not force incompatible Expo/Router downgrades or claim a clean audit.
- Qualified electrical review and commercial reference/content-rights clearance remain open. In particular, source-edition/provenance gaps in the electrical register are not closed by removing NEC labels. Support/public policy details and final privacy disclosures remain unapproved. Expo update/distribution services mean “offline-first” must not be described as “never sends network data.”

### Next objective

Review local changes and the detailed Word report, resolve any remaining implementation issues, then ask the owner for the next save/build milestone. A fresh authorized 0.9.3 internal build is needed for real-iPhone Files export/import, cancellation, interrupted restore/recovery, accessibility and saved-data upgrade acceptance. After that, prepare an explicitly authorized TestFlight upload/invitation round using the field-test guide. Collect actual coworker and electrical-review results, resolve rights/contact/identity/privacy gates, then agree on the paid package. Do not label the app 1.0.0 or submit publicly until those gates close and the owner approves.

## Undo countdown and direct equation editing — September 28, 2026 (not released)

This is a follow-up in the same current **0.9.2** checkout and `fix/reliability-and-ux` branch identified below. Preserve all earlier uncommitted bending/Workpad refinements. No commit, push, dependency change, native version bump, OTA update or new installable build is authorized by this request.

- **Jobsite Lists:** replaced the indefinitely visible removal bar with shared `src/components/TimedUndoBar.tsx`. A shrinking five-second line accompanies Undo, then the bar and pending removal stack expire. Every new removal/undo-to-an-earlier-removal starts a fresh window. Time pauses during saves, save errors, covering forms/dialogs and app backgrounding so the user does not lose Undo while it is unavailable. Screen-reader users get extra time, Android respects the accessibility timeout, and Reduce Motion uses a static indicator. `src/utils/countdown.ts` owns the pausable deadline independently of animation callbacks; disposal cancels old expirations. Delete-list copy now describes the timed Undo window. Existing list records, edit history and storage schema are unchanged.
- **Workpad:** Smart Entry's modal and Type/Edit toolbar entry are removed (`SmartInputSheet.tsx` deleted; recoverable from Git). `CalcDisplay.tsx` now keeps a native single-line equation field mounted. Users tap/drag to position a real caret or select text, then use the existing calculator keys to insert/replace/backspace there. The phone's second keyboard is suppressed. Completed equations remain above the large answer; the answer clears only when the equation actually changes. Pressing equals evaluates the edited expression, while ordinary digits after a result still start a fresh calculation. Clear exits editing; history recall also ends the old edit session.
- `src/utils/calc/equationEdit.ts` provides selection clamping, insertion/deletion and caret-aware fraction entry. The established parser/evaluator remains the calculation source of truth; incomplete or invalid edits remain visible with an error instead of silently calculating an earlier value. History, result formats, precision, rounding and copy still use the existing paths.
- Retained natural-width fitting and the minimum 32/28-point text sizes. Native editing owns caret scrolling; web follows the tail only when the equation is not focused. Rapid keypad edits update a synchronous draft ref, avoiding stale render-state input loss. Native focus must not force the caret to the end before the tap chooses its position.

Validation: lint, TypeScript and **150 automated tests** passed, including decimal insertion into `153in - 135in`, mid-string replacement/backspace, fractions, invalid edits, rapid entry, deadline expiry, pause/resume and disposal. Browser checks confirmed `153.5in - 135in = 18 1/2in`, real tap-to-caret deletion/reinsertion, fraction insertion into the first operand, all 30 rapid middle-of-equation digits at 320×568, and normal long-entry tail following at 390×844. Removal UI checks covered countdown disappearance, successful Undo, and paused Undo surviving a covering note form. Testing used a separately created temporary browser list; pre-existing lists were not edited. The current iOS Expo Go bundle compiled successfully (HTTP 200); device cursor/selection-handle behavior, rapid taps, VoiceOver and native background/resume remain phone acceptance checks.

Next: user tests these two changes through the existing Expo Go session (`exp://192.168.1.125:8081` on this LAN), then requests any further changes or a save/push/release. Older sections below describe historical UI and checks; this section supersedes their Smart Entry and indefinite-Undo descriptions.

## Local field-test polish — September 19, 2026 (not released)

**Use the current 0.9.2 checkout:** `Documents/Coding/ElectricianToolbox (under the owner's user profile)`, branch `fix/reliability-and-ux`, starting HEAD `2fcb320f976ca9318c759970330f49be20abac83`. The August 20 `electrician-toolbox-review` checkout is older and must not be used as the baseline. Its earlier local edits were left untouched. The preview on port 8081 was switched to this current checkout.

The following changes are local and awaiting the user's review; no commit, push, update publication, version bump or new phone build was made. The installed-release receipt remains **0.9.2 (8)** below; these preview changes are not in that build.

- `src/components/workpad/CalcDisplay.tsx` and `src/utils/calc/display.ts`: text is measured at its natural size, then shrinks to a readable minimum (32 points normally, 28 in the compact layout) before horizontal scrolling. New entries follow the latest digits and respect Reduce Motion. The user rejected the extra Expand button/swipe instruction; both are removed. Edit still exposes the full equation, and the existing details sheet retains error/rounding explanations. Display/keypad geometry stays reserved, and answers return to large text when they fit.
- `src/screens/bending/MeasurementKeypad.tsx` and `src/utils/bending/measurementEntry.ts`: one combined inches display, Clear, backspace, frac and Done. The user rejected always-visible Whole/Top/Bottom fields. Now frac temporarily replaces the digit keys with the same eight choices as Workpad (`src/utils/calc/fractions.ts` is shared with `CalcKeypad.tsx`). Selecting a fraction returns to digits; another selection replaces the fractional part. Back leaves the measurement unchanged. Custom fraction alone shows Top/Bottom fields, operated by the existing in-app pad so no second keyboard covers the sheet. Backspace removes a picked fraction before deleting whole-inch digits. Cancel discards the draft; required empty/invalid values cannot save. Opening or cancelling never rounds or rewrites an existing decimal/fraction.
- `src/screens/bending/SuiteScreen.tsx`: connects the new entry sheet without replacing the current shared preference store or its load/save recovery. Blank optional first-mark positions still restore relative marks.
- `src/screens/bending/BendPreview.tsx`, `StubPreview.tsx` and `previewStyles.ts`: numerical answers and applicable absolute mark positions now appear before preview controls and the pipe. The stub summary keeps target minus deduction visible. Existing calculations, feasibility warnings, geometry, mark references and guide animations are unchanged.
- `src/utils/bending/measurementEntry.test.ts`, `src/utils/calc/display.test.ts` and `package.json`: seven entry-model and two display-sizing tests added to the existing test command (140 total).

All new controls use live `defineStyles` colors, shared `FeedbackPressable` feedback and semantic action/inverse-text colors. Preserve the current Studio/Jobsite theme architecture; do not restore the old static palette or bevel effects. Existing storage formats and release configuration are unchanged.

Validation: lint, TypeScript and all 140 automated tests pass. Latest browser checks at 390×844 and 320×568 verified shrinking before scrolling, manual scrolling, restored large answers, full equation editing, common-fraction selection/replacement, custom 7/32 entry and Cancel. Earlier checks covered empty validation, answer-first offset and stub layouts, and Forest/System-light plus Jobsite Yellow/dark appearances. Native iPhone behavior, safe-area handling, touch scrolling and VoiceOver still require device acceptance. An existing React Native Web warning about the `accessible={false}` SVG attribute was observed before these changes; no unrelated icon change was bundled here.

Expo Go preview was restarted explicitly with `expo start --go --lan --port 8081` from this checkout. It advertises `exp://192.168.1.125:8081` (local-network address, not a permanent release link). The iOS manifest reported app 0.9.2 / SDK 57; its native bundle compiled and returned HTTP 200. A temporary QR is at `.expo/expo-go-preview.png` (ignored by Git). The user must open it on the phone; a running server and successful bundle do not prove device connectivity or installation. No dependency upgrades or phone build were made.

### Rapid-input follow-up (same local preview)

The user reported a per-digit size flash and missed taps on the phone once shrinking began. The display invalidated its measurement on each text change, rendering at scale 1 before measuring/shrinking again; it also remounted its hidden measuring text and restarted animated scrolling from two paths. `CalcDisplay.tsx` now keeps the measuring element mounted, retains the settled scale until the next measurement, and stores widths in refs so unchanged scale does not trigger another render. Scroll requests are coalesced into one non-animated follow per frame with cleanup on unmount; keypad handling and calculation state were not changed.

Lint, TypeScript and **142 tests** pass, including new pending-measurement and uninterrupted-entry regressions in `display.test.ts` and `entry.test.ts`. Browser checks retained all 30 digits during rapid double-click bursts at 390×844, all 20 digits at 320×568, and all 30 rapid backspaces before returning to normal-sized entry. This verifies the browser, not iPhone touch timing; the user's native fast-typing recheck is still pending. The existing Expo Go session remains active; no save/push/release was requested.

Next objective: user reviews these fixes against phone field notes, then decides whether to save/push/build. A physical bender animating around the conduit is **not implemented**. If approved later, prototype an optional 90° “Watch bend” view first, with a deliberate pause/replay and accurate arrow alignment; do not imply that a generic illustration validates every bender shoe.

## Current repair checkpoint — September 14, 2026

The Studio/Jobsite appearance milestone is accepted on main at `cd7fc24`. Current repairs are isolated on `fix/reliability-and-ux`, based on that commit. They have not been merged into main. The current checkout is `Documents/Coding/ElectricianToolbox (under the owner's user profile)`.

The repair addresses keypad measurement scaling, signed zero-foot input, load/save recovery, previous-board access, list navigation/Undo/sharing, Fill Guide draft preservation, complete Trade Talk browsing, adaptable home cards, shared headers/icons/fields, and tap targets. The scope excludes Ohm's law, movable widgets, billing, and account sync.

Use [the reliability test plan](RELIABILITY_TEST_PLAN.md) for the current checks, remaining upstream dependency advisories, and phone acceptance. The current suite contains 131 tests. Compatible Expo SDK 57 patch versions are applied. [The style guide](STYLE_GUIDE.md) is the visual source of truth; [the electrical reference register](ELECTRICAL_REFERENCE_REGISTER.md) records scope and source-edition gaps honestly.

The repair source is saved and pushed at `1a07fe8d3883e27041991168f3df049c5cb60cf4`. The user requested another installed iPhone build for field testing on September 14. Version 0.9.2 selects a new appVersion-policy update runtime for the native dependency maintenance changes. The existing `preview` profile, app identity, registered-device signing and remote build-number increment are retained.

Release preparation changes only app/package version metadata and documentation. The preceding repair validation passed lint, TypeScript, 131 automated tests, 15 browser flows, 33 route/viewport checks and 110 themed-screen checks; Expo Doctor passed 21/21 and native JavaScript exports succeeded. Release metadata consistency and the resolved Expo configuration were checked before upload. Actual phone installation, native interactions and offline field acceptance remain device checks. The older September 8 receipts below are historical and do not include these repairs or themes.

## Previous iPhone field-test build — 0.9.2 (8)

The requested internal iPhone build finished successfully on September 14, 2026. Install it using [the exact build page](https://expo.dev/accounts/brokecoderlabs/projects/electrician-toolbox/builds/aeb8979f-41a3-43fd-8fea-31b0d0eed15c), opened in Safari on the previously registered iPhone. Install over the existing Electrician Toolbox app to preserve its local data; do not delete the app first.

| Item | Verified value |
| --- | --- |
| Build ID | `aeb8979f-41a3-43fd-8fea-31b0d0eed15c` |
| EAS status | `FINISHED` |
| App version / iOS build / runtime | `0.9.2` / `8` / `0.9.2` |
| Source commit | [5ec92d36aa8c90ef8d558f693c088ece7e567089](https://github.com/VegaDesigns/electrician-toolbox/commit/5ec92d36aa8c90ef8d558f693c088ece7e567089) |
| Branch | `fix/reliability-and-ux`, saved and pushed; main remains at `cd7fc24` |
| Profile / channel / distribution | `preview` / `preview` / `INTERNAL`, physical iPhone |
| App identity | `com.brokecoderlabs.electriciantoolbox` |
| Signing | Existing remote ad hoc certificate and profile reused, including the registered iPhone |
| Started / completed | September 14, 2026, 14:22:09 UTC / 14:28:15 UTC |
| Installer verification | HTTP 200; IPA size 12,140,524 bytes, checked at 14:28:53 UTC |

The uploaded source was clean and already pushed before the build. This receipt is a documentation follow-up; it does not change the built app. No store submission or JavaScript update publication was performed.

On the phone, first confirm that existing lists, saved calculations and theme settings survive the update. Then test a cold launch in airplane mode, calculator input, list editing/Undo, Fill Guide drafts, navigation, native sharing and buttons. The completed build and downloadable artifact are verified; installation and field behavior remain the user's device acceptance.

## Historical September 8 build receipt

As of September 8, 2026. Bending release code is committed and pushed. Internal iPhone field-test build 0.9.1 (6) finished successfully and is ready to install; see the release receipt for its exact source.

## 1. Start here

The user approved saving and pushing the bending milestone, creating a new internal iPhone build, and updating this handoff. This release is for field testing, not App Store submission or a redesign. Future fixes should follow the user’s field observations.

- Product: a fast, offline-first electrician’s field toolkit. Helper-friendly on the surface, useful to an experienced mechanic underneath.
- Current focus: the Bending Suite, now implemented with seven bend workflows.
- Latest milestone: extend the approved 90° screen’s simplified information layout and visual treatment to the other six bends.
- Current state: local preview is working; lint, type checking and 86 automated tests passed again during release preparation.
- Release status: code committed and pushed as d0bf385; version 0.9.1, iPhone build 6 is FINISHED on EAS with an installable IPA artifact. Installation on the user's phone and field acceptance remain unverified.
- Next objective: install build 0.9.1 (6), verify saved work and offline behavior, then collect specific field-test observations and agree on the smallest useful fixes.

README has been updated to describe the implemented tools and the 0.9.1 field-test workflow. This handoff remains the detailed project-state reference.

## 2. Workspace, version control and app identity

| Item | Current value |
| --- | --- |
| Local repository | `archived August checkout (not active)` |
| Git remote | [VegaDesigns/electrician-toolbox](https://github.com/VegaDesigns/electrician-toolbox) |
| Working branch | `feature/home-navigation` |
| Bending release source | [d0bf3852e70254754e4d757877f114c9113e0c98](https://github.com/VegaDesigns/electrician-toolbox/commit/d0bf3852e70254754e4d757877f114c9113e0c98) — Add polished Bending Suite and prepare 0.9.1 field-test release |
| Previous pushed checkpoint | `32b0815be0e24ccfc7870d23f41c9aff64bd9a78` — Polish Jobsite Lists for field testing with notes, quantities and swipe actions |
| Previous checkpoint date | September 7, 2026, 22:00:29 EDT |
| Upstream state | Release source d0bf385 pushed successfully to origin/feature/home-navigation. Final build-receipt documentation is a follow-up commit; the app source remains d0bf385. |
| App name / version | Electrician Toolbox / 0.9.1 |
| iOS bundle ID / Android package | `com.brokecoderlabs.electriciantoolbox` |
| Expo owner | `brokecoderlabs` |
| EAS project | `412fb0c1-3331-4880-b7ee-a5c298810996` |
| Local preview | [Bending Suite](http://localhost:8081/bending) |
| Server at inspection | Port 8081 reported `packager-status:running` |

Earlier checkpoints: `de328f6` (Panel Colors polish), `6087e83` (Workpad polish), `c5e5e0c` (Job Board), `cf57f84` (Wire Guide and Trade Talk).

The user prefers a reviewable local/Expo Go preview before approving a save and push. This milestone is approved. Preserve existing user work and the new bending implementation; do not restore the old placeholder.

## 3. Architecture

### Application structure

Expo SDK 57 / React Native 0.86.2 / React 19.2.3 / TypeScript. Expo Router provides file-based routes. The web build uses React Native Web and static output. The app is portrait-oriented; iOS tablet support is disabled in configuration.

| Layer | Responsibility and entry points |
| --- | --- |
| Navigation | [app/_layout.tsx](../app/_layout.tsx) wraps routes with gesture handling, safe-area support and a light status bar. Native back-swipe gestures are disabled. |
| Toolbox home | [src/screens/home/HomeScreen.tsx](../src/screens/home/HomeScreen.tsx) presents square tool tiles. Features stay separate behind their own routes. |
| Feature screens | [src/screens/](../src/screens) owns each tool’s UI and local screen state. |
| Reusable UI | [src/components/](../src/components) contains Workpad components and shared Fill Guide controls. |
| Calculation/domain logic | [src/utils/](../src/utils) contains independently testable calculation, formatting, validation and list models. |
| Persistence | [src/utils/storage/](../src/utils/storage) uses AsyncStorage. Bending currently manages its own storage inside SuiteScreen. |
| Styling | [src/theme/color.ts](../src/theme/color.ts) and [src/theme/effect.ts](../src/theme/effect.ts) provide shared colors and raised/recessed effects; feature style files compose them. |
| Build and checks | [package.json](../package.json), [app.json](../app.json), [eas.json](../eas.json) and [.github/workflows/ci.yml](../.github/workflows/ci.yml). |

The inspected implementation uses local domain logic and on-device storage, not a shared server-backed data model. Accounts, cross-device sync, subscriptions/paywalls and the proposed AI code-reference tool are not implemented in this working state.

### Implemented tools

| User-facing tool | Route | Screen |
| --- | --- | --- |
| Workpad | `/workpad` | [src/screens/workpad/WorkpadScreen.tsx](../src/screens/workpad/WorkpadScreen.tsx) |
| Panel Colors | `/panel-colors` | [src/screens/panelColors/PanelColorsScreen.tsx](../src/screens/panelColors/PanelColorsScreen.tsx) |
| Jobsite Lists | `/job-board` | [src/screens/jobBoard/MaterialListsScreen.tsx](../src/screens/jobBoard/MaterialListsScreen.tsx) |
| Fill Guide — conduit | `/conduit-fill` | [src/screens/conduitFill/ConduitFillScreen.tsx](../src/screens/conduitFill/ConduitFillScreen.tsx) |
| Fill Guide — box | `/box-fill` | [src/screens/boxFill/BoxFillScreen.tsx](../src/screens/boxFill/BoxFillScreen.tsx) |
| Wire Guide | `/wire-guide` | [src/screens/wireGuide/WireGuideScreen.tsx](../src/screens/wireGuide/WireGuideScreen.tsx) |
| Trade Talk | `/trade-talk` | [src/screens/tradeTalk/TradeTalkScreen.tsx](../src/screens/tradeTalk/TradeTalkScreen.tsx) |
| Bending | `/bending` | [src/screens/bending/SuiteScreen.tsx](../src/screens/bending/SuiteScreen.tsx) |

Legacy caution: [app/previous-job-board.tsx](../app/previous-job-board.tsx) still exposes [src/screens/jobBoard/JobBoardScreen.tsx](../src/screens/jobBoard/JobBoardScreen.tsx). That older board is not the active Jobsite Lists experience. Its route/storage have not been removed in this milestone.

### Bending data flow

1. SuiteScreen keeps the selected bend, per-bend input drafts, bender settings, modal state and copy feedback.
2. `parseInches()` accepts decimal and fractional measurements. `calculate()` returns either a structured Result or an error.
3. Result holds distances, mark positions, angles, alignment references, instructions, warnings and method information.
4. StubPreview draws/animates the 90° workflow. BendPreview + BendDiagram render the other six.
5. `bendPresentation()` organizes the calculated instructions into four guide steps without changing the math.
6. Clipboard copies the layout instructions. AsyncStorage retains setup/drafts.

Key persistence details:

- Bending key: `bending-suite-v1`; payload contains `settings`, `bend` and `drafts`.
- Settings: EMT size, editable deduction, precision and field/geometry calculation mode.
- Default: ¾″ EMT, 6″ deduction, nearest 1/16″, field multipliers.
- Drafts are separate for each bend and retained when switching tools.
- Writes are serialized. A failed load blocks automatic replacement of the previous stored setup; errors expose a retry action.
- Guide step, Mark it/Finished selection and copy feedback are transient.
- Other versioned storage keys include `electrician-toolbox:calc-history:v1`, `preferences:v1`, `panel-colors:v1`, `material-lists:v1`, `job-board:v1`, `wire-guide:v1` and `trade-talk:v1` (all with the `electrician-toolbox:` prefix).
- Preserve saved user work when changing schemas; do not clear app storage as a routine debugging step.

## 4. Files included in this milestone

This covers the whole bending milestone relative to 32b0815, including release metadata and documentation, not just the final UI pass.

### Modified files

| File | Change |
| --- | --- |
| [app/bending.tsx](../app/bending.tsx) | Route now loads SuiteScreen instead of the placeholder. |
| [src/screens/home/HomeScreen.tsx](../src/screens/home/HomeScreen.tsx) | Bending tile changed from COMING SOON to NEW; subtitle is “Bend marks and pipe layouts.” |
| [package.json](../package.json) | Version 0.9.1; added react-native-svg 15.15.4 and bending tests to the explicit test script. |
| [package-lock.json](../package-lock.json) | Dependency lock changes for SVG support; root version 0.9.1. |

Additional release changes: [app.json](../app.json) sets app version 0.9.1 (and therefore the appVersion-policy update runtime); [README.md](../README.md) now describes the current tools instead of the old placeholder.

### Added files

| File | Responsibility |
| --- | --- |
| [src/screens/bending/SuiteScreen.tsx](../src/screens/bending/SuiteScreen.tsx) | Seven workflows, measurement sheets, settings, Help, copy and saved drafts. |
| [src/screens/bending/StubPreview.tsx](../src/screens/bending/StubPreview.tsx) | Approved 90° preview, fixed-mark animation and compact equation. |
| [src/screens/bending/BendPreview.tsx](../src/screens/bending/BendPreview.tsx) | Shared non-stub controls, guide steps, result, copy, optional end-mark strip and notices. |
| [src/screens/bending/BendDiagram.tsx](../src/screens/bending/BendDiagram.tsx) | Other six pipe diagrams, dimensions, hollow ends, shading and highlighted guide marks. |
| [src/screens/bending/previewStyles.ts](../src/screens/bending/previewStyles.ts) | Shared preview appearance used by both stub and non-stub screens. |
| [src/screens/bending/suiteStyles.ts](../src/screens/bending/suiteStyles.ts) | Screen, card, input and modal styles. |
| [src/utils/bending/bending.ts](../src/utils/bending/bending.ts) | Measurement parsing/formatting, defaults, supported bends and calculation rules. |
| [src/utils/bending/stubPreviewGeometry.ts](../src/utils/bending/stubPreviewGeometry.ts) | Fixed material-point geometry for the stub animation. |
| [src/utils/bending/presentation.ts](../src/utils/bending/presentation.ts) | Four-step presentation models, summary wording and concise notices. |
| [src/utils/bending/bending.test.ts](../src/utils/bending/bending.test.ts) | Calculation and input regression coverage. |
| [src/utils/bending/geometry.test.ts](../src/utils/bending/geometry.test.ts) | Stub anchor/bounds, ideal geometry and guide-content/order regressions. |
| [docs/bending-methods.md](../docs/bending-methods.md) | Sources, method assumptions, diagram limitations and native-SVG lessons. |
| [docs/PROJECT_STATE_HANDOFF.md](../docs/PROJECT_STATE_HANDOFF.md) | Project handoff and release/build record. |

### Removed placeholder files

The old tracked files `src/screens/bending/BendingScreen.tsx` and `src/screens/bending/styles.ts` were the coming-soon implementation. Their replacement is intentional; their prior versions remain in Git.

No other widget implementation was modified by the latest bending UI rollout.

## 5. Approved decisions and calculation boundaries

### Information layout

- Measurements come before the pipe preview.
- One top control row: Mark it / Finished, OR four guided steps after tapping Guide me. Never both rows together.
- One primary result summary with Copy; no second oversized result card repeating it.
- The stub summary shows target − deduction = bend mark.
- Other bends emphasize the required mark spacing or reference distance.
- One contextual instruction is visible at a time. Full steps, unrounded values, estimated shrink and source details remain in Help.
- Optional Mark location input adds absolute end measurements. These use wrapping native text below the diagram, not crowded SVG labels.
- Generic “EMT · Hand bender” setup wording. Manufacturer names remain only where source attribution/reference links are appropriate.

### Seven bend workflows

These describe the implementation, not a guarantee of physical fit. See [docs/bending-methods.md](../docs/bending-methods.md) before changing a rule.

| Workflow | Rule/meaning that must remain intact |
| --- | --- |
| 90° stub-up | Target outside height minus the verified bender deduction. Example: measure 10″, come back 6″, arrow on the 4″ mark. |
| Offset | Height × selected multiplier = distance between marks. The user chooses the first mark location. Example: 6″ at 30° gives 12″ spacing. |
| Rolling offset | True offset combines rise and sideways travel; spacing uses that combined length. Preserve the roll-plane angle measured from vertical. |
| 3-point saddle | Separate saddle field method, not the ordinary offset multiplier. Center 45°: spacing 2.5 × height each side, correction 3/16 × height. Center 60°: spacing 2 × height, correction 1/4 × height. Center notch FIRST, then arrow-aligned returns. |
| 4-point saddle | Two offset pairs separated by user-entered distance between inner marks. That distance is NOT clear obstacle width. |
| Back-to-back 90s | Measure from the outside back of an existing 90; align the star for the second bend. No stub deduction and no pipe-tip origin. |
| Box offset | Small two-bend offset; retain the warning that close marks may require a suitable box-offset tool. |

Additional boundaries:

- Bending lengths are inches only, normally displayed as tape-measure fractions. No feet/inches output.
- Precision options are 1/8″, 1/16″ and 1/32″. Calculation retains unrounded values; rounded main results use ≈.
- Supported ordinary angles: 10°, 22.5°, 30°, 45°, 60°. Three-point saddle center choices: 45° and 60°.
- Field offset multipliers: 6, 2.6, 2, 1.4, 1.2 respectively. Advanced geometry uses 1/sin(angle).
- Example regression: 3″ at 22.5° in field mode is 7.8″ unrounded, displayed approximately 7 13/16″ at 1/16″ precision.
- Offset shrink is estimated and is NOT silently added to the chosen first mark. Saddle center-location correction is a separate concept.
- 6″ is a common ¾″ EMT deduction, not a universal guarantee for every bender/material. Size prefills remain editable. Referenced 1¼″ EMT tools differ (11″ versus 12″).
- Keep the source-specific “Klein saddle field method” attribution in the calculation/help layer. Brand-neutral working UI does not mean erasing provenance.
- Only EMT hand-bender setup is modeled. No claim of support for every conduit material, powered bender, kick, segmented bend or developed cut length.

## 6. Design rules to preserve

### Across the app

- “Simple, easy to use, powerful underneath.” Prioritize helpers and working mechanics; advanced details are opt-in.
- Quick, one-handed field use. Use sufficiently large targets, legible contrast and safe-area-aware controls.
- Maintain stable layout while entering numbers or showing results. Avoid content appearing above a keypad and shifting touch targets.
- Keep active text inputs visible above the keyboard; use clear confirm/cancel actions.
- No swipe-to-home behavior. Use the top-left navigation arrow; retain intentional in-widget gestures.
- Keep tools separate in the square-tile home, with consistent visual language.
- Reuse theme tokens and shared effects. Avoid a different aesthetic for every widget.
- Personal color themes are a later whole-app initiative, not permission for a sweeping theme rewrite now.
- Preserve offline data, accessibility labels and meaningful error handling.
- Treat safety notices as concise context, not code-compliance certification.

Current palette: graphite `#12161B`, surfaces `#1D2430` / `#2A3442`, safety amber `#E0A526`, steel blue `#4D6A86`, primary text `#E8ECEF`, secondary text `#98A2AD`, muted rust clear/delete accent `#A6463A`.

### Bending preview specifics

- Pipe should look like metal conduit: subtle shading, hollow ends and a quiet graphite grid.
- Keep the diagram area fixed at 280 logical pixels high and keep finished shapes centered.
- The 90° animation pivots around the amber-marked material point, not a fixed tip with the pipe sliding toward the bottom edge.
- Stub geometry anchor is `STUB_MARK = { x: 180, y: 170 }` at material distance 130. Animation respects reduced motion.
- Only the stub currently animates. The other six switch between static marking/final-shape views. Guide images do not simulate every intermediate physical bend.
- Every SVG label must receive ONE complete string child. Splitting literals and interpolations caused overlapping text on iPhone.
- Use native wrapping text for longer instructions, fractions and end-mark lists.
- Dimensions are schematic: illustrative bend radius and spacing, not a calibrated bender simulation or guaranteed clearance.

### Established behaviors in other widgets

- Workpad: settings behind the cog, contextual interpretation, stable display/keypad and unit-aware results. Preserve history and saved preferences.
- Panel Colors: explicit Enter/Done submits a circuit; typing after submission starts a fresh entry. Five nearby circuits remain horizontally browsable. Color/phase is the hero; job presets and advanced setup stay secondary.
- Jobsite Lists: a fresh list per job, simple material quantities/checkoff and dash-prefixed notes. Notes overwrite; materials retain edit history with a small indicator. Swipe left reveals blue Finished, right reveals red Delete, with confirmation. Preserve timed Undo and keyboard-aware entry.
- Fill Guide: quick common selections with advanced options; wire quantities support direct entry and −/+ controls. Do not reopen those workflows as part of a bending fix.

## 7. Bugs, limitations and verification

### Open reports / known gaps

| Status | Item |
| --- | --- |
| Awaiting details | User says some things still need tweaking but has not supplied the new field-test list. Do not invent symptoms or assume all requested tweaks are calculation bugs. |
| Verification gap | The latest six-bend visual rollout was checked in the browser, including 390px and 320px widths. It has not been independently visually verified on the user’s physical iPhone by the assistant. |
| Physical validation pending | Verify actual bends with the user’s bender: deduction, minimum spacing, springback, saddle clearance and rolling direction. Passing software tests cannot establish physical accuracy. |
| Known limitation, not a newly reported bug | Only the stub animates; other bends show static views. All drawings are schematic. |
| Maintenance warning | Expo Doctor passed 20/21 checks. Its dependency-alignment check reports 10 newer SDK 57 maintenance patches; tested locked versions are retained for this field build. No warnings were suppressed. |
| Legacy cleanup deferred | Previous Job Board route/code/storage remain. Do not remove them or erase old user data during unrelated work. |
| Installation / field acceptance pending | EAS build 468f6cf3-1209-4a42-8251-ddb72cbb05bd FINISHED successfully with an IPA artifact. Version/runtime 0.9.1 includes native SVG; build 6 uses the profile containing the registered iPhone. Actual installation, retained user data and real-device behavior still need the user's confirmation. |

No additional reproducible, unresolved bending code defect was established in the latest completed UI pass. That is not a claim that the suite is bug-free.

### Fixed issues worth guarding against

- Repeated Mark it/Finished controls and duplicate result cards.
- Stub motion sinking toward the bottom rather than pivoting at the mark.
- Native SVG label fragments overlapping.
- Manufacturer-specific default setup wording presented as generic.
- Cramped labels at narrow widths.
- Guide state leaking when switching bend types; reselecting the same bend must not desynchronize its current guide view.
- Loss of optional end-location functionality while simplifying the screen.

### Last completed checks

- `npm run check`: ESLint, TypeScript and all 86 tests passed.
- iOS development JavaScript bundle: local server returned HTTP 200.
- Browser: all six non-stub layouts inspected; marking/final views, several guide transitions, small-phone layouts and Help checked.
- Fractional saddle location: 24 1/2″ obstacle center with 2″ height/45° center gave 19 7/8″, 24 7/8″, 29 7/8″ end marks; copy feedback worked. Temporary location input was restored to blank afterward.
- Native rendering, real hardware bending accuracy, successful installation on the user's phone and a full accessibility/device matrix remain field/release checks.

Lint, types and all 86 tests were rerun successfully for release preparation. Expo Doctor's patch-version warning is tracked separately; physical-device acceptance remains the user's field test.


### Release maintenance warning

Expo Doctor reported these expected/found patch versions: expo 57.0.20/57.0.15; expo-constants 57.0.17/57.0.13; expo-haptics 57.0.2/57.0.1; expo-linking 57.0.9/57.0.7; expo-router 57.0.19/57.0.15; expo-splash-screen 57.0.8/57.0.7; expo-system-ui 57.0.3/57.0.2; expo-updates 57.0.21/57.0.19; react-native 0.86.3/0.86.2; eslint-config-expo 57.0.2/57.0.1. These are a separate maintenance task, not included as an unreviewed dependency upgrade in this milestone.

## 8. Run, review and release notes

Node requirement: >=22.13.0. This Windows environment previously needed the bundled newer runtime; an older system Node 20 caused launch issues.

Known bundled Node directory:

`C:/Users/Cr_Ve/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin`

Local commands, from the repository:

```powershell
Set-Location "$env:USERPROFILE\Documents\Coding\ElectricianToolbox"
npm run check
npx expo start --go --lan --port 8081
```

If Metro is already running, reuse it rather than start a competing server. Check the installed Node version if startup fails. Prior agent runs needed approved access to the installed runtime when sandboxed commands reported EPERM.

Expo Go requires an app version compatible with the project’s Expo SDK. Reloading Expo Go/local web preview is not the same as updating an installed internal-distribution app.

[eas.json](../eas.json) has internal `preview` distribution on the preview channel and a separate production profile/channel. App runtime policy is currently `appVersion`. This release bumps the app/runtime from 0.9.0 to 0.9.1 for the newly added native SVG dependency, while preserving the bundle ID and existing device data. Do not publish this native-dependent JavaScript as an OTA update to old 0.9.0 binaries. See [Expo runtime compatibility](https://docs.expo.dev/eas-update/runtime-versions/).

This checkpoint is approved for commit/push and an internal preview build. No production-channel update, TestFlight submission or App Store submission is part of this request.

## 9. Next objective and field-test handoff

Next objective: validate this Bending Suite in real use, then fix the user’s specific observations one piece at a time without expanding scope.

Suggested field notes for each issue:

- Bend type, EMT size and actual bender/tool.
- Entered dimensions, angle, precision and calculation mode.
- Which view/guide step was selected.
- Expected measurement or behavior versus what happened.
- Screenshot/video and phone model if it is visual or gesture-related.
- Actual measured result after bending, where applicable.

Priority order when feedback arrives:

1. Wrong or ambiguous reference/measurement, potential physical-fit issue, or lost saved data.
2. Keyboard obstruction, unreachable controls, label overlap or shifting layout.
3. Instructions that a helper cannot follow quickly.
4. Cosmetic refinements and optional animations, only after the above.

Before changing code, restate the field problem and proposed adjustment for agreement when the solution affects the workflow. Keep calculation changes separate from visual changes, preserve the tested examples and manufacturer caveats, and leave the next preview ready for review.

Deferred direction: user-selectable themes, subscription packaging, possible future Pro+ AI code-reference tool, and additional refinements to the other widgets. None of these replaces the immediate field-test objective.

## 10. Resume brief for the next session

Read this handoff and the bending methods document. The active repo is on feature/home-navigation; the seven-workflow bending milestone is committed and pushed as d0bf385, and internal iPhone build 0.9.1 (6) has finished successfully. Consult the release receipt for the exact source/build. Preserve the approved layout, saved drafts, generic hand-bender setup and inch/fraction results. The user is field-testing and will bring specific tweaks; ask for those observations rather than restarting the design. Future commits, updates and builds need their own user request.

## 11. Release receipt — 0.9.1

- Target: iOS internal/ad-hoc distribution, preview profile/channel, same app identifier and registered-device setup.
- Previous installed-build candidate: version 0.9.0, build 5, EAS ID e33012e6-a297-43c1-b172-9519e4ef295b, source 32b0815be0e24ccfc7870d23f41c9aff64bd9a78.
- Release code commit: [d0bf3852e70254754e4d757877f114c9113e0c98](https://github.com/VegaDesigns/electrician-toolbox/commit/d0bf3852e70254754e4d757877f114c9113e0c98), pushed to feature/home-navigation.
- EAS build ID: `468f6cf3-1209-4a42-8251-ddb72cbb05bd`.
- Version / iOS build number / runtime: `0.9.1 / 6 / 0.9.1`.
- Profile / channel / distribution: `preview / preview / INTERNAL`; physical iPhone, not simulator.
- EAS status: `FINISHED`; installable IPA artifact returned. Source commit, app version, build number and runtime verified against the EAS build record.
- Download availability verified: HTTP 200; IPA artifact size 12,193,328 bytes. This does not substitute for installing and testing on the physical phone.
- Completed: September 8, 2026, 06:35:40 UTC (02:35:40 EDT). Cloud build duration was approximately 5 minutes 43 seconds.
- Successful installation on the user's phone has not been claimed; the install link is ready for the user.
- Submitted: September 8, 2026, 06:29:58 UTC (02:29:58 EDT).
- Build and installation page: [Open this exact iPhone build](https://expo.dev/accounts/brokecoderlabs/projects/electrician-toolbox/builds/468f6cf3-1209-4a42-8251-ddb72cbb05bd).
- Expo-reported build expiration: September 22, 2026, 06:29 UTC. This is separate from the signing certificate/profile expiration.
- Signing: existing remote credentials reused with `--freeze-credentials`; the selected profile contains the registered iPhone. No new Apple login, device registration, certificate or provisioning-profile mutation was performed. Non-interactive EAS did not revalidate those credentials against Apple’s portal.
- Remote build-number management incremented 5 to 6. The legacy local `ios.buildNumber` value in app.json is ignored by EAS; the build receipt is authoritative.
- The follow-up handoff commit records the build result; it does not change the app source uploaded from d0bf385.
- No store submission or JavaScript OTA publication requested or performed.

### Installation and first field check

The build is FINISHED. Open its installation page in Safari on the registered iPhone and use Install. Install over the existing Electrician Toolbox app rather than deleting it first; local lists, history and preferences should not be intentionally erased for this update.

After installation, confirm that Bending opens, try a 10″ stub with a verified 6″ deduction (4″ mark), and check the 6″ / 30° offset example (12″ spacing). Check existing saved lists/history and reopen the app offline. These checks are for the user; successful installation and physical bending accuracy cannot be claimed from a cloud build alone.

## 12. Follow-up field-feedback work — local preview, not released

After installing build 6, the user requested simpler typed measurement entry, unchanged common angle choices, clearer optional first-mark placement, a more obvious guide entry point, and animated multi-bend instructions. The local working tree now implements these changes. Offset-family guides separate Place, Space, Bend 1, Flip, Bend 2 and Check (rolling includes its initial measurement/plane step). Saddles show individual bend stages, preserving center-first ordering for three-point saddles. New guideGeometry and useGuideMotion modules support the illustrative animations and reduced motion. The existing calculator and storage schemas are unchanged.

These follow-up edits are not in the build-6 release receipt above; no commit, push, update publication, or new iPhone build has been performed for them. Review the local preview, then validate native rendering and motion on iPhone before release.

Follow-up visual refinement: optional placement is now a quiet single text row (First mark or Obstacle center, marked optional). The guide entry is a muted text link above the diagram. Amber callout backgrounds and explanatory subtitles were removed at the user’s request; entry dialogs and guide behavior are retained.

Optional location clarification: empty locations use the dashed add control; populated locations use a solid row with the tip measurement and a separate Edit button. Actual calculated mark-from-tip measurements appear in amber badges below the diagram when a location is present. Number-only circles were removed from the pipe. Calculations and storage schemas remain unchanged.

## 13. Approved five-part UX and fit review

Implemented the user's approved review: guide below Mark it/Finished; labeled Toolbox navigation and explicit Change bend selector; shared controls/motion across all seven bends; prominent fit screening and smaller-angle suggestions; consistent check steps, Previous/Next/Restart, readable callouts and input-change resets. Radius screening is a warning against documented reference shoes, not universal physical validation. Displayed zero/colliding marks are withheld. See bending-methods.md and feasibility.ts for assumptions and limits. Existing user drafts and settings remain on the same storage schema. This work is not in iPhone build 6; see the new release checkpoint below.

## 14. Follow-up iPhone field build — September 8, 2026

The user explicitly approved saving, pushing and creating a new iPhone build after the completed Bending Suite review. This checkpoint includes all follow-up work in sections 12–13. ESLint, TypeScript and all 92 tests passed; all seven guides were walked through at phone widths. Native iPhone rendering, retained local data, offline operation and physical bender fit remain field checks.

Release target: the existing internal/ad-hoc iOS preview profile and preview channel, version/runtime 0.9.1, with remotely managed build number 7. The existing bundle identifier, saved-data schemas and registered-device signing setup are retained. Source was committed and pushed to feature/home-navigation before upload. The user explicitly authorized uploading the source to Expo/EAS after the initial automatic approval rejection. Existing credentials were reused with --freeze-credentials. No App Store or TestFlight submission and no OTA publication are included.

### Build 7 receipt

- Source commit: [4c9092afe961faa7c55318ad1ae0c6cd9b9b1fe0](https://github.com/VegaDesigns/electrician-toolbox/commit/4c9092afe961faa7c55318ad1ae0c6cd9b9b1fe0), pushed to feature/home-navigation.
- EAS build ID: c2e532de-64fc-4d50-982d-0820bfde310f.
- Version / build / runtime: 0.9.1 / 7 / 0.9.1.
- Profile / channel / distribution: preview / preview / INTERNAL, physical iPhone.
- Build page: [Install iPhone build 7](https://expo.dev/accounts/brokecoderlabs/projects/electrician-toolbox/builds/c2e532de-64fc-4d50-982d-0820bfde310f).
- Submitted: September 8, 2026, 14:12:13 UTC (10:12:13 EDT).
- Status: FINISHED, completed September 8, 2026, 14:17:57 UTC (10:17:57 EDT). Total elapsed cloud time was approximately 5 minutes 44 seconds.
- Installable IPA artifact returned. Download availability verified with HTTP 200 and content length 12,202,144 bytes. Version, build number, runtime and source commit match the release checkpoint. Successful installation on the user's physical iPhone is not claimed.
- Signing: existing remote certificate/profile reused, including the registered iPhone. Their reported expiration is August 21, 2027, 03:06 UTC. Non-interactive EAS did not revalidate the credentials against Apple's portal.
- Expo-reported build expiration: September 22, 2026, 14:12 UTC, separate from signing expiration.
- Install over the existing app without deleting it first. Confirm saved lists/history/preferences and reopen offline; installation and native/physical field acceptance remain the user's checks.
- The follow-up receipt commit changes documentation only; the build source is the commit above.
