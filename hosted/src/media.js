import s from "libsodium-wrappers";
import { request, send } from "./store";
import { random } from "./crypto";
import { t } from "./preferences";
const enc = (b) => s.to_base64(b, s.base64_variants.URLSAFE_NO_PADDING);
const dec = (x) => s.from_base64(x, s.base64_variants.URLSAFE_NO_PADDING);
const prefix = "📎 RaSel:";
const supported =
  /^(audio\/(webm|mp4|mpeg|ogg|wav|x-m4a|aac)|video\/(webm|mp4|quicktime)|image\/(jpeg|png|gif|webp))$/;
export function info(text) {
  if (!text.startsWith(prefix)) return;
  try {
    const m = JSON.parse(text.slice(prefix.length));
    if (
      supported.test(m.type) &&
      /^[\w-]{22}$/.test(m.file) &&
      Number.isInteger(m.count) &&
      m.count > 0 &&
      m.count <= 32
    )
      return m;
  } catch {}
}
export function label(text) {
  const m = info(text);
  if (!m) return text;
  return m.type.startsWith("audio")
    ? t("رسالة صوتية", "Voice message")
    : m.type.startsWith("image")
      ? t("صورة", "Photo")
      : t("فيديو", "Video");
}
export async function upload(peer, blob, progress) {
  const type = blob.type.split(";")[0];
  if (!supported.test(type) || !blob.size || blob.size > 15 * 1024 * 1024)
    throw Error("size");
  const key = random(32),
    nonce = random(24),
    file = random(16);
  const bytes = s.crypto_secretbox_easy(
    new Uint8Array(await blob.arrayBuffer()),
    dec(nonce),
    dec(key),
  );
  const stride = 524288,
    count = Math.ceil(bytes.length / stride);
  for (let n = 0; n < count; n++) {
    await request("media", {
      file,
      n,
      to: peer.handle,
      data: enc(bytes.subarray(n * stride, (n + 1) * stride)),
    });
    progress(Math.round(((n + 1) * 100) / count));
  }
  await send(peer, prefix + JSON.stringify({ file, type, count, key, nonce }));
}
export async function download(m) {
  const bytes = new Uint8Array(m.count * 524288);
  let len = 0;
  for (let n = 0; n < m.count; n++) {
    const { data } = await request("media?file=" + m.file + "&n=" + n);
    const chunk = dec(data);
    bytes.set(chunk, len);
    len += chunk.length;
  }
  const raw = s.crypto_secretbox_open_easy(
    bytes.subarray(0, len),
    dec(m.nonce),
    dec(m.key),
  );
  return URL.createObjectURL(new Blob([raw], { type: m.type }));
}
