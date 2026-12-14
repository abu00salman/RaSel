# RaSel • راسل
Independent repository. Product name RaSel, tagline Closer Together / دائمًا أقرب.
The W speech mark and this filename retain the Wasa brief. Developed by Random Selection. Created by iRaMzi.

## v0.1 • 2026-12-14
Node 24.22.3, Vue 3, Vite 8, Capacitor 9.2.0. Use npm ci, npm run icons, npm run native.
Editable SVGs in public, generated sizes in public/icons and native assets.
Shared responsive UI in src. ios/App/App.xcodeproj (SPM), android/ (Gradle).
Foundation renders registration layout only with submission disabled while wiring v0.2.
Checked desktop EN and mobile AR Chromium captures, built web, synced both shells.
Use writable HOME for Capacitor CLI. Android SDK license pending. Xcode unavailable on Linux.
Next implement invite enrollment, encrypted local storage and relay, two isolated browser tests.

## v0.2.0 • 2026-12-14
- GitHub repository https://github.com/abu00salman/RaSel. The main branch contains the v0.2.0 implementation.
- Node 24.22.3, Vue 3.5.47, Capacitor 9.2.0, Vite 8.4.2, Dexie 4.4.7, libsodium-wrappers 0.8.4, Express 5.3.0 and ws 8.23.2. Versions locked in package-lock.json.
- Build via npm ci and npm run native, or npm run build for web. Start npm start from root. Default DB data/rasel.sqlite. Generate each code separately via npm run invite. See README.md, README.en.md, deploy/HOSTING.md, deploy/COSTS.md and .env.example. Do not copy private data into source archives.
- Read server/migrations/001.sql, server/app.js, src/store.js, src/crypto.js, Home.vue and Thread.vue with ARCHITECTURE.md and SECURITY.md. The single relay is SQLite-based. IndexedDB and non-extractable Web Crypto wrapping protect browser secrets within the documented limits. UI and admin reference paths are / and /admin.html.
- Fixed phone illustration overlap, added pending registration retry for lost responses, transactional cursor persistence and duplicate suppression. Adjusted Playwright selectors and local paginated measurement. TEST_REPORT.md records actual outcomes, 4 Node and 4 browser cases passed. Tests use disposable databases only.
- No Android license approval recorded. SDK 37.0 platform and build-tools 37.0.0 installation was skipped by sdkmanager. No Apple host, signing or push credentials. Both project trees were synchronized, neither compiled. No existing app was accessed or modified.
- Next validate install-before-enrollment on Android and iPhone over a stable trusted HTTPS origin using separate accounts and networks. Check both fingerprints externally. Test key persistence, browser storage eviction, restore/cursor rollback and bounded memory. Obtain review before private family use. Continue ROADMAP.md in order and append a dated handover after each stage. Do not claim feature completion solely from a successful build.

## Hosted web 0.3 and 0.4 • 2026-12-14
The separate hosted/ tree contains Worker and browser sources for encrypted attachments, MediaRecorder, foreground 1:1 WebRTC and an encrypted low-rate relay. Keep the existing D1 binding and web origin. gh-pages contains a redirect to that origin so browser storage remains available. Enabling Pages requires GitHub Pages administration permission. The native and root local builds remain at 0.2. See hosted/README.md for setup and limitations. Local tests verified recording, remote audio decode, a two-part video, bidirectional fallback audio/video, mute and hang-up under Chromium's restricted UDP policy. Direct peer connectivity and physical handsets still need testing.

## Web 0.4.1 · 2026-12-14
GitHub Pages now serves the application directly at https://abu00salman.github.io/RaSel/ instead of forwarding the browser. The existing Worker and D1 binding remain the API. See hosted/README.md for deployment and one-time local migration. Each user must transfer their own account in private. Do not share the file or transfer code. The local integration suite passed account transfer with a prior message followed by voice recording, video and two-way fallback call tests.

## 0.4.2 • 2026-12-14
Public web, Pages and native builds now use open registration. Fixed the backend origin for native bundles and allowed their CORS origins. Existing mobile projects use npm run native from the root. SwiftUI hosts the iOS tab bar with iOS 26 glass and accessibility fallback. Android uses shared CSS material. The shield sheet on each chat offers local clearing. Server INBOX_REMOVAL is a private configuration for scoped removal, never commit its contents. It preserves peer events and account keys. See scripts/inbox-test.mjs in hosted/. GitHub Actions RaSel mobile builds a debug-signed APK and unsigned iphoneos IPA. Apple signing and handset validation remain pending. Never treat the legacy 0.2 web demo as the current release.
