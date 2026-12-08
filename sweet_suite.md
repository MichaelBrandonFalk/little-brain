# Sweet Suite desktop integration

- App ID: `little-brain`
- Name: `Little Brain`
- Download page: https://michaelbrandonfalk.github.io/little-brain/
- Manifest: https://michaelbrandonfalk.github.io/little-brain/sweet-suite-release.json
- The browser edition is separate and is never a manifest download.

## Installed identities

| Package | Installed identity / name | Version source |
| --- | --- | --- |
| Universal macOS DMG | `com.michaelbrandonfalk.littlebrain`; `Little Brain.app`; bundle name/display name `Little Brain`; executable `little-brain` | `Contents/Info.plist`: `CFBundleShortVersionString` and `CFBundleVersion` |
| Windows x64 NSIS | Uninstall key `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Little Brain`; `DisplayName=Little Brain`; executable `little-brain.exe` | Registry `DisplayVersion`; executable `ProductVersion` and `FileVersion` |
| Linux x64 DEB | `Package: little-brain`; desktop name `Little Brain`; executable `/usr/bin/little-brain` | dpkg package `Version` |
| Linux x64 AppImage | Portable `Little-Brain-VERSION-linux-x86_64.AppImage`; internal executable `usr/bin/little-brain`; desktop name `Little Brain` | Starting with 0.4.1, internal `usr/bin/app-version.json` contains `appId` and `version` |

The AppImage sidecar is **inside** the mounted/extracted AppImage, beside its executable. It is not a loose file beside the downloaded `.AppImage`. AppImage does not register an installed OS package version. Sweet Suite can inspect the sidecar after mounting/extraction; the filename alone is not authoritative. Version 0.4.0 lacked this sidecar and had no application version in its desktop entry.

The Windows installer runs per-user by default. Also recognize the same uninstall key in HKLM when inventorying installations made under other installation policies, without assuming one exists there. Detection should inspect the installed application, not the NSIS installer stub's executable version.

## Legacy aliases

Electron releases through 0.2.2 used the same macOS bundle ID, display name `Little Brain`, and Linux DEB package name `little-brain`. Legacy Windows executable: `Little Brain.exe`; Electron-builder NSIS uninstall key: `b781d50c-f994-5f53-b084-d91642f18a87` (derived from the retained app ID using the release's Electron-builder configuration). Recognize this legacy key as an alias; it differs from the Tauri uninstall key used from 0.3.0 onward. This integration preserves the current installer identity and does not add a legacy installer migration. Legacy aliases are based on release source/configuration, not a new installation test of those releases.

The long branding text `Take Care of Yourself Little Brain` is a UI title, not another edition or package ID.

## Release process

`package.json` is the canonical desktop MAJOR.MINOR.PATCH version. Set it once, then run `npm run version:sync`. Tauri reads it directly via `../package.json`; the sync script derives Cargo package/lock versions, npm lock versions, and the portable sidecar. `npm run version:check` rejects drift and zero placeholders. Keep package identifiers unchanged.

1. Run **Build small offline desktop apps**. It checks versions and tests, builds packages, checks the signed Mac bundle and universal binary, installs Windows silently in an isolated runner and checks its registry/executable metadata, and extracts Linux packages to check DEB metadata, binary architecture, and the AppImage sidecar.
2. Tag the successful source commit and run **Publish verified native installers**. It reuses that run's installer bytes and rejects a mismatched release version or source commit.
3. Publication calls **Inspect public desktop package metadata**. It downloads the actual public release files and repeats package metadata checks on each OS. Only after every package passes does it generate the manifest, re-download every listed URL to verify the exact SHA-256 and HTTP success, commit the JSON to the download site's root, and trigger Pages deployment.

The inspection workflow can also run manually: `version` selects a public release; leave `publish` off for an audit, or enable it to regenerate the manifest from verified public packages. It never overwrites a release asset. Evidence JSON is retained in workflow artifacts. Manifest records are keyed by OS, architecture, and format; the merge supports independent platform versions, rejects rollback or changed bytes at the same version, and retains unrelated records. The current release workflow publishes all four desktop packages together.

No Sweet Suite installation, bundled updater, or runtime network request is added to Little Brain.

## Verification scope

The existing 0.4.0 universal DMG, Windows x64 NSIS, Linux amd64 DEB, and x64 AppImage were downloaded and inspected on their respective OS runners. Mac version/signature/universal architecture, Windows installed registry and executable versions, and DEB package version were correct. The AppImage lacked a sidecar, requiring the new 0.4.1 release. All 0.4.0 published bytes remain unchanged.

Release 0.4.1 uses the same four package formats and identities. Build and public-download evidence checks cover installed/package metadata and checksums; they do not constitute new hands-on reminder, microphone, or desktop integration tests on Linux Mint hardware.
