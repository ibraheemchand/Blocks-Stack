# Blocks Stack

A one-tap stacking game. It runs in a browser and as an Android app.

The whole game is one file: `index.html`. That is the only copy to edit.

## Play in a browser

Double-click `index.html`. Nothing needs to be installed.

## Coins and skins

Each perfect drop earns 1 coin. Coins unlock block skins on the Skins screen. To change prices or colours, or add a skin, edit `SKINS` near the top of the script in `index.html`. Don't change the `id` of a skin that is already published, because phones use it to remember what the player owns.

## Run the tests

You need [Node.js](https://nodejs.org) 24 or newer (this project uses 26). In a terminal, in this folder:

```
npm ci
npx playwright install chromium
npm test
```

The first two commands are only needed once. Get the project with Git or GitHub Desktop, not with "Download ZIP": one test needs Git.

`npm ci` may warn about 5 vulnerabilities. They are in a build tool, not in the app. Don't run `npm audit fix --force`, because it installs a very old version.

## Get the Android app

**Easiest: let GitHub build it.** Every pull request does this by itself.

1. On GitHub, open the **Actions** tab and choose the newest **Test and build APK** run with a green tick.
2. At the bottom, download **blocks-stack-debug-apk** and unzip it.
3. Copy `app-debug.apk` to your phone and open it. Android asks you to allow installing from this source.

If Android refuses to install a newer build over an older one, uninstall the old app first. This deletes your best score.

**On your own computer:** install [Android Studio](https://developer.android.com/studio), then run:

```
npm ci
npm run sync
npx cap open android
```

Press the green Run button in Android Studio. Run `npm run sync` again each time you change `index.html`.

## Release a new version

Release builds are signed with one permanent key. Android only installs an update over the old app when the key is the same, so players keep their coins and best score.

**Once, before the first signed release:**

1. In a terminal, in this folder, run:
   ```
   powershell -ExecutionPolicy Bypass -File scripts/make-signing-key.ps1
   ```
   Choose a long password with only English letters and numbers. The key is saved in `BlockStack-signing` in your user folder, and copied so that you can paste it.
2. On GitHub, open **Settings > Secrets and variables > Actions** and add two **repository secrets**:
   - `SIGNING_KEY`: paste what the script copied
   - `SIGNING_PASSWORD`: the password you chose
3. **Back up the key file and the password** in two safe places. If you lose them, nobody can ever update the installed game. Never share them or add them to this project.

**For each release:**

1. In `android/app/build.gradle`, raise `versionCode` by 1 and change `versionName`. Merge that into `main`.
2. On GitHub, open **Actions > Build signed release > Run workflow**, and keep the branch on `main`.
3. Download **blocks-stack-release-apk** from the finished run, try it on a phone, then attach it to a new GitHub release.

The test build (`blocks-stack-debug-apk`) uses another key, so uninstall it before installing a signed release. Version 1.0 was called Block Stack and is a separate app: it stays installed next to Blocks Stack, and its best score does not move over.

## Change the icon

Edit `assets/icon.svg`, then run `npm run icons`.

## Change the app ID

The app ID is `com.bloxivo.game`. Players don't normally see it, so it does not need to match the name. Don't change it after releasing: Android would treat the game as a new app, and players would lose their coins and best score. To change it before that, choose your own ID. Replace it in all of these places:

1. `capacitor.config.json`: `appId`
2. `android/app/build.gradle`: `namespace` and `applicationId`
3. `android/app/src/main/res/values/strings.xml`: `package_name` and `custom_url_scheme`
4. `android/app/src/main/java/com/bloxivo/game/MainActivity.java`: the `package` line at the top. Then move the file so its folders match the new ID. For `com.example.stack` that is `java/com/example/stack/`.

Then run `npm run sync`.
