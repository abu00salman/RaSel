# Security model · experimental

This alpha implements client-side authenticated encryption of direct text. It has no independent security audit. Do not entrust sensitive family data to this build.

## What is protected
- libsodium crypto_box_easy and crypto_box_open_easy use Curve25519, XSalsa20 and Poly1305. A fresh random 24-byte nonce is generated per envelope. The encrypted JSON binds protocol version, random message ID, sender, recipient and text. Clients verify those fields when opening. Static key pairs allow both peers to decrypt their local history.
- Peers are pinned on first use. Compare SHA-256 fingerprints of BOTH public keys by handle in person or through a separately trusted call before sending sensitive content. The directory can substitute a key at first contact. A later changed key blocks inbound content. There is no automated trust reset.
- Private key, device credential, pending enrollment and drafts are wrapped locally with Web Crypto AES-256-GCM, fresh 12-byte IVs and record-specific additional data. IndexedDB stores the non-extractable wrapping CryptoKey alongside ciphertext. Local messages retain their encrypted envelopes. Metadata, contacts, timestamps and preferences remain readable.
- The server stores ciphertext and routing metadata, names, handles, public keys, receipts, timings, digests and invitation expiry. It sees IPs at transport time. API credentials travel over HTTPS and are not placed in URLs. The first WebSocket frame authenticates the socket. Invite links use the URL fragment and the app clears it. Treat copied links as secrets.
- Administrator credentials only authorize counts, database size and invitation creation/revocation. They cannot request message history. Use a separate, high-entropy secret outside the repository, restrict admin paths at the edge and disable them when unused.

## Residual risks and operational limits
- No forward secrecy, key rotation, double ratchet or post-compromise security. A compromised device secret exposes past ciphertext. Authenticated boxes do not provide third-party proof of authorship. Receipt state and timing are trusted server metadata.
- The wrapping key is usable by same-origin scripts. This is not Keychain, Android Keystore or whole-database encryption. XSS, malicious app updates, a compromised web host, browser profile access or an unlocked device can defeat confidentiality. No biometric lock, device revocation, token expiry, user blocking, account deletion or key recovery. Do not clear site data. Lost devices require stopping access operationally and provisioning new identities.
- No metadata padding or automatic expiry. Server backups retain the same sensitive metadata. Use encrypted volumes and encrypted offsite backups. A rollback may leave device cursors ahead of the restored relay. Test a full recovery plan before production.
- Enforce HTTPS/WSS, preserve Authorization, avoid body/header logging, limit requests and body size at the edge. In-process limits are basic and may group users behind a proxy. A hostile relay can deny service. A public deployment requires abuse controls, review of dependencies and an independent protocol audit.
- No chat content is sent to AI services. Use npm ci with the checked-in lockfile. Review changed dependencies before deployment.

## References
[Libsodium authenticated encryption](https://doc.libsodium.org/public-key_cryptography/authenticated_encryption) · [Web Crypto CryptoKey](https://developer.mozilla.org/en-US/docs/Web/API/CryptoKey) · [Node SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) · [Capacitor](https://capacitorjs.com/docs/getting-started) · [Android SDK Manager](https://developer.android.com/tools/sdkmanager)
