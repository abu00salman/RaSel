// Low-bandwidth fallback. Only starts after an accepted call and a matching
// encrypted session handshake. PCM and JPEG are encrypted together per packet.
import sodium from "libsodium-wrappers";
import { account, request } from "./store";
import { seal, open } from "./crypto";
import { ref } from "vue";
export const picture = ref("");
export const audioReady = ref(false);
let ctx;
export function unlock() {
  if (!ctx || ctx.state === "closed") ctx = new AudioContext();
  ctx.resume().catch(() => {});
}
export function closeAudio() {
  ctx?.close().catch(() => {});
  ctx = null;
  picture.value = "";
  audioReady.value = false;
}
export function startRelay(c, stream, connected, failed) {
  const audio = ctx;
  const mic = audio.createMediaStreamSource(stream);
  const processor = audio.createScriptProcessor(4096, 1, 1);
  let stopped = false,
    busy = false,
    buffer = [],
    cursor = 0,
    next = 0,
    last = Date.now(),
    started = false;
  mic.connect(processor);
  processor.connect(audio.destination);
  processor.onaudioprocess = (e) => {
    const input = e.inputBuffer.getChannelData(0);
    for (let i = 0; i < input.length; i += audio.sampleRate / 16000)
      buffer.push(
        Math.max(
          -32767,
          Math.min(32767, Math.round(input[Math.floor(i)] * 32767)),
        ),
      );
    if (buffer.length > 24000) buffer = buffer.slice(-16000);
  };
  let camera, canvas;
  if (c.video) {
    camera = document.createElement("video");
    camera.muted = true;
    camera.playsInline = true;
    camera.srcObject = stream;
    camera.play().catch(() => {});
    canvas = document.createElement("canvas");
  }
  async function post() {
    if (stopped || busy) return;
    busy = true;
    try {
      let jpeg = "";
      if (camera?.videoWidth && stream.getVideoTracks()[0]?.enabled) {
        canvas.width = 256;
        canvas.height = Math.min(
          460,
          Math.round((256 * camera.videoHeight) / camera.videoWidth),
        );
        canvas
          .getContext("2d")
          .drawImage(camera, 0, 0, canvas.width, canvas.height);
        jpeg = canvas.toDataURL("image/jpeg", 0.4).split(",")[1];
      }
      const pcm = sodium.to_base64(
        new Uint8Array(new Int16Array(buffer.splice(0)).buffer),
      );
      const packet = seal(
        account.value,
        c.peer,
        JSON.stringify({ session: c.id, pcm, jpeg }),
      );
      await request("stream", { ...packet, to: c.peer.handle, session: c.id });
    } catch {
    } finally {
      busy = false;
    }
  }
  function play(row) {
    const p = JSON.parse(open(account.value, c.peer, row, 190000));
    if (
      p.session !== c.id ||
      row.sender !== c.peer.handle ||
      row.recipient !== account.value.handle
    )
      return;
    const samples = new Int16Array(sodium.from_base64(p.pcm).buffer);
    if (samples.length && samples.length <= 24000) {
      const buf = audio.createBuffer(1, samples.length, 16000);
      const out = buf.getChannelData(0);
      for (let i = 0; i < samples.length; i++) out[i] = samples[i] / 32768;
      const node = audio.createBufferSource();
      node.buffer = buf;
      node.connect(audio.destination);
      next = Math.max(audio.currentTime + 0.05, next);
      if (next - audio.currentTime < 1.6) {
        node.start(next);
        next += buf.duration;
      }
      audioReady.value = audio.state === "running";
    }
    if (c.video)
      picture.value = p.jpeg ? "data:image/jpeg;base64," + p.jpeg : "";
    last = Date.now();
    if (!started) {
      started = true;
      connected();
    }
  }
  async function pull() {
    if (stopped) return;
    try {
      const rows = await request("stream?session=" + c.id + "&after=" + cursor);
      if (stopped) return;
      for (const row of rows) {
        cursor = row.seq;
        play(row);
      }
    } catch {}
    if (stopped) return;
    if (Date.now() - last > 17000) failed();
    else setTimeout(pull, 300);
  }
  const timer = setInterval(post, 510);
  pull();
  return () => {
    stopped = true;
    clearInterval(timer);
    processor.onaudioprocess = null;
    processor.disconnect();
    mic.disconnect();
    if (camera) camera.srcObject = null;
    request("stream", { session: c.id, clear: true }).catch(() => {});
  };
}
