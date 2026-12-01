# Take Care of Yourself Little Brain

A small, kind desktop companion for macOS, Windows, and Linux Mint. Soft pastels, two timers, no accounts, no tracking, and no pressure.

- Every 20 minutes: look at least 20 feet away for 2 seconds.
- Every 50 minutes: a gentle invitation to a 10-minute break. Click when you leave and return.
- Stretching, walking, sunshine, a meal, and water suggestions rotate within the break reminder. No meal recommendations or additional timers.
- Audio and login startup default on; either can be switched off. Voice automatically prefers higher-quality local English voices and avoids novelty voices. Choose and preview a voice in Settings; the chime finishes before speech begins. A soft chime is the fallback when no suitable local voice is available.
- Pausing and resetting are always available. Reminders stop during breaks. Sleep/wake starts a fresh working interval, without catch-up notifications.
- Daily, weekly, and monthly care journal, on by default for new users. No scores or streaks. History stays on your device, is retained for 90 days, and is erased when journaling is switched off.

## Downloads

[Public download page](https://michaelbrandonfalk.github.io/little-brain/).

[Get the latest preview](https://github.com/MichaelBrandonFalk/little-brain/releases/latest).

macOS: install the DMG into Applications (arm64 for Apple silicon, x64 for Intel). Windows: run the x64 installer. Linux Mint: install the x64 DEB through the package installer. AppImage is also available; make it executable and keep it in a stable location for login startup.

These initial preview builds are unsigned and not notarized. OS publisher checks may appear. Mac login startup may require adding Little Brain in System Settings > General > Login Items. Linux desktop notifications and tray support depend on your desktop settings. Voice quality and availability depend on installed local system voices; some Linux systems may play only the chime.

Closing the window keeps reminders running in the tray/menu bar. Choose Quit Little Brain there to exit. Your OS notification and focus settings control banner visibility. Click a notification to open the app and mark your pause or start your break. The two-second eye pause is recorded after you click “Let’s look away”; it is self-reported, not monitored. Break completion records your actual time away, even when shorter than ten minutes. No return notification interrupts your break.

## Develop

Requires Node.js 22 or newer.

```sh
npm ci
npm start
npm test
npm run dist
```

Electron keeps scheduling in the main process while the window is hidden. The sandboxed renderer has a narrow IPC bridge and cannot access Node or the network. Settings/history live in Electron's per-user application data directory as `care.json`. The app makes no network requests. The download website and GitHub have their own hosting request logs.

Pushing a new `v*` tag builds all platforms and publishes the release only after every platform succeeds. Native CI builds and timer tests do not replace hands-on installation, audio, notification, and login-startup checks on each OS.

## Mute reminders

Use the prominent Mute reminders / Unmute reminders button at the top of the app. It silences both voice and chime immediately while timers, quiet notifications, and the journal continue. Your audio preference is saved. In the browser, Unmute also enables audio for the current tab.

Automatic Zoom meeting detection is not included.

## Browser version

[Open Little Brain in your browser](https://michaelbrandonfalk.github.io/little-brain/app/). Timers start when the tab opens. Click Enable gentle sound once to allow audio; notifications are optional and request permission only when clicked. Closing the tab stops reminders. Browsers can delay background timers when saving power. Use one tab to avoid duplicate reminders.

The browser journal is on by default for new users and stays in this browser’s local storage. The desktop and browser journals are separate. Existing saved preferences are preserved. Private browsing or cleared site data can remove browser history. No account or server storage is used.

Run `npm run build:browser` after changes to the shared desktop interface or browser adapter to refresh the published files in `site/dist/app`.
