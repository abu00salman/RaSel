import { connect, invite } from "./db.js";
import { backup } from "node:sqlite";
import { existsSync } from "node:fs";
process.umask(0o077);
const [action, file] = process.argv.slice(2);
const db = connect();
if (action === "invite") console.log(invite(db));
else if (action === "backup" && file && !existsSync(file))
  await backup(db, file);
else if (action === "check")
  console.log(db.prepare("PRAGMA integrity_check").get());
else throw Error("Expected invite, check or backup <new file>");
db.close();
