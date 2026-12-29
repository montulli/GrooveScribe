# Mobile builds (Android + iOS via Capacitor)

Groove Scribe is a pure client-side web app. It is packaged as native Android
and iOS apps with [Capacitor](https://capacitorjs.com), which runs the existing
web app inside a native WebView — **no rewrite, no bundler.**

The web app is the single source of truth. The native iOS/Android projects are
**not committed**: they are generated fresh during CI. This keeps the repo clean
and means you don't need any native toolchain (or a Mac) locally to ship builds.

## How a build happens (GitHub Actions)

Workflow: [`.github/workflows/mobile-build.yml`](.github/workflows/mobile-build.yml).
It has two independent jobs:

| Job       | Runner          | Produces                                              |
| --------- | --------------- | ----------------------------------------------------- |
| `android` | `ubuntu-latest` | `app-debug.apk` (installable debug build)             |
| `ios`     | `macos-14`      | an **unsigned** simulator `.app` (proves it compiles) |

Each job: `npm ci` → `npm run build:www` (assemble the web bundle) →
`npx cap add <platform>` → `npx cap sync` → (Android) copy in the app icon →
native build → upload artifact.

**To run it:** GitHub → **Actions** tab → **Mobile build (Capacitor)** →
**Run workflow**. (It also runs automatically when you push a `v*` tag.) It is
_not_ run on every push — macOS runner minutes are billed at a higher rate.

**To get the apps:** open the finished run and download the artifacts
(`groovescribe-android-debug-apk`, `groovescribe-ios-simulator-app`).

## What you still need for _distributable_ apps

The CI builds above are enough to **verify it compiles** and to sideload a debug
Android APK. Shipping to stores / real iOS devices additionally needs:

- **Android release:** a signing keystore, `./gradlew bundleRelease` to make a
  signed `.aab`, and a **Google Play Developer account** ($25, one-time). Add the
  keystore + passwords as encrypted repo secrets and switch the Android job to a
  signed release build.
- **iOS release:** an **Apple Developer Program** membership ($99/yr), a signing
  certificate + provisioning profile (added as encrypted secrets, e.g. via
  `apple-actions/import-codesign-certs` or fastlane `match`), then `xcodebuild`
  `archive` + `-exportArchive` to produce a signed `.ipa` for TestFlight / the
  App Store. There is no way around needing macOS for this — CI's macOS runner
  covers it.

## Configuration

- [`capacitor.config.json`](capacitor.config.json) — `appId`
  (`com.montulli.groovescribe`), `appName` ("Groove Scribe"), and
  `webDir: "www"`. Change `appId` here before your first store submission (it's
  permanent once published).
- [`scripts/build-www.mjs`](scripts/build-www.mjs) — assembles `www/` (the
  Capacitor web-dir) from the runtime files only: `index.html`, the app-wired
  pages, and `js/ css/ MIDI.js/ soundfont/ images/ font-awesome/`. It excludes
  `node_modules`, the test suites, the `html_examples_and_tests/` pages and the
  `soundfont/NewDrumSamples/` source recordings. The bundle is ~3 MB.

## Building locally (optional)

You don't need this — CI does it all — but if you have the toolchains:

```bash
npm ci
npm run build:www
# Android (needs Android Studio / SDK + JDK 17):
npx cap add android && npx cap sync android
cp -R mobile/android/res/. android/app/src/main/res/   # the app icon
npx cap open android
# iOS (needs a Mac with Xcode + CocoaPods):
npx cap add ios && npx cap sync ios && npx cap open ios
```

Note: the repo pins **Node 22** (see [`.nvmrc`](.nvmrc)), which the CI runners
also use. Capacitor 6 is used here; Capacitor 7 also works on Node 20+, so you
can upgrade later if you want its newer features.

## Screen orientation

The native apps **start locked to landscape** (the UI is much better there on a phone). In the app,
**Display ▸ Allow rotation** lets the screen follow the device again, and **Display ▸ Lock to
landscape** locks it back; the choice is remembered between launches. The row only appears in the native
apps, not on the web.

It uses [`@capacitor/screen-orientation`](https://capacitorjs.com/docs/apis/screen-orientation) (a
dependency in `package.json`, picked up by `cap sync` in CI). There is no bundler, so
[`js/screenOrientation.js`](js/screenOrientation.js) asks Capacitor's bridge for the plugin by name.
Nothing needs changing in the generated Android / iOS projects: Android's default activity already
handles rotation without restarting (so playback continues), and the default iOS template allows every
orientation, which the plugin then locks and unlocks at runtime.

## Android app icon

`npx cap add android` generates a project with Capacitor's default icon, so the build copies
[`mobile/android/res/`](mobile/android/res/) over it. It is drawn from `images/gscribe-icon.svg`:

- **Android 8 and newer:** an adaptive icon, the g on black. The phone cuts it to its own shape (circle,
  rounded square, ...), which would cut through the green frame, so the frame is left out. Android 13's
  themed icons use the same g in one colour.
- **Android 7 and older:** PNGs of the whole icon, green frame included.

If the icon changes, update these files too.

## Known follow-ups (verify/fix on first on-device run)

Because the app was not written for a WebView, a few things should be checked
once you can run it on a device/emulator — none block the build:

1. **Audio on iOS.** WKWebView won't start audio without a user gesture. The
   Play button is a gesture, so it should work, but you may need to call
   `AudioContext.resume()` on first tap and set the audio session category so the
   ringer switch doesn't mute it. Verify playback produces sound.
2. **Download buttons.** The SVG/PNG/MIDI "download" actions use browser
   downloads, which don't work in a WebView. Re-wire them to
   `@capacitor/filesystem` + `@capacitor/share`.
3. **iOS app icon, and the splash screens.** Not set yet (Capacitor's defaults). The
   Android icon is done (see above).
