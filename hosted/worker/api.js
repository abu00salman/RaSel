const json = (data, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const error = (error, status = 400) => json({ error }, status);
const handle = (x) => typeof x === "string" && /^[a-z0-9_]{3,24}$/.test(x);
const valid = (x, n) =>
  typeof x === "string" && x.length === n && /^[a-zA-Z0-9_-]+$/.test(x);
async function hash(value) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
const schema = [
  "CREATE TABLE IF NOT EXISTS users(handle TEXT PRIMARY KEY, name TEXT, pk TEXT UNIQUE, token TEXT UNIQUE, invite TEXT UNIQUE)",
  "CREATE TABLE IF NOT EXISTS msgs(sender TEXT, recipient TEXT,id TEXT,box TEXT,nonce TEXT,stamp INTEGER,state INTEGER DEFAULT 1,PRIMARY KEY(sender,id),UNIQUE(sender,nonce))",
  "CREATE TABLE IF NOT EXISTS changes(seq INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT,sender TEXT,id TEXT)",
  "CREATE INDEX IF NOT EXISTS stream ON changes(owner,seq)",
  "CREATE TRIGGER IF NOT EXISTS sent AFTER INSERT ON msgs BEGIN INSERT INTO changes(owner,sender,id) VALUES(NEW.recipient,NEW.sender,NEW.id); END",
  "CREATE TRIGGER IF NOT EXISTS receipt AFTER UPDATE OF state ON msgs BEGIN INSERT INTO changes(owner,sender,id) VALUES(NEW.sender,NEW.sender,NEW.id); END",
];
let streamReady = false;
let signalsReady = false;
let initialized;
// Apply a narrowly scoped, operator-approved removal to one inbox.
// Never remove the peer's delivery records or any shared payload.
let cleanup;
async function reconcile(db, config) {
  const { owner, peer, ids } = JSON.parse(config);
  if (
    ![owner, peer].every((v) => /^[a-f0-9]{64}$/.test(v)) ||
    owner === peer ||
    !Array.isArray(ids) ||
    ids.length > 20 ||
    !ids.every((id) => valid(id, 22))
  )
    throw Error("Invalid removal scope");
  const ownerRow = await db
    .prepare("SELECT handle FROM users WHERE invite=?")
    .bind(owner)
    .first();
  const peerRow = await db
    .prepare("SELECT handle FROM users WHERE invite=?")
    .bind(peer)
    .first();
  if (!ownerRow || !peerRow) return;
  const a = ownerRow.handle,
    b = peerRow.handle;
  await db.batch(
    ids.map((id) =>
      db
        .prepare(
          "DELETE FROM changes WHERE owner=? AND id=? AND EXISTS (SELECT 1 FROM msgs WHERE msgs.sender=changes.sender AND msgs.id=changes.id AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?)))",
        )
        .bind(a, id, a, b, b, a),
    ),
  );
  return { owner: a, peer: b, ids };
}
async function api(req, db, url, removed) {
  const path = url.pathname.slice(5),
    post = req.method === "POST";
  const q = (sql, ...params) => db.prepare(sql).bind(...params);
  let b = {};
  if (post) {
    if (
      !req.headers.get("content-type")?.includes("application/json") ||
      Number(req.headers.get("content-length")) >
        (path === "media" ? 780000 : path === "stream" ? 270000 : 42000)
    )
      return error("invalid");
    try {
      b = await req.json();
    } catch {
      return error("invalid");
    }
    if (!b || typeof b !== "object") return error("invalid");
  }
  if (post && path === "register") {
    const { name, handle: h, pk, token } = b;
    if (!handle(h)) return error("handle");
    if (
      typeof name !== "string" ||
      name.length > 48 ||
      !name.trim() ||
      /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)
    )
      return error("name");
    if (!valid(pk, 43) || !valid(token, 43) || /^A+$/.test(pk))
      return error("invalid");
    if (!initialized) {
      await db.batch([
        ...schema.map((s) => db.prepare(s)),
        db.prepare(
          "CREATE TABLE IF NOT EXISTS signup_limits(bucket TEXT PRIMARY KEY, attempts INTEGER, expires INTEGER)",
        ),
      ]);
      initialized = true;
    }
    const digest = await hash(token);
    const existing = await q(
      "SELECT handle,pk FROM users WHERE token=?",
      digest,
    ).first();
    if (existing)
      return existing.handle === h && existing.pk === pk
        ? json({ handle: h })
        : error("taken");
    const now = Date.now(),
      hour = Math.floor(now / 3600000);
    const bucket = await hash(
      hour + "-" + (req.headers.get("CF-Connecting-IP") || "unknown"),
    );
    const [, limit] = await db.batch([
      q("DELETE FROM signup_limits WHERE expires<?", now),
      q(
        "INSERT INTO signup_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts",
        bucket,
        (hour + 1) * 3600000,
      ),
    ]);
    if (limit.results[0].attempts > 20) return error("rate", 429);
    const result = await q(
      "INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)",
      h,
      name.trim(),
      pk,
      digest,
      null,
    ).run();
    return result.meta.changes ? json({ handle: h }, 201) : error("taken");
  }
  const token = req.headers.get("X-Rasel-Token");
  if (!valid(token, 43)) return error("unauthorized", 401);
  const me = (
    await q("SELECT handle FROM users WHERE token=?", await hash(token)).first()
  )?.handle;
  if (!me) return error("unauthorized", 401);
  if (!post && path === "removed")
    return json(
      removed?.owner === me ? { peer: removed.peer, ids: removed.ids } : null,
    );
  if (path === "stream") {
    if (!streamReady) {
      await db
        .prepare(
          "CREATE TABLE IF NOT EXISTS frames(seq INTEGER PRIMARY KEY AUTOINCREMENT,session TEXT,sender TEXT,recipient TEXT,stamp INTEGER,id TEXT,nonce TEXT,box TEXT)",
        )
        .run();
      streamReady = true;
    }
    const session = post ? b.session : url.searchParams.get("session");
    if (!valid(session, 22)) return error("invalid");
    const now = Date.now();
    if (post) {
      if (b.clear === true) {
        await q(
          "DELETE FROM frames WHERE session=? AND sender=?",
          session,
          me,
        ).run();
        return json({ ok: true });
      }
      const { to, id, box, nonce } = b;
      if (
        !handle(to) ||
        !valid(id, 22) ||
        !valid(nonce, 32) ||
        typeof box !== "string" ||
        box.length > 260000 ||
        !valid(box, box.length)
      )
        return error("invalid");
      await db.batch([
        q("DELETE FROM frames WHERE stamp<?", now - 6000),
        q(
          "INSERT INTO frames(session,sender,recipient,stamp,id,nonce,box) VALUES(?,?,?,?,?,?,?)",
          session,
          me,
          to,
          now,
          id,
          nonce,
          box,
        ),
      ]);
      return json({ ok: true });
    }
    const data = await q(
      "SELECT * FROM frames WHERE session=? AND recipient=? AND seq>? AND stamp>? ORDER BY seq DESC LIMIT 3",
      session,
      me,
      Number(url.searchParams.get("after")) || 0,
      now - 3000,
    ).all();
    return json(data.results.reverse());
  }
  if (path === "self" && !post)
    return json(
      await q("SELECT handle,pk FROM users WHERE handle=?", me).first(),
    );
  if (path === "media") {
    await db
      .prepare(
        "CREATE TABLE IF NOT EXISTS parts(file TEXT,n INTEGER,sender TEXT,recipient TEXT,data TEXT,PRIMARY KEY(file,n))",
      )
      .run();
    const file = post ? b.file : url.searchParams.get("file"),
      n = post ? b.n : Number(url.searchParams.get("n"));
    if (!valid(file, 22) || !Number.isInteger(n) || n < 0 || n >= 32)
      return error("invalid");
    if (post) {
      if (
        !handle(b.to) ||
        typeof b.data !== "string" ||
        b.data.length > 720000 ||
        !valid(b.data, b.data.length)
      )
        return error("invalid");
      const saved = await q(
        "INSERT OR IGNORE INTO parts VALUES(?,?,?,?,?)",
        file,
        n,
        me,
        b.to,
        b.data,
      ).run();
      return saved.meta.changes ? json({ ok: true }) : error("conflict", 409);
    }
    const part = await q(
      "SELECT data FROM parts WHERE file=? AND n=? AND (sender=? OR recipient=?)",
      file,
      n,
      me,
      me,
    ).first();
    return part ? json(part) : error("missing", 404);
  }
  if (path === "signal") {
    if (!signalsReady) {
      await db
        .prepare(
          "CREATE TABLE IF NOT EXISTS signals(seq INTEGER PRIMARY KEY AUTOINCREMENT,sender TEXT,recipient TEXT,id TEXT UNIQUE,box TEXT,nonce TEXT,stamp INTEGER)",
        )
        .run();
      signalsReady = true;
    }
    const now = Date.now();
    if (post) {
      const { to, id, box, nonce } = b;
      if (
        !handle(to) ||
        to === me ||
        !valid(id, 22) ||
        !valid(nonce, 32) ||
        typeof box !== "string" ||
        box.length > 39000 ||
        !valid(box, box.length)
      )
        return error("invalid");
      await db.batch([
        q("DELETE FROM signals WHERE stamp<?", now - 65000),
        q(
          "INSERT OR IGNORE INTO signals(sender,recipient,id,box,nonce,stamp) VALUES(?,?,?,?,?,?)",
          me,
          to,
          id,
          box,
          nonce,
          now,
        ),
      ]);
      return json({ ok: true });
    }
    return json(
      (
        await q(
          "SELECT * FROM signals WHERE recipient=? AND seq>? AND stamp>? ORDER BY seq LIMIT 20",
          me,
          Number(url.searchParams.get("after")) || 0,
          now - 60000,
        ).all()
      ).results,
    );
  }
  if (!post && path.startsWith("users/")) {
    const peer = await q(
      "SELECT handle,pk,name FROM users WHERE handle=? AND handle<>?",
      path.slice(6),
      me,
    ).first();
    return peer ? json(peer) : error("missing", 404);
  }
  if (post && path === "send") {
    const { to, id, box, nonce } = b;
    if (
      !handle(to) ||
      to === me ||
      !valid(id, 22) ||
      !valid(nonce, 32) ||
      typeof box !== "string" ||
      box.length < 23 ||
      box.length > 26667 ||
      !valid(box, box.length)
    )
      return error("invalid");
    if (!(await q("SELECT 1 FROM users WHERE handle=?", to).first()))
      return error("missing", 404);
    const [, result] = await db.batch([
      q(
        "INSERT OR IGNORE INTO msgs(sender,recipient,id,box,nonce,stamp) VALUES(?,?,?,?,?,?)",
        me,
        to,
        id,
        box,
        nonce,
        Date.now(),
      ),
      q(
        "SELECT stamp,state FROM msgs WHERE sender=? AND recipient=? AND id=? AND box=? AND nonce=?",
        me,
        to,
        id,
        box,
        nonce,
      ),
    ]);
    return result.results.length
      ? json(result.results[0])
      : error("conflict", 409);
  }
  if (!post && path === "sync") {
    const after = Number(url.searchParams.get("after") || 0);
    if (!Number.isSafeInteger(after) || after < 0) return error("invalid");
    return json(
      (
        await q(
          "SELECT c.seq,m.*,u.pk,u.name FROM changes c JOIN msgs m ON c.sender=m.sender AND c.id=m.id JOIN users u ON m.sender=u.handle WHERE c.owner=? AND c.seq>? ORDER BY c.seq LIMIT 50",
          me,
          after,
        ).all()
      ).results,
    );
  }
  if (post && path === "ack") {
    const { ids, state, sender } = b;
    if (
      ![2, 3].includes(state) ||
      !handle(sender) ||
      !Array.isArray(ids) ||
      ids.length > 100 ||
      !ids.length ||
      ids.some((id) => !valid(id, 22))
    )
      return error("invalid");
    await db.batch(
      ids.map((id) =>
        q(
          "UPDATE msgs SET state=? WHERE sender=? AND id=? AND recipient=? AND state<?",
          state,
          sender,
          id,
          me,
          state,
        ),
      ),
    );
    return json({ ok: true });
  }
  return error("missing", 404);
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    let removed;
    if (env.INBOX_REMOVAL) {
      try {
        cleanup ??= reconcile(env.DB, env.INBOX_REMOVAL);
        removed = await cleanup;
      } catch {
        cleanup = undefined;
      }
    }
    if (url.pathname.startsWith("/api/")) {
      const pages = "https://abu00salman.github.io";
      let result;
      try {
        result =
          req.method === "OPTIONS"
            ? new Response(null, { status: 204 })
            : await api(req, env.DB, url, removed);
      } catch {
        result = error("server", 500);
      }
      result.headers.set("Vary", "Origin");
      const origin = req.headers.get("Origin");
      if (
        [pages, "capacitor://localhost", "https://localhost"].includes(origin)
      ) {
        result.headers.set("Access-Control-Allow-Origin", origin);
        result.headers.set(
          "Access-Control-Allow-Headers",
          "Content-Type, X-Rasel-Token",
        );
        result.headers.set(
          "Access-Control-Allow-Methods",
          "GET, POST, OPTIONS",
        );
        result.headers.set("Access-Control-Max-Age", "3600");
      }
      return result;
    }
    const asset = assets[url.pathname === "/" ? "/index.html" : url.pathname];
    if (!asset) return new Response("Not found", { status: 404 });
    return new Response(
      Uint8Array.from(atob(asset[1]), (c) => c.charCodeAt(0)),
      {
        headers: {
          "Content-Type": asset[0],
          "Cache-Control": "no-cache",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy":
            "default-src 'self'; media-src 'self' blob:; img-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
        },
      },
    );
  },
};
