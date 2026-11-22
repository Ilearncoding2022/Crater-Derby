# The Android app

An APK that plays the game on a phone and hosts wifi play from it, with the phone's owner playing one of the two teams. Guests join from any browser by scanning the phone's code, or from the app (**Join a host**). It's built on [wifi play](wifi-play.md): read that first.

## Status

- Built and tested on the computer: the Java relay passes the same wifi suites as `tools/serve.js`, and the `app` suite covers the page's app-only behaviour with a stand-in bridge.
- Not yet tried on a real phone.

## Building

```
node tools/build-apk.js            the release build: dist/Crater Derby.apk (needs the release key)
node tools/build-apk.js --debug    a debug build: dist/Crater Derby (debug).apk
```

The script stages the game into `android/app/build/game/game` (the page, `css/`, `js/`, with the Fredoka font inlined as in the single-file build), writes `android/local.properties` with the SDK's location, then runs the Gradle wrapper. It needs:

- **A JDK 17 or later.** `JAVA_HOME`, else `%LOCALAPPDATA%\Android\jdk-21`, else Android Studio's.
- **The Android SDK**, with platform 36 and build-tools 36.1.0. `ANDROID_HOME`, else `%LOCALAPPDATA%\Android\Sdk`. The build-tools version is pinned in `android/app/build.gradle.kts`, because otherwise the plugin downloads its own default.
- **Gradle 9.8.2 and the Android Gradle Plugin 9.4.1.** The wrapper fetches them on the first build if they aren't in `~/.gradle` already.

The version comes from the label beside the title in `Crater Derby.html`: `versionName` 0.48.0 gives `versionCode` 4800 (major×10000 + minor×100 + patch). A release changes the label, so every release APK installs over the one before.

## The release key

Android only installs an update over an app signed with the same key. **Lose the key and phones must uninstall the app (losing its saved settings) to take a new one.** Keep a copy of `android/release.jks` and its passwords somewhere safe, off this computer.

The key lives in `android/release.jks`, with its passwords in `android/keystore.properties`. Neither is in git (`.gitignore`). `keystore.properties` reads:

```
storeFile=release.jks
storePassword=...
keyAlias=crater-derby
keyPassword=...
```

To make a new key (only if there has never been one: a new key breaks updates):

```
keytool -genkeypair -v -keystore android/release.jks -alias crater-derby -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=Crater Derby"
```

Both builds sign with it when it's there, so a debug build installs over a release one and back.

## Installing on a phone

Copy `dist/Crater Derby.apk` to the phone and open it, allowing installs from that app when Android asks. Or, with the phone plugged in and USB debugging on: `adb install -r "dist/Crater Derby.apk"` (`adb` is in the SDK's `platform-tools`). On a debug build, `chrome://inspect` on the computer opens the page's DevTools, and `adb logcat -s CraterRelay` shows the relay's log.

## How it works

| File | Role |
| --- | --- |
| `android/app/src/main/java/com/craterderby/app/Relay.java` | The relay, ported from `tools/serve.js`: the same pages, `/net/info`, WebSocket, seats, holds and messages. Plain JDK only, so it also runs on a computer from its source (`java Relay.java [port]` in the game's folder), which is how the tests run it. |
| `App.java` | Starts the relay on port 8080 (or the next free one) as the process starts, serving the game from the assets. If the relay can't start, the page opens from the assets without wifi play. |
| `MainActivity.java` | A WebView on `http://127.0.0.1:8080/`, landscape, full screen, screen kept on, clear of a notch. Gives the page the `CraterApp` bridge. Camera requests from its own page go through Android's permission prompt; other pages' camera requests are refused. Back asks the page first (`appBack`); on the menu it goes back from another host's game to the app's own, or to the home screen. Hidden app: `WebView.onPause`, so the page is hidden and the game pauses both devices, as for a hidden tab. A crashed page is made again. |
| `LinkService.java` | A foreground service (type `connectedDevice`) with a notification, a partial wake lock and a low-latency wifi lock, while the page is linked. It keeps the relay and the match alive while the player is in another app. |
| `js/app.js` | The page's side: `appBack()` (Back is Esc), and `CraterApp.linked(on, host)` as the link comes and goes. |
| `inApp` (`js/core.js`) | True when the bridge is there. It hides the full screen button (`match.js`) and Host only, retitles the first wifi card **From this phone** with **Host and play** and **Join a host** (`wifi.js`), and changes the no-network message (`lobby.js`). |

**Join a host** scans the host's code (the address its bar shows, ending `?wifi`) and opens that address in the WebView. The guest then plays the host's copy of the game, from the host's relay, so the two versions always match. The page there isn't a secure context (a LAN address over http), so it has no camera, and the bridge is all it shares with the app.

The phone's addresses for its code: wifi and hotspot interfaces first. Mobile data (`rmnet`, `ccmni` and the like) is left out, since no other device can reach it.

## Rules

- **The two relays must match.** Change `tools/serve.js` and `Relay.java` together, then run the suites on both: `node tools/test-wifi.mjs` and `RELAY=java node tools/test-wifi.mjs`.
- `Relay.java` stays plain JDK at Android's API level 26: no `readAllBytes`, `List.of` or `Map.of` (all API 30 and later), no libraries.
- A new file the game needs must sit under `css/` or `js/` (what the relay serves and the build stages), or be inlined in the page.

## Known limits and open items

- Not yet tried on a real phone. Things to check there:
  - another device opening the phone's address (some routers keep devices apart; the phone's own hotspot avoids that)
  - the frame rate in the WebView
  - the camera for Join a host and the direct link
  - a match surviving a few minutes in the background (some makers' battery savers kill foreground services anyway)
- Locked to landscape. The game's portrait layout is unused in the app.
- If Android kills the app while it hosts, the match is lost, as when the host's page is reloaded.
