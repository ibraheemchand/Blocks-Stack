# Plan: Block Stack as an Android app

This is the plan for version 1.0. The game was renamed **Blocks Stack** in version 1.1, and its app ID is now `com.blocksstack.game`.

## Where the rules come from

The first request mentioned a file called PROMPT.md. **It does not exist**, and nobody has read it. The rules below come from the original `index.html` and the owner's request.

| Rule | Value in index.html |
|---|---|
| First block | 100 x 100, height 24 |
| Block movement | Slides from -145 to +145, taking turns on two directions (x, z) |
| Speed | 130 + 3.5 per point, never more than 330 |
| Perfect drop | 4 or less from the centre, and still touching. Snaps into place, nothing is cut |
| Sliced drop | Only the overlapping part stays. The rest falls. The perfect streak goes back to 0 |
| Missed drop | No overlap: game over |
| Growing | From the 3rd perfect drop in a row, **every** further perfect drop adds 8 to the side being played, never above 100 |
| Score | +1 for each block that lands |
| Best score | Saved only when you lose with a higher score. Then the title says "New best!" |
| Sky | Blue from 0, peach from 15, night with white text from 30 |
| After losing | "Play again" is ignored for 450 ms |
| Saved on the phone | `stack-best`, `stack-muted`, `stack-vibration` |

## Versions

| Tool | Version | Source |
|---|---|---|
| Capacitor core, cli, android | 9.2.1 | npm registry |
| @capacitor/app | 9.0.3 | npm registry |
| Playwright | 1.66.1 | npm registry |
| Node | 26 (LTS). Capacitor needs 24 or newer | nodejs.org list; Capacitor "Environment setup" and "Updating to 9.0" |
| Java | 21 | `build.gradle` inside @capacitor/android |
| Android the app runs on | 8.0 or newer (API 26) | `variables.gradle` in the Capacitor template |
| Android the app is built for | 17 (API 37) | same file. The Android Gradle Plugin uses compileSdk as the target |
| Android Gradle Plugin / Gradle | 9.4.1 / 9.8.2 | Capacitor template |
| actions/checkout | v7.0.1 | git tags |
| actions/setup-node | v7.2.0 | git tags |
| actions/setup-java | v6.3.0 | git tags |
| actions/upload-artifact | v7.0.2 | git tags |

## Main choices

