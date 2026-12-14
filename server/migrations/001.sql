CREATE TABLE invites(
  id INTEGER PRIMARY KEY, digest TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL, used INTEGER
) STRICT;
CREATE TABLE accounts(
  handle TEXT PRIMARY KEY, name TEXT NOT NULL, pk TEXT UNIQUE NOT NULL,
  digest TEXT UNIQUE NOT NULL, created INTEGER NOT NULL
) STRICT;
CREATE TABLE messages(
  sender TEXT NOT NULL REFERENCES accounts(handle),
  id TEXT NOT NULL,
  recipient TEXT NOT NULL REFERENCES accounts(handle),
  nonce TEXT NOT NULL, box TEXT NOT NULL, stamp INTEGER NOT NULL,
  state INTEGER NOT NULL DEFAULT 1 CHECK(state BETWEEN 1 AND 3),
  PRIMARY KEY(sender,id), UNIQUE(sender,nonce)
) STRICT;
CREATE TABLE events(
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES accounts(handle),
  sender TEXT NOT NULL, id TEXT NOT NULL,
  FOREIGN KEY(sender,id) REFERENCES messages(sender,id)
) STRICT;
CREATE INDEX chronology ON messages(stamp);
CREATE INDEX stream ON events(owner,seq);
PRAGMA user_version=1;
