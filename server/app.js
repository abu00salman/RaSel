import express from "express";
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { WebSocketServer } from "ws";
import { digest, invite, transaction } from "./db.js";
import { fileURLToPath } from "node:url";

const validHandle = (s) => typeof s === "string" && /^[a-z0-9_]{3,24}$/.test(s);
const base64 = (s, min, max = min) =>
  typeof s === "string" &&
  s.length <= max * 2 &&
  Buffer.from(s, "base64url").toString("base64url") === s &&
  Buffer.from(s, "base64url").length >= min &&
  Buffer.from(s, "base64url").length <= max;
const reject = (res, error, status = 400) => res.status(status).json({ error });
export function service(
  db,
  { origin = process.env.PUBLIC_ORIGIN, admin = process.env.ADMIN_TOKEN } = {},
) {
  const app = express(),
    server = createServer(app);
  app.disable("x-powered-by");
  const sockets = new Map(),
    limits = new Map();
  const lookup = db.prepare("SELECT handle FROM accounts WHERE digest=?");
  const identify = (s) => base64(s, 32) && lookup.get(digest(s))?.handle;
  const ping = (user) => {
    for (const socket of sockets.get(user) || [])
      if (socket.readyState === 1) socket.send("sync");
  };
  const allowed = (key, max) => {
    let value = limits.get(key);
    if (!value || Date.now() > value.until) {
      value = { count: 0, until: Date.now() + 60000 };
      limits.set(key, value);
    }
    return ++value.count <= max;
  };
  const ws = new WebSocketServer({
    server,
    path: "/live",
    maxPayload: 256,
    perMessageDeflate: false,
  });
  ws.on("connection", (socket, req) => {
    socket.on("error", () => socket.terminate());
    if (!allowed("socket" + req.socket.remoteAddress, 600))
      return socket.terminate();
    const timeout = setTimeout(() => socket.terminate(), 6000);
    socket.alive = true;
    socket.on("pong", () => (socket.alive = true));
    socket.once("message", (data) => {
      const user = identify(data.toString());
      if (!user) return socket.close(4001);
      clearTimeout(timeout);
      const group = sockets.get(user) || new Set();
      if (group.size >= 8) return socket.close(4008);
      sockets.set(user, group);
      group.add(socket);
      socket.on("close", () => {
        group.delete(socket);
        if (!group.size) sockets.delete(user);
      });
      socket.send("sync");
    });
  });
  const timer = setInterval(() => {
    for (const [key, v] of limits) if (v.until < Date.now()) limits.delete(key);
    for (const socket of ws.clients) {
      if (!socket.alive) socket.terminate();
      else {
        socket.alive = false;
        socket.ping();
      }
    }
  }, 30000).unref();
  server.on("close", () => clearInterval(timer));
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss: ws:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
    });
    const src = req.get("Origin");
    if (
      src &&
      ["https://localhost", "capacitor://localhost", origin].includes(src)
    ) {
      res.set({
        "Access-Control-Allow-Origin": src,
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        Vary: "Origin",
      });
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
    next();
  });
  app.get("/healthz", (_, res) =>
    res.json({ ready: db.prepare("SELECT 1 AS ready").get().ready === 1 }),
  );
  app.use("/api", express.json({ limit: "32kb" }));
  app.use("/api", (req, res, next) => {
    req.token = req
      .get("authorization")
      ?.match(/^Bearer ([A-Za-z0-9_-]+)$/)?.[1];
    if (req.method === "POST" && (!req.body || Array.isArray(req.body)))
      return reject(res, "invalid");
    next();
  });
  app.use("/api/admin", (req, res, next) => {
    if (
      !admin ||
      admin.length < 32 ||
      !req.token ||
      !timingSafeEqual(
        Buffer.from(digest(admin)),
        Buffer.from(digest(req.token)),
      )
    )
      return reject(res, "unauthorized", 401);
    next();
  });
  app.get("/api/admin/stats", (_, res) =>
    res.json({
      accounts: db.prepare("SELECT count(*) AS n FROM accounts").get().n,
      online: sockets.size,
      bytes: db
        .prepare(
          "SELECT page_count*page_size AS n FROM pragma_page_count(),pragma_page_size()",
        )
        .get().n,
      invites: db
        .prepare(
          "SELECT id,expires FROM invites WHERE used IS NULL AND expires>? ORDER BY id DESC",
        )
        .all(Date.now()),
    }),
  );
  app.post("/api/admin/invite", (_, res) => res.json({ code: invite(db) }));
  app.post("/api/admin/revoke", (req, res) => {
    if (!Number.isSafeInteger(req.body.id)) return reject(res, "invalid");
    db.prepare("DELETE FROM invites WHERE id=? AND used IS NULL").run(
      req.body.id,
    );
    res.json({ ok: true });
  });
  app.post("/api/register", (req, res) => {
    if (!allowed("signup" + req.ip, 60)) return reject(res, "rate", 429);
    const { name, handle, pk, invite: code, token } = req.body;
    if (!validHandle(handle)) return reject(res, "handle");
    if (
      typeof name !== "string" ||
      name.length > 48 ||
      !name.trim() ||
      /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)
    )
      return reject(res, "name");
    if (!base64(token, 32) || !base64(pk, 32) || /^A+$/.test(pk))
      return reject(res, "invalid");
    if (
      identify(token) === handle &&
      db
        .prepare("SELECT 1 FROM accounts WHERE handle=? AND pk=?")
        .get(handle, pk)
    )
      return res.json({ handle });
    if (!base64(code, 16)) return reject(res, "invite");
    const failure = transaction(db, () => {
      const row = db
        .prepare(
          "SELECT id FROM invites WHERE digest=? AND used IS NULL AND expires>?",
        )
        .get(digest(code), Date.now());
      if (!row) return "invite";
      if (
        !db
          .prepare("INSERT OR IGNORE INTO accounts VALUES(?,?,?,?,?)")
          .run(handle, name.trim(), pk, digest(token), Date.now()).changes
      )
        return "taken";
      db.prepare("UPDATE invites SET used=? WHERE id=?").run(
        Date.now(),
        row.id,
      );
    });
    if (failure) return reject(res, failure);
    res.status(201).json({ handle });
  });
  app.use("/api", (req, res, next) => {
    req.user = identify(req.token);
    if (!req.user) return reject(res, "unauthorized", 401);
    if (!allowed("user" + req.user, 600)) return reject(res, "rate", 429);
    next();
  });
  app.get("/api/users/:handle", (req, res) => {
    const other = db
      .prepare("SELECT handle,name,pk FROM accounts WHERE handle=?")
      .get(req.params.handle);
    if (!other || other.handle === req.user) return reject(res, "missing", 404);
    res.json(other);
  });
  const event = db.prepare("INSERT INTO events(owner,sender,id) VALUES(?,?,?)");
  app.post("/api/send", (req, res) => {
    const sender = req.user,
      { id, to, nonce, box } = req.body;
    if (
      !validHandle(to) ||
      sender === to ||
      !base64(id, 16) ||
      !base64(nonce, 24) ||
      !base64(box, 17, 20000)
    )
      return reject(res, "invalid");
    if (!db.prepare("SELECT 1 FROM accounts WHERE handle=?").get(to))
      return reject(res, "missing", 404);
    const row = transaction(db, () => {
      if (
        db
          .prepare(
            "INSERT OR IGNORE INTO messages(sender,id,recipient,nonce,box,stamp) VALUES(?,?,?,?,?,max(?,coalesce((SELECT max(stamp)+1 FROM messages),0)))",
          )
          .run(sender, id, to, nonce, box, Date.now()).changes
      )
        event.run(to, sender, id);
      return db
        .prepare(
          "SELECT stamp,state FROM messages WHERE sender=? AND id=? AND recipient=? AND nonce=? AND box=?",
        )
        .get(sender, id, to, nonce, box);
    });
    if (!row) return reject(res, "conflict", 409);
    ping(to);
    res.json(row);
  });
  app.get("/api/sync", (req, res) => {
    const after = Number(req.query.after || 0);
    if (!Number.isSafeInteger(after) || after < 0)
      return reject(res, "invalid");
    const list = db
      .prepare(
        `SELECT e.seq,m.sender,m.id,m.recipient,m.stamp,m.state,
 CASE WHEN m.recipient=e.owner THEN m.box END AS box,
 CASE WHEN m.recipient=e.owner THEN m.nonce END AS nonce,a.name,a.pk
 FROM events e JOIN messages m ON e.sender=m.sender AND e.id=m.id
 JOIN accounts a ON a.handle=m.sender WHERE e.owner=? AND e.seq>? ORDER BY e.seq LIMIT 50`,
      )
      .all(req.user, after);
    res.json(list);
  });
  app.post("/api/ack", (req, res) => {
    const { sender, ids, state } = req.body;
    if (
      !validHandle(sender) ||
      ![2, 3].includes(state) ||
      !Array.isArray(ids) ||
      ids.length > 100 ||
      ids.some((id) => !base64(id, 16))
    )
      return reject(res, "invalid");
    const update = db.prepare(
      "UPDATE messages SET state=? WHERE sender=? AND id=? AND recipient=? AND state<?",
    );
    transaction(db, () => {
      for (const id of ids)
        if (update.run(state, sender, id, req.user, state).changes)
          event.run(sender, sender, id);
    });
    ping(sender);
    res.json({ ok: true });
  });
  app.use("/api", (_, res) => reject(res, "missing", 404));
  app.use(
    express.static(fileURLToPath(new URL("../dist", import.meta.url)), {
      cacheControl: false,
    }),
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.status === 400 || err.status === 413)
      return reject(res, "invalid", err.status);
    console.error("request failure", err.code || "unknown");
    reject(res, "server", 500);
  });
  return server;
}