- **One game file.** `index.html` stays in the main folder. A script copies it to `www`, which is not saved in Git.
- **One extra plugin: @capacitor/app.** It passes the Android back button to the game and can close the app.
- **No vibration plugin.** The game's own vibration code works in Android once the VIBRATE permission is there.
- **No splash or icon tool.** Android 8 and newer can use vector drawings. A small script makes them from one SVG.
- **The `android/` folder is saved in Git.** Capacitor treats it as source code. Build results are not saved.
- **Permission:** only `VIBRATE`. We remove `INTERNET`, because the game is inside the app. Android tools also add one private permission, `com.blockstack.game.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. It gives no access to anything and the user is never asked.
- **Backup is off** (`allowBackup="false"`). The best score is not copied to Google Drive. Deleting the app deletes the score. Some phones may still copy it when moving directly to a new phone.
- **Text keeps its designed size** in the app, even if the phone uses very large text. Without this, buttons could be cut off.

## Back button

| Where you are | What back does |
|---|---|
| Playing | Pauses |
| Pause panel | Resumes |
| Settings | Closes Settings |
| Game over | Goes Home |
| Home | Leaves the app |

## Steps

1. Add `package.json`, the lockfile, `.nvmrc`, `.gitignore` and the copy script.
2. Write the tests for today's rules and run them on the original game.
3. Add tests that show each bug, then fix the bugs.
4. Add the Android code to `index.html`: back button, pause, status bar colour.
5. Create the `android/` project and change its settings.
6. Make the icon and splash from the SVG.
7. Add the GitHub Actions workflow.
8. Open the pull request. Say the APK works only after a green build is seen.
9. The owner tries the APK on a real phone with the checklist below.

## Files

- Change: `index.html`
- New: `package.json`, `package-lock.json`, `.nvmrc`, `.gitignore`, `capacitor.config.json`, `playwright.config.js`
- New: `scripts/build-web.mjs`, `scripts/make-icons.mjs`, `assets/icon.svg`, `tests/`, `android/`, `.github/workflows/android.yml`, `docs/PLAN.md`

## Bugs to fix

1. **Space key pauses instead of dropping.** After using the Pause button and resuming, the browser puts the focus back on that button. The next Space press opens the pause panel again.
2. **A leftover fast tap can close the result screen.** "Play again" ignores taps for 450 ms after losing, but "Home" does not.
3. **Pause can be lost.** If the game goes to the background in the short moment while the pause panel is closing, it resumes in the background.
4. **The game freezes on old web engines.** Drawing clouds uses `roundRect`, which needs Chrome 99. Without it, drawing stops for good.
5. **Side and panel edges.** The left and right screen edges, and the pause panel, ignore the phone's safe areas.
6. **Space can lose the game.** Space or Enter in the instant the pause panel closes started a new game. (Found while coding.)

Changes needed only for the app: sound is stopped in the background, text size is fixed, and status bar icons change colour with the sky.

## Looked at, not changed

- Restart and Quit do not save a new best score. Only losing does. This may be on purpose, so the owner should decide.
- A second finger is ignored while the first is still down. The code asks for this.
- The text colour changes a moment before the sky does.
- The sideways layout is too narrow in a very small sideways window. The app is locked to portrait.

## Risks

- No Android SDK can be installed in the cloud environment. The APK is built only in GitHub Actions.
- Tests use desktop Chromium, not a real phone.
- Phones with an Android web engine older than version 87 may look wrong. Updating "Android System WebView" fixes this.
- With a web engine older than version 140, the status bar area stays light blue, so its white icons are hard to read at night (from 30 points). The same update fixes this.
- A tablet may still ignore portrait if the user changes its display settings. Small floating windows can also have other shapes.
- Debug APKs from different builds can have different signatures. You may need to uninstall the old one first, which deletes the best score.
- `com.blockstack.game` is a placeholder. Change it before publishing. It cannot be changed afterwards.

## Requirements and tests

| Requirement | Test |
|---|---|
| Perfect, sliced, missed | Put the block at an exact place, tap, check size, score and streak. Also check 4 and 4.01 |
| Growing and the 100 limit | Three perfect drops from 80 give 88. From 96 gives 100. At 100 it stays 100 |
| Pause, resume, restart, quit, play again, home | Tap each button and check the screen |
| Frozen while paused | Move the fake clock 5 seconds. Nothing moves |
| Buttons never drop a block | Tap every button and check that the tower did not change |
| 450 ms rule | Tap at 449 ms: nothing. At 450 ms: new game. Same for Home |
| Settings and best survive reload | Change them, reload, check |
| No storage | Make storage fail, play a full game |
| Screens fit | Every screen at 360x640 and 412x915, with and without a fake notch |
| No console errors | Checked after every test |
| Back button | Fake Capacitor, all five cases |
| Pause in background | Fake "hidden" event and fake Android pause event |
| Vibration on and off | Fake vibration, check the calls |
| Status bar colour | Fake Capacitor, check at score 29, 30 and after Home |
| Android settings | Read the project files: name, ID, portrait, permission |
| Permissions in the APK | GitHub Actions reads the finished APK |
| Works from file:// | All tests open the file directly |

**Cannot be tested automatically. Try on a phone:**
- [ ] It installs, and the icon and splash look right
- [ ] It works in airplane mode
- [ ] You can feel vibration, and it stops when switched off (not with the phone on silent, where it never vibrates)
- [ ] The real back button and back swipe work
- [ ] Nothing is under the camera, status bar or gesture bar
- [ ] Status bar icons are readable by day and by night
- [ ] It stays in portrait
- [ ] Leaving the app pauses the game and stops sound
