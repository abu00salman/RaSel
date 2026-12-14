import Dexie from "dexie";
import { ref, shallowRef, watch } from "vue";
import { identity, ready, wrap, unwrap, vaultKey, seal, open } from "./crypto";

export const incomplete = ref(null);
export const pages = import.meta.env.BASE_URL === "/RaSel/";
const apiOrigin =
  pages || import.meta.env.MODE === "mobile"
    ? "https://rasel-iramzi.abu00salman-r.chatgpt.site"
    : "";
export const db = new Dexie(pages ? "rasel-pages-v1" : "rasel");
db.version(1).stores({
  kv: "",
  peers: "handle, updated",
  messages: "[sender+id],[peer+stamp],pending,ack,[peer+unread]",
});
export const account = shallowRef(null),
  offline = ref(!navigator.onLine),
  fault = ref(""),
  sendReads = ref(localStorage.reads !== "false");
let key;
export async function request(path, body, user = account.value) {
  const response = await fetch((apiOrigin || user.address) + "/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    redirect: "error",
    credentials: apiOrigin || user.address ? "omit" : "same-origin",
    headers: {
      ...(body && { "Content-Type": "application/json" }),
      ...(path !== "register" && { "X-Rasel-Token": user.token }),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const error = Error(
      (await response.json().catch(() => ({}))).error || "network",
    );
    error.status = response.status;
    throw error;
  }
  return response.json();
}
export async function init() {
  await ready;
  if (!crypto.subtle) throw Error("secure");
  key = await db.kv.get("key");
  if (!key) {
    const fresh = await vaultKey();
    key = await db.transaction("rw", db.kv, async () => {
      const other = await db.kv.get("key");
      if (other) return other;
      await db.kv.put(fresh, "key");
      return fresh;
    });
  }
  const saved = await db.kv.get("me");
  if (saved) {
    account.value = await unwrap(key, saved, "me");
    connect();
  } else if (await db.kv.get("enrollment")) await enroll();
}
export async function enroll(form) {
  if (form) {
    if (!form.name) throw Error("name");
    if (!/^[a-z0-9_]{3,24}$/.test(form.handle)) throw Error("handle");
    if (form.address) {
      if (!URL.canParse(form.address)) throw Error("secure");
      const url = new URL(form.address);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.pathname !== "/" ||
        url.search ||
        url.hash
      )
        throw Error("secure");
      form.address = url.origin;
    }
    const blob = await wrap(key, { ...form, ...identity() }, "enrollment");
    await db.transaction("rw", db.kv, async () => {
      if (await db.kv.get("me")) throw Error("reload");
      if (!(await db.kv.get("enrollment"))) await db.kv.add(blob, "enrollment");
    });
  }
  const pending = await db.kv.get("enrollment");
  const me = await unwrap(key, pending, "enrollment");
  delete me.invite;
  const { pk, handle, name, token } = me;
  incomplete.value = { handle, address: me.address };
  try {
    await request("register", { pk, handle, name, token }, me);
  } catch (e) {
    if (e.status === 400) {
      await db.kv.delete("enrollment");
      incomplete.value = null;
    }
    throw e;
  }
  const saved = await wrap(key, me, "me");
  await db.transaction("rw", db.kv, async () => {
    await db.kv.put(saved, "me");
    await db.kv.delete("enrollment");
  });
  incomplete.value = null;
  account.value = me;
  connect();
  navigator.storage?.persist?.().catch(() => {});
}
export async function abandon() {
  await db.transaction("rw", db.kv, async () => {
    if (await db.kv.get("me")) throw Error("reload");
    await db.kv.delete("enrollment");
  });
  incomplete.value = null;
}
async function pin(p) {
  const cached = await db.peers.get(p.handle);
  if (cached && cached.pk !== p.pk) throw Error("changed");
  if (!cached)
    await db.peers.add({
      handle: p.handle,
      name: p.name,
      pk: p.pk,
      updated: Date.now(),
    });
  return cached || p;
}
export async function lookup(input) {
  const handle = input.trim().toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9_]{3,24}$/.test(handle)) throw Error("handle");
  const found = await request("users/" + handle);
  if (found.handle !== handle) throw Error("integrity");
  return db.transaction("rw", db.peers, () => pin(found));
}
export async function draft(peer, text) {
  const id = "draft:" + peer;
  if (text === undefined) {
    const blob = await db.kv.get(id);
    return blob ? unwrap(key, blob, id) : "";
  }
  if (!text) return db.kv.delete(id);
  return db.kv.put(await wrap(key, text, id), id);
}
export const historyFor = (peer) =>
  db.messages
    .where("[peer+stamp]")
    .between([peer, Dexie.minKey], [peer, Dexie.maxKey]);
