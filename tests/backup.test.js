import { test } from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { connect, invite } from "../server/db.js";
test("consistent online backup, restore to a new path only", () => {
  const dir = mkdtempSync(tmpdir() + "/rasel-");
  const source = dir + "/db",
    save = dir + "/backup",
    copy = dir + "/copy";
  const db = connect(source);
  invite(db);
  execFileSync(process.execPath, ["server/cli.js", "backup", save], {
    env: { ...process.env, DB_PATH: source },
  });
  invite(db);
  db.close();
  const restore = () =>
    execFileSync(process.execPath, ["scripts/restore.js", save, copy], {
      stdio: "pipe",
    });
  restore();
  assert.throws(restore);
  const other = connect(copy);
  assert.equal(other.prepare("SELECT COUNT(*) n FROM invites").get().n, 1);
  other.close();
});
