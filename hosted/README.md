# RaSel Web and mobile 0.4.2

Open registration uses a unique username and local device identity. No invitation or recovery service is required. The server throttles registration attempts. The root Capacitor projects bundle the hosted UI via npm run native in the repository root. The legacy Node 0.2 web demo remains separate.

Use Node 24 and npm ci in hosted/ to build the Worker and run the local checks.

    npm run build
    node package-worker.mjs
    CHROMIUM=/usr/bin/chromium VIDEO=/absolute/path/to/test.webm node scripts/media-test.mjs

The media test uses two Chromium contexts, synthetic capture, a local SQLite adapter and intercepted requests to the built Worker. Use a VP8 WebM fixture over 512 KiB to exercise chunking. Publish dist/server/index.js as a Worker. The root Node server does not implement these endpoints.

## Limits

- Send pictures, audio and video up to 15 MiB in compatible formats. Tap the mic to record for up to three minutes, stop, listen, then send. Tap a received attachment to decrypt and open it. Upload requires connectivity. Incomplete uploads may remain on the server.
- Keep both apps open. Open a chat or Calls and choose phone or video. Approve mic or camera permissions. No background ringing, native calls or TURN. Direct WebRTC uses STUN from Cloudflare and Google. STUN providers see network addresses and peers may learn each other's IP addresses.
- A restricted network can trigger a slower encrypted HTTPS relay using PCM sound and low-frame-rate JPEG images. It consumes database requests, can lag and may exceed hosting quotas. For short tests only. Disconnecting abruptly may leave encrypted fragments until a later request. Call signals and frame routing metadata are visible to the service.
- Attachment content uses libsodium secretbox with per-file random keys inside the encrypted chat. Signaling and fallback packets use authenticated boxes. Static keys and all root SECURITY.md limitations apply. Compare fingerprints out of band. This remains experimental and unaudited.

## Direct GitHub Pages client 0.4.1

Run npm run pages from hosted/. Publish only pages-dist/ to the root of gh-pages. Its scoped manifest, asset references and service worker target /RaSel/. The browser uses the existing Worker for authenticated requests, including media and calling. The Worker allows CORS from the exact GitHub Pages origin without cookies. Admin assets, invitation digests and database files do not belong in pages-dist/. Keep every project under the same GitHub Pages hostname trusted. Paths under one origin share web storage privileges.

An existing account is tied to the original origin. On the old installation, open Settings and choose Export encrypted account. Keep the random code and download the encrypted file. In the new installation, choose Import existing account, select the file and enter the code. Verify your device fingerprint and history before removing any old data. Use only one installation going forward. The file and code together grant account access. The transfer wraps a point-in-time copy of the identity, ciphertext history, contact pins, cursor and drafts with libsodium secretbox. Media stays on the original relay. This is not live multi-device pairing. If installing a PWA, install before importing.

Run scripts/pages-test.mjs with the same environment as scripts/media-test.mjs after both builds. It checks cross-origin registration, encrypted account transfer and a conversation including media and calls in isolated browser contexts against the built Worker with a SQLite adapter.
