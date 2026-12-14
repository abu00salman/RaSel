import assert from "node:assert/strict"
import {DatabaseSync} from "node:sqlite"
import worker from "../dist/server/index.js"
const db=new DatabaseSync(':memory:')
db.exec("CREATE TABLE users(handle TEXT,invite TEXT);CREATE TABLE changes(owner TEXT,id TEXT,sender TEXT);CREATE TABLE msgs(id TEXT,sender TEXT,recipient TEXT)")
const owner='a'.repeat(64),peer='b'.repeat(64),ids=['A'.repeat(22),'B'.repeat(22),'C'.repeat(22)]
for (const [i,id] of ids.entries()){
 const a=i===1?'b':'a',b=i===1?'a':'b'
 db.prepare('INSERT INTO msgs VALUES(?,?,?)').run(id,a,b)
 for(const who of ['a','b'])db.prepare('INSERT INTO changes VALUES(?,?,?)').run(who,id,a)
}
db.prepare('INSERT INTO users VALUES(?,?),(?,?)').run('a',owner,'b',peer)
const DB={prepare:q=>({bind:(...args)=>({first:()=>db.prepare(q).get(...args),run:()=>db.prepare(q).run(...args)})}),batch:stmts=>stmts.map(s=>s.run())}
await worker.fetch(new Request('https://test.invalid/'),{DB,INBOX_REMOVAL:JSON.stringify({owner,peer,ids:ids.slice(0,2)})})
assert.deepEqual(db.prepare("SELECT id FROM changes WHERE owner='a'").all().map(x=>x.id),ids.slice(2))
assert.equal(db.prepare("SELECT count(*) n FROM changes WHERE owner='b'").get().n,3)
assert.equal(db.prepare("SELECT count(*) n FROM msgs").get().n,3)
console.log("Scoped removal preserves later messages and the other inbox")
