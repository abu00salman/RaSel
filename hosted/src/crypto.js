import sodium from "libsodium-wrappers";
export const ready = sodium.ready;
const encode = (x) =>
  sodium.to_base64(x, sodium.base64_variants.URLSAFE_NO_PADDING);
const decode = (x) =>
  sodium.from_base64(x, sodium.base64_variants.URLSAFE_NO_PADDING);
export const random = (n) => encode(sodium.randombytes_buf(n));
export function identity() {
  const { publicKey, privateKey } = sodium.crypto_box_keypair();
  return { pk: encode(publicKey), sk: encode(privateKey), token: random(32) };
}
export function seal(me, peer, text) {
  const id = random(16),
    nonce = random(24);
  const payload = JSON.stringify({
    v: 1,
    id,
    from: me.handle,
    to: peer.handle,
    text,
  });
  const box = encode(
    sodium.crypto_box_easy(
      payload,
      decode(nonce),
      decode(peer.pk),
      decode(me.sk),
    ),
  );
  return { id, nonce, box };
}
export function open(me, peer, m, max = 3000) {
  const data = sodium.crypto_box_open_easy(
    decode(m.box),
    decode(m.nonce),
    decode(peer.pk),
    decode(me.sk),
  );
  const p = JSON.parse(sodium.to_string(data));
  if (
    p.v !== 1 ||
    p.id !== m.id ||
    p.from !== m.sender ||
    p.to !== m.recipient ||
    typeof p.text !== "string" ||
    p.text.length > max
  )
    throw Error("integrity");
  return p.text;
}
export async function fingerprint(pk) {
  const hash = await crypto.subtle.digest("SHA-256", decode(pk));
  return sodium
    .to_hex(new Uint8Array(hash))
    .toUpperCase()
    .match(/.{8}/g)
    .join(" ");
}
export const vaultKey = () =>
  crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
export async function wrap(key, data, label) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: sodium.from_string(label) },
    key,
    sodium.from_string(JSON.stringify(data)),
  );
  return { iv, box };
}
export async function unwrap(key, { iv, box }, label) {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: sodium.from_string(label) },
    key,
    box,
  );
  return JSON.parse(sodium.to_string(new Uint8Array(plain)));
}
