Little Brain now uses the system webview instead of bundling Chromium, with native background timers, native offline speech, a soft chime, and local-only settings and journal.

- Much smaller desktop installers. The Mac download is universal (Apple silicon and Intel).
- Mac app signing is repaired, with strict signature verification in the build. These builds are locally signed, not Apple-notarized; an unidentified-developer warning may still appear.
- Eye breaks last 20 seconds and restart only the 20-minute timer, keeping the 50-minute reminder on schedule.
- Longer Break counts up from zero and continues until ended. Returning from either kind of full break restarts both timers.
- Good News (US English) is the automatic voice choice when installed; a saved explicit voice selection is preserved.
- Browser sound tries to start automatically when browser policy permits it. Otherwise, click Unmute reminders.

Offline use: all reminder logic, interface, audio generation, and journal are included. Windows requires Microsoft WebView2; Mint requires system WebKitGTK and audio/speech packages. If missing, these may require an internet connection during initial installation. Once installed, the app does not need a network connection. The larger AppImage bundles more Linux libraries; the DEB is the smallest and simplest Mint option.

Upgrade: quit the previous Little Brain before installing. Existing settings and journal are imported on first launch when found in the previous standard app-data location; the original file is retained. If the previous version remains listed in your system's login/startup settings, remove that old entry to prevent launching two versions.

Native builds and automated behavior tests pass. These preview installers are not Developer ID / Authenticode signed. Hands-on Windows and Mint installation testing remains pending.
