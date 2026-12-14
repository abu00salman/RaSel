# RaSel Web 0.4.0

The hosted browser release uses a Worker with a D1 binding named DB. The separate root application remains the original Node/Capacitor 0.2 build. No private invitations, databases or hosting credentials are shipped here.

Use Node 24. Run npm ci from this directory. For an isolated test use an empty array in worker/invites.json. For private provisioning populate that ignored JSON array with SHA-256 hex digests of new random 16-byte base64url invite strings. Review the registration cutoff in worker/api.js before your own deployment. Retain the same origin and database when upgrading. Replacing either can break access to existing accounts.

    echo '[]' > worker/invites.json
    npm run build
    node package-worker.mjs
    CHROMIUM=/usr/bin/chromium VIDEO=/absolute/path/to/test.webm node scripts/media-test.mjs

Only use the echo command for a fresh test checkout without an invite file. The test injects its own temporary hashes into the bundle in memory. It uses two Chromium contexts, synthetic capture, a local SQLite adapter and intercepted requests to the built Worker. Use a VP8 WebM fixture over 512 KiB to exercise chunking. Publish dist/server/index.js as a Worker. The root Node server does not implement these endpoints.

## Limits

- Send pictures, audio and video up to 15 MiB in compatible formats. Tap the mic to record for up to three minutes, stop, listen, then send. Tap a received attachment to decrypt and open it. Upload requires connectivity. Incomplete uploads may remain on the server.
- Keep both apps open. Open a chat or Calls and choose phone or video. Approve mic or camera permissions. No background ringing, native calls or TURN. Direct WebRTC uses STUN from Cloudflare and Google. STUN providers see network addresses and peers may learn each other's IP addresses.
- A restricted network can trigger a slower encrypted HTTPS relay using PCM sound and low-frame-rate JPEG images. It consumes database requests, can lag and may exceed hosting quotas. For short tests only. Disconnecting abruptly may leave encrypted fragments until a later request. Call signals and frame routing metadata are visible to the service.
- Attachment content uses libsodium secretbox with per-file random keys inside the encrypted chat. Signaling and fallback packets use authenticated boxes. Static keys and all root SECURITY.md limitations apply. Compare fingerprints out of band. This remains experimental and unaudited.

## Direct GitHub Pages client 0.4.1

Run npm run pages from hosted/. Publish only pages-dist/ to the root of gh-pages. Its scoped manifest, asset references and service worker target /RaSel/. The browser uses the existing Worker for authenticated requests, including media and calling. The Worker allows CORS from the exact GitHub Pages origin without cookies. Admin assets, invitation digests and database files do not belong in pages-dist/. Keep every project under the same GitHub Pages hostname trusted. Paths under one origin share web storage privileges.

An existing account is tied to the original origin. On the old installation, open Settings and choose Export encrypted account. Keep the random code and download the encrypted file. In the new installation, choose Import existing account, select the file and enter the code. Verify your device fingerprint and history before removing any old data. Use only one installation going forward. The file and code together grant account access. The transfer wraps a point-in-time copy of the identity, ciphertext history, contact pins, cursor and drafts with libsodium secretbox. Media stays on the original relay. This is not live multi-device pairing. If installing a PWA, install before importing.

Run scripts/pages-test.mjs with the same environment as scripts/media-test.mjs after both builds. It checks cross-origin registration, encrypted account transfer and a conversation including media and calls in isolated browser contexts against the built Worker with a SQLite adapter.
