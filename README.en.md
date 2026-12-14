# RaSel | Closer Together
A Random Selection Product · Created by iRaMzi · [العربية](README.md)

Private alpha 0.2.0. One invitation per new device identity. One account per browser profile or app installation. Clearing storage permanently loses access. No account recovery yet. Use non-sensitive test data and read SECURITY.md.

## Quick start

Use Node 24 LTS and npm in the repository root. Copy .env.example to .env only for a new installation.

```sh
npm ci
cp .env.example .env
npm run build
npm run invite
npm run invite
npm start
```

Open http://127.0.0.1:3000 in two separate browser profiles. Pick distinct usernames and use one printed code per profile. Invitations expire after seven days. Choose Find by username on both sides. Compare both fingerprints via the shield on a trusted channel before sharing messages. The star adds a favorite. Settings controls read receipts, language, appearance and size.

For two phones use the same trusted HTTPS origin as described in deploy/HOSTING.md. Install the PWA from Safari or Chrome before enrolling, then launch it from the home screen. Preview portals may require owner authentication. Native builds need a directly accessible HTTPS relay origin. Set VITE_RELAY_URL before building or type it in the native welcome screen.

Run npm run native to rebuild and sync, then open android/ with Android Studio (JDK 21, SDK 37) or ios/App/App.xcodeproj on a Mac with Xcode. Run ./gradlew assembleDebug in android/ for a development APK. Apple device builds require signing. The projects use Capacitor WebViews. The server runs independently on Linux.

Run npm test, then npx playwright install chromium and npm run ui after building. Set CHROMIUM to an installed Chromium binary to skip browser installation. The tests run against isolated ephemeral servers. See TEST_REPORT.md for limitations.
