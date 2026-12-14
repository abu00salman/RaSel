import { connect } from "./db.js";
import { service } from "./app.js";
process.umask(0o077);
const db = connect();
const server = service(db);
server.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "127.0.0.1",
  () => console.log("RaSel listening", server.address().port),
);
