import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { connect, invite } from "../server/db.js";
import { service } from "../server/app.js";
import { ready, identity, seal, open, random } from "../src/crypto.js";
import { WebSocket } from "ws";
await ready;
test("private enrollment, websocket sync, ACLs, idempotency, monotonic receipts", async (t) => {
  const db = connect(":memory:"),
    admin = random(32),
    server = service(db, { admin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  t.after(() => {
    server.close();
    db.close();
  });
  async function api(path, user, body, status = 200) {
    const response = await fetch(base + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + user.token,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, status, path + " " + (result.error || ""));
    return result;
  }
  const [a, b, c] = ["alice", "bob", "cathy"].map((handle) => ({
    ...identity(),
    handle,
  }));
  function reg({ handle, pk, token }, code, status = 201) {
    return api(
      "register",
      {},
      { handle, name: handle, pk, token, invite: code },
      status,
    );
  }
  const code = invite(db);
  await reg(a, code);
  await reg(a, code, 200);
  await reg(b, code, 400);
  await reg(b, invite(db));
  await reg(c, invite(db));
  await api("sync", {}, undefined, 401);
  await api("admin/stats", a, undefined, 401);
  const other = await api("users/bob", a);
  assert.deepEqual(Object.keys(other).sort(), ["handle", "name", "pk"]);
  const socket = new WebSocket(base.replace("http", "ws") + "/live");
  t.after(() => socket.terminate());
  await once(socket, "open");
  socket.send(b.token);
  await once(socket, "message");
  const push = once(socket, "message", { signal: AbortSignal.timeout(3000) });
  const msg = { ...seal(a, b, "hello"), to: b.handle };
  await Promise.all(Array.from({ length: 5 }, () => api("send", a, msg)));
  assert.equal((await push)[0].toString(), "sync");
  await api("send", a, { ...msg, to: c.handle }, 409);
  await api("send", a, { text: "plaintext" }, 400);
  const list = await api("sync", b);
  assert.equal(list.length, 1);
  assert.equal(open(b, a, list[0]), "hello");
  assert.deepEqual(await api("sync?after=" + list[0].seq, b), []);
  assert.deepEqual(await api("sync", c), []);
  const ack = { sender: a.handle, ids: [msg.id], state: 3 };
  await api("ack", c, ack);
  assert.deepEqual(await api("sync", a), []);
  await api("ack", b, ack);
  await api("ack", b, { ...ack, state: 2 });
  const receipts = await api("sync", a);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].state, 3);
  const stats = await api("admin/stats", { token: admin });
  assert.equal(stats.accounts, 3);
  assert.ok(!JSON.stringify(stats).includes(msg.box));
  const issued = await api("admin/invite", { token: admin }, {});
  const { invites } = await api("admin/stats", { token: admin });
  await api("admin/revoke", { token: admin }, { id: invites[0].id });
  await reg({ ...identity(), handle: "four" }, issued.code, 400);
});
