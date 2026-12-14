import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ready,
  identity,
  seal,
  open,
  wrap,
  unwrap,
  vaultKey,
  fingerprint,
} from "../src/crypto.js";
await ready;
const a = { ...identity(), handle: "alice" },
  b = { ...identity(), handle: "bob" };
test("authenticated encryption, tampering, replay under another id, wrong device", async () => {
  const text = "السلام عليكم 👋🏽 hello";
  const m = { ...seal(a, b, text), sender: a.handle, recipient: b.handle };
  assert.equal(open(b, a, m), text);
  assert.equal(open(a, b, m), text);
  assert.notEqual(m.nonce, seal(a, b, text).nonce);
  assert.notEqual(await fingerprint(a.pk), await fingerprint(b.pk));
  assert.throws(() => open(identity(), a, m));
  assert.throws(() => open(b, a, { ...m, id: "another" }));
  assert.throws(() => open(b, a, { ...m, recipient: "eve" }));
  const data = Buffer.from(m.box, "base64url");
  data[4] ^= 1;
  assert.throws(() => open(b, a, { ...m, box: data.toString("base64url") }));
});
test("vault key is non-extractable and binds record labels", async () => {
  const key = await vaultKey(),
    wrapped = await wrap(key, a, "me");
  assert.deepEqual(await unwrap(key, wrapped, "me"), a);
  await assert.rejects(crypto.subtle.exportKey("raw", key));
  await assert.rejects(unwrap(key, wrapped, "draft"));
});
