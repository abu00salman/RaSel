import { startRelay, unlock, closeAudio } from "./relay";
let fallbackTimer, shutdown;
export const relayed = ref(false);
function relay(c, notify) {
  if (c !== call.value || shutdown || !local.value) return;
  clearTimeout(fallbackTimer);
  if (notify) signal(c, "relay").catch(() => fail(c));
  relayed.value = true;
  pc?.close();
  pc = null;
  remote.value = null;
  shutdown = startRelay(
    c,
    local.value,
    () => {
      clearTimeout(deadline);
      phase.value = "connected";
    },
    () => fail(c),
  );
}
function schedule(c, conn) {
  if (c !== call.value || shutdown || conn.connectionState === "connected")
    return;
  clearTimeout(fallbackTimer);
  fallbackTimer = setTimeout(
    () => relay(c, true),
    conn.localDescription.sdp.includes("a=candidate:") ? 7000 : 350,
  );
}
import { ref, shallowRef } from "vue";
import { account, request, lookup, db } from "./store";
import { open, seal, random } from "./crypto";
import { t } from "./preferences";
export const call = shallowRef(null),
  phase = ref(""),
  local = shallowRef(null),
  remote = shallowRef(null),
  muted = ref(false),
  camera = ref(false),
  problem = ref("");
let pc,
  deadline,
  cursor = 0,
  started = false;
async function signal(c, kind, sdp = "") {
  const packet = seal(
    account.value,
    c.peer,
    JSON.stringify({
      protocol: "rtc1",
      session: c.id,
      kind,
      video: c.video,
      sdp,
    }),
  );
  await request("signal", { ...packet, to: c.peer.handle });
}
function fail(c) {
  if (call.value !== c) return;
  problem.value = t(
    "تعذّر الاتصال. تحقق من الشبكة وأذونات الكاميرا والميكروفون.",
    "Call failed. Check your network and permissions.",
  );
  end();
}
export function end(notify = true) {
  const c = call.value;
  if (!c) return;
  clearTimeout(deadline);
  call.value = null;
  clearTimeout(fallbackTimer);
  shutdown?.();
  shutdown = null;
  closeAudio();
  relayed.value = false;
  if (notify) signal(c, "end").catch(() => {});
  pc?.close();
  pc = null;
  local.value?.getTracks().forEach((track) => track.stop());
  local.value = remote.value = null;
  phase.value = "";
}
function begin(c, state) {
  problem.value = "";
  call.value = c;
  phase.value = state;
  muted.value = false;
  camera.value = c.video;
  deadline = setTimeout(() => fail(c), 55000);
}
export function dial(peer, video) {
  if (call.value) return;
  const c = { peer, id: random(16), video };
  begin(c, "dialing");
  setup(c);
}
export function answer() {
  const c = call.value;
  if (c && phase.value === "incoming") {
    phase.value = "joining";
    setup(c);
  }
}
export function toggle(video) {
  const track = video
    ? local.value?.getVideoTracks()[0]
    : local.value?.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  if (video) camera.value = track.enabled;
  else muted.value = !track.enabled;
}
async function setup(c) {
  unlock();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: c.video ? { facingMode: "user", width: { ideal: 640 } } : false,
    });
    if (call.value !== c) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    local.value = stream;
    const conn = (pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.cloudflare.com:3478" },
        { urls: "stun:stun.l.google.com:19302" },
      ],
    }));
    stream.getTracks().forEach((track) => conn.addTrack(track, stream));
    conn.ontrack = (e) => {
      if (call.value === c) remote.value = e.streams[0];
    };
    conn.onconnectionstatechange = () => {
      if (call.value !== c || shutdown || pc !== conn) return;
      if (conn.connectionState === "connected") {
        clearTimeout(deadline);
        clearTimeout(fallbackTimer);
        phase.value = "connected";
      }
      if (conn.connectionState === "failed" && conn.remoteDescription)
        relay(c, true);
    };
    if (c.offer)
      await conn.setRemoteDescription({ type: "offer", sdp: c.offer });
    await conn.setLocalDescription(
      c.offer ? await conn.createAnswer() : await conn.createOffer(),
    );
    if (conn.iceGatheringState !== "complete")
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 3500);
        conn.onicegatheringstatechange = () => {
          if (conn.iceGatheringState === "complete") {
            clearTimeout(timer);
            resolve();
          }
        };
      });
    if (c === call.value)
      await signal(c, c.offer ? "answer" : "offer", conn.localDescription.sdp);
    if (c.offer) schedule(c, conn);
  } catch {
    fail(c);
  }
}
async function receive(row) {
  const peer = (await db.peers.get(row.sender)) || (await lookup(row.sender));
  const p = JSON.parse(open(account.value, peer, row, 28000));
  if (
    p.protocol !== "rtc1" ||
    row.recipient !== account.value.handle ||
    !p.session
  )
    return;
  const c = call.value;
  if (p.kind === "offer" && !c && p.sdp) {
    begin({ peer, id: p.session, video: !!p.video, offer: p.sdp }, "incoming");
    return;
  }
  if (!c || c.id !== p.session || peer.handle !== c.peer.handle) return;
  if (p.kind === "end") end(false);
  if (p.kind === "relay" && phase.value !== "incoming") relay(c, false);
  if (p.kind === "answer" && pc?.signalingState === "have-local-offer") {
    phase.value = "joining";
    await pc.setRemoteDescription({ type: "answer", sdp: p.sdp });
    if (pc) schedule(c, pc);
  }
}
export function listen() {
  if (started) return;
  started = true;
  cursor = Number(localStorage.raselSignal || 0);
  addEventListener("pagehide", () => end());
  async function poll() {
    try {
      if (!document.hidden || call.value) {
        const rows = await request("signal?after=" + cursor);
        for (const row of rows) {
          try {
            await receive(row);
          } catch {}
          cursor = row.seq;
          localStorage.raselSignal = cursor;
        }
      }
    } catch {}
    setTimeout(poll, call.value ? 850 : 2000);
  }
  poll();
}