export const unreadFor = (peer) =>
  db.messages.where("[peer+unread]").equals([peer, 1]);
export function decrypt(peer, m) {
  if (!m) return "";
  try {
    return open(account.value, peer, m);
  } catch {
    fault.value = "integrity";
    return "⚠";
  }
}
export async function send(peer, text) {
  const me = account.value;
  if (!text.trim() || text.length > 3000) return;
  const m = {
    ...seal(me, peer, text),
    peer: peer.handle,
    sender: me.handle,
    recipient: peer.handle,
    stamp: Date.now(),
    state: 0,
    pending: 1,
  };
  await db.transaction("rw", db.messages, db.peers, db.kv, async () => {
    await db.messages.add(m);
    await db.peers.update(m.peer, { updated: m.stamp });
    await db.kv.delete("draft:" + m.peer);
  });
  wake();
}
export async function retry(m) {
  await db.messages.update([m.sender, m.id], { state: 0, pending: 1 });
  wake();
}
export async function markRead(peer) {
  const count = await unreadFor(peer).modify((m) => {
    delete m.unread;
    if (sendReads.value) m.ack = 3;
  });
  if (count) wake();
}
async function status(sender, id, state, stamp) {
  await db.messages
    .where("[sender+id]")
    .equals([sender, id])
    .modify((m) => {
      m.state = Math.max(m.state, state);
      m.stamp = stamp;
      delete m.pending;
    });
}
async function receive() {
  const me = account.value;
  while (true) {
    const after = (await db.kv.get("cursor")) || 0;
    const changes = await request("sync?after=" + after);
    if (!changes.length) return;
    await db.transaction("rw", db.messages, db.peers, db.kv, async () => {
      if (((await db.kv.get("cursor")) || 0) !== after) return;
      for (const row of changes) {
        const { sender, id, state, stamp, name, pk, nonce, box, recipient } =
          row;
        if (sender === me.handle) {
          await status(sender, id, state, stamp);
          continue;
        }
        const peer = { handle: sender, pk, name };
        try {
          if (recipient !== me.handle) throw Error();
          open(me, peer, row);
        } catch {
          fault.value = "integrity";
          continue;
        }
        try {
          await pin(peer);
        } catch (e) {
          if (e.message !== "changed") throw e;
          fault.value = "changed";
          continue;
        }
        if (!(await db.messages.get([sender, id]))) {
          await db.messages.add({
            peer: sender,
            sender,
            id,
            recipient,
            stamp,
            box,
            nonce,
            state,
            unread: 1,
            ack: 2,
          });
          await db.peers.update(sender, { updated: stamp });
        }
      }
      await db.kv.put(changes.at(-1).seq, "cursor");
    });
    if (changes.length < 50) return;
  }
}
async function flush() {
  for (const m of await db.messages
    .where("pending")
    .equals(1)
    .sortBy("stamp")) {
    const { id, recipient: to, box, nonce } = m;
    try {
      const result = await request("send", { id, to, box, nonce });
      await status(m.sender, id, result.state, result.stamp);
    } catch (e) {
      if (![400, 404, 409, 413].includes(e.status)) throw e;
      await db.messages.update([m.sender, id], {
        state: -1,
        pending: undefined,
      });
    }
  }
  for (const state of [2, 3]) {
    const rows = await db.messages.where("ack").equals(state).toArray();
    for (const sender of new Set(rows.map((m) => m.sender))) {
      const ids = rows.filter((m) => m.sender === sender).map((m) => m.id);
      while (ids.length) {
        const batch = ids.splice(0, 100);
        await request("ack", { sender, ids: batch, state });
        await db.messages
          .where("[sender+id]")
          .anyOf(batch.map((id) => [sender, id]))
          .filter((m) => m.ack === state)
          .modify({ ack: undefined });
      }
    }
  }
}
let socket,
  backoff = 1000,
  timer,
  again = false,
  running = false,
  reconnect;
