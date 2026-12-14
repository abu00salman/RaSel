import { test, expect } from "@playwright/test";
import { once } from "node:events";
import { connect, invite } from "../server/db.js";
import { service } from "../server/app.js";
import { ready, identity } from "../src/crypto.js";
test("indexed local thread with 100,000 rows", async ({ page }) => {
  test.setTimeout(120000);
  await ready;
  const db = connect(":memory:"),
    server = service(db);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    const { pk, token } = identity();
    await fetch(base + "/api/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Peer",
        handle: "peer",
        pk,
        token,
        invite: invite(db),
      }),
    });
    await page.goto(base + "/#invite=" + invite(db));
    await page.fill("[name=name]", "Test");
    await page.fill("[name=handle]", "bench");
    await page.click("button.primary");
    await page.click(".new");
    await page.fill("[name=target]", "peer");
    await page.click("dialog .primary");
    await page.fill("textarea", "Recent message");
    await page.click(".composer button");
    await page.waitForSelector("[aria-label=Sent]");
    for (let i = 1; i < 80; i++) {
      await page.fill("textarea", "Recent " + i);
      await page.click(".composer button");
    }
    await expect(page.locator("[aria-label=Sent]")).toHaveCount(40, {
      timeout: 15000,
    });
    // Index-only fixtures are older than the newest 80. Never render, decrypt or send them.
    await page.evaluate(async () => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open("rasel");
        r.onsuccess = () => resolve(r.result);
      });
      const real = await new Promise((resolve) => {
        const r = db.transaction("messages").objectStore("messages").getAll();
        r.onsuccess = () =>
          resolve(r.result.sort((a, b) => a.stamp - b.stamp)[0]);
      });
      for (let j = 1; j < 99921; j += 2000) {
        await new Promise((resolve, reject) => {
          const tx = db.transaction("messages", "readwrite"),
            store = tx.objectStore("messages");
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error);
          for (let i = j; i < Math.min(99921, j + 2000); i++)
            store.put({ ...real, id: "fixture" + i, stamp: real.stamp - i });
        });
      }
      db.close();
    });
    await page.reload();
    await page.locator(".chat").waitFor();
    const elapsed = await page.evaluate(async () => {
      const start = performance.now();
      document.querySelector(".chat").click();
      while (document.querySelectorAll(".bubble").length !== 40)
        await new Promise(requestAnimationFrame);
      return performance.now() - start;
    });
    console.log("100000 rows: click to 40 DOM bubbles at RAF (ms)", elapsed);
    await expect(page.locator(".bubble")).toHaveCount(40);
    await page.click(".older");
    await expect(page.locator(".bubble")).toHaveCount(80);
    await expect(page.locator(".bubble")).not.toContainText(["⚠"]);
  } finally {
    server.close();
    db.close();
  }
});
