import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { dirname } from "node:path";

export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
export function connect(file = process.env.DB_PATH || "data/rasel.sqlite") {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON",
  );
  transaction(db, () => {
    const version = db.prepare("PRAGMA user_version").get().user_version;
    if (version === 0)
      db.exec(
        readFileSync(new URL("./migrations/001.sql", import.meta.url), "utf8"),
      );
    else if (version !== 1) throw Error("Unknown schema version");
  });
  return db;
}
export function invite(db) {
  const code = randomBytes(16).toString("base64url");
  db.prepare("INSERT INTO invites(digest,expires) VALUES (?,?)").run(
    digest(code),
    Date.now() + 7 * 86400000,
  );
  return code;
}