function live() {}
export async function wake() {
  if (running) {
    again = true;
    return;
  }
  clearTimeout(timer);
  if (!navigator.onLine) {
    offline.value = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      await flush();
      await receive();
      await flush();
    } while (again);
    offline.value = false;
  } catch (e) {
    offline.value = true;
    if (e.status === 401) fault.value = "unauthorized";
    if (e.name === "QuotaExceededError") fault.value = "storage";
  } finally {
    running = false;
    if (!document.hidden)
      timer = setTimeout(
        wake,
        offline.value ? 4000 : socket?.readyState === 1 ? 45000 : 2000,
      );
  }
}
async function applyRemoval() {
  const removal = await request("removed");
  if (!removal) return;
  const { peer, ids } = removal;
  const keys = ids.flatMap((id) => [
    [peer, id],
    [account.value.handle, id],
  ]);
  await db.transaction("rw", db.messages, async () => {
    const rows = await db.messages.bulkGet(keys);
    const matches = keys.filter((k, i) => rows[i]?.peer === peer);
    if (matches.length) await db.messages.bulkDelete(matches);
  });
}
function connect() {
  applyRemoval().catch(() => {});

  const resume = () => {
    wake();
    live();
  };
  addEventListener("online", () => {
    resume();
    applyRemoval().catch(() => {});
  });
  addEventListener("offline", () => {
    offline.value = true;
    socket?.close();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearTimeout(timer);
      socket?.close();
    } else resume();
  });
  resume();
}
watch(sendReads, (v) => (localStorage.reads = v));

export async function snapshot() {
  const data = await db.transaction(
    "r",
    db.kv,
    db.peers,
    db.messages,
    async () => ({
      cursor: (await db.kv.get("cursor")) || 0,
      peers: await db.peers.toArray(),
      messages: await db.messages.toArray(),
    }),
  );
  data.drafts = await Promise.all(data.peers.map((p) => draft(p.handle)));
  return { ...data, me: { ...account.value, address: "" }, v: 1 };
}
export async function restore(data) {
  if (data.v !== 1 || !data.me?.token || data.me.address !== "")
    throw Error("invalid");
  const me = data.me;
  const verified = await request("self", undefined, me);
  if (verified.handle !== me.handle || verified.pk !== me.pk)
    throw Error("invalid");
  const saved = await wrap(key, me, "me");
  const drafts = await Promise.all(
    data.drafts.map(
      (d, i) => d && wrap(key, d, "draft:" + data.peers[i].handle),
    ),
  );
  await db.transaction("rw", db.kv, db.peers, db.messages, async () => {
    if (
      (await db.kv.get("me")) ||
      (await db.kv.get("enrollment")) ||
      (await db.messages.count())
    )
      throw Error("conflict");
    await db.peers.bulkAdd(data.peers);
    await db.messages.bulkAdd(data.messages);
    for (const [i, d] of drafts.entries())
      if (d) await db.kv.put(d, "draft:" + data.peers[i].handle);
    await db.kv.add(saved, "me");
    await db.kv.put(data.cursor, "cursor");
  });
  location.reload();
}
