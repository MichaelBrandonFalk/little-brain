# Take Care of Yourself Little Brain

A small, kind desktop companion for macOS, Windows, and Linux Mint. Soft pastels, two timers, no accounts, no tracking, and no pressure.

- Every 20 minutes: look at least 20 feet away for 20 seconds.
- Every 50 minutes: a gentle invitation to a 10-minute break. Click when you leave and return.
- Stretching, walking, sunshine, a meal, and water suggestions rotate within the break reminder. No meal recommendations or additional timers.
- Audio and login startup default on; either can be switched off. Voice prefers Good News (en-US) when installed, then other local English voices. Choose and preview a voice in Settings; the chime finishes before speech begins. A soft chime is the fallback when no suitable local voice is available.
- Eye breaks restart only the eye timer. Returning from a regular or Longer Break restarts both timers. Longer Break counts upward until you end it.
- Pausing and resetting are always available. Reminders stop during breaks. Sleep/wake starts a fresh working interval, without catch-up notifications.
- Daily, weekly, and monthly care journal, on by default for new users. No scores or streaks. History stays on your device, is retained for 90 days, and is erased when journaling is switched off.

## Downloads

[Public download page](https://michaelbrandonfalk.github.io/little-brain/).

[Get the latest preview](https://github.com/MichaelBrandonFalk/little-brain/releases/latest).

macOS: install the universal DMG into Applications (Apple silicon and Intel). Windows: run the x64 installer. Linux Mint: install the x64 DEB through the package installer. AppImage is also available; make it executable and keep it in a stable location for login startup.

Mac preview builds are ad-hoc signed and verified, but are not Developer ID signed or notarized. Windows preview builds are unsigned. OS publisher checks may appear. Mac login startup may require adding Little Brain in System Settings > General > Login Items. Linux desktop notifications and tray support depend on your desktop settings. Voice quality and availability depend on installed local system voices; some Linux systems may play only the chime.

Closing the window keeps reminders running in the tray/menu bar. Choose Quit Little Brain there to exit. Your OS notification and focus settings control banner visibility. Click a notification to open the app and mark your pause or start your break. The 20-second eye pause is recorded after you click “Let’s look away”; it is self-reported, not monitored. Break completion records your actual time away, even when shorter than ten minutes. No return notification interrupts your break.

## Develop

Requires Node.js 22 or newer, stable Rust, and the platform’s Tauri build dependencies. Linux also needs ALSA, PulseAudio, and Speech Dispatcher development libraries.

```sh
npm ci
npm start
npm test
npm run dist
```

Tauri uses the system webview; Rust keeps timers, speech, and chimes running while the window is hidden. The interface has a narrow command bridge and no filesystem or network permission. Settings/history live in the application data directory under `com.michaelbrandonfalk.littlebrain/care.json`; the first launch imports existing Electron preferences/history when present. The app makes no network requests. The download website and GitHub have their own hosting request logs.

Run the “Build small offline desktop apps” workflow, then tag its successful source commit and run “Publish verified native installers” with that run ID. Publication verifies the source commit and reuses the tested installers. Native CI builds and timer tests do not replace hands-on installation, audio, notification, and login-startup checks on each OS.

## Mute reminders

Use the prominent Mute reminders / Unmute reminders button at the top of the app. It silences both voice and chime immediately while timers, quiet notifications, and the journal continue. Your audio preference is saved. In the browser, Unmute also enables audio for the current tab.

Desktop “Mute while microphone is in use” defaults on. It silences voice and chime during microphone activity, then restores sound after three quiet seconds. Manual mute stays muted. This reads activity metadata only; it never records audio or needs a meeting account. Timers and quiet notifications continue.

Detection uses Core Audio on macOS 14.2+, Windows capture sessions, and PulseAudio (including PipeWire’s PulseAudio compatibility) on Linux Mint. Unsupported audio systems show “Mic detection unavailable”; manual mute remains available. A meeting that keeps its capture session open stays quiet even when its own mute button is on.

The browser shows this setting disabled with “Desktop app only”.

## Browser version

[Open Little Brain in your browser](https://michaelbrandonfalk.github.io/little-brain/app/). Timers start when the tab opens. Sound is enabled by default when browser autoplay permits it; otherwise click Unmute reminders or Enable gentle sound. Notifications are optional and request permission only when clicked. Closing the tab stops reminders. Browsers can delay background timers when saving power. Use one tab to avoid duplicate reminders.

The browser journal is on by default for new users and stays in this browser’s local storage. The desktop and browser journals are separate. Existing saved preferences are preserved. Private browsing or cleared site data can remove browser history. No account or server storage is used.

Run `npm run build:browser` after changes to the shared desktop interface or browser adapter to refresh the published files in `site/dist/app`.

## Offline installation

The installed desktop app works offline without accounts or downloaded voice models. Mac uses built-in frameworks. Windows setup downloads WebView2 only if it is missing. Linux Mint’s DEB installer resolves system WebKitGTK, audio, and speech packages; installing those dependencies may need internet. The AppImage bundles more libraries and is larger. Use an installed local voice for offline speech.

Quit the previous desktop version before upgrading. If an old login entry remains, remove the old Little Brain entry in your system’s startup settings. Electron development commands remain available as `start:electron` and `dist:electron`; releases use Tauri.

## Sweet Suite

Desktop package identities, version detection, portable layout, legacy aliases, and the verified manifest release process are documented in [sweet_suite.md](sweet_suite.md). The browser edition is not included in the desktop manifest.
