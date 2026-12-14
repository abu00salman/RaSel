import { DatabaseSync, backup } from "node:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
process.umask(0o077);
const [source, target] = process.argv.slice(2);
if (
  !source ||
  !target ||
  !existsSync(source) ||
  ["", "-wal", "-shm"].some((s) => existsSync(target + s))
)
  throw Error("Specify a backup and a NEW database path");
const db = new DatabaseSync(source, { readOnly: true });
if (
  db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
  db.prepare("PRAGMA user_version").get().user_version !== 1 ||
  db.prepare("PRAGMA foreign_key_check").get()
)
  throw Error("Invalid backup");
db.prepare("SELECT handle,pk,digest FROM accounts").all();
mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
await backup(db, target);
db.close();
console.log("Restored", resolve(target));
