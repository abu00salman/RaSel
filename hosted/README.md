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
