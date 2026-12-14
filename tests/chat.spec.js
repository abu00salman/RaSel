import { test, expect } from "@playwright/test";
import { service } from "../server/app.js";
import { connect, invite } from "../server/db.js";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
const db = connect(":memory:"),
  admin = randomBytes(32).toString("base64url");
const server = service(db, { admin });
let base;
test.beforeAll(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});
test.afterAll(() => {
  server.close();
  db.close();
});
async function register(browser, handle, name, locale, width) {
  const page = await browser.newPage({
    locale,
    viewport: { width, height: 844 },
  });
  page.on("pageerror", (e) => console.error("Browser error", e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 140));
  });
  await page.goto(base);
  await page.locator("input[name=name]").fill(name, { timeout: 5000 });
  await page.locator("input[name=handle]").fill(handle);
  await page.locator("input[name=invite]").fill(invite(db));
  await expect(page.locator("html")).toHaveAttribute(
    "dir",
    locale === "ar" ? "rtl" : "ltr",
  );
  await page.screenshot({ path: "test-results/signup-" + locale + ".png" });
  await page.locator("button.primary").click();
  await expect(page.locator("nav")).toBeVisible();
  return page;
}
async function send(page, text) {
  await page.locator("textarea").fill(text);
  await page.locator(".composer button").click();
  await expect(
    page.locator(".feed").getByText(text, { exact: true }),
  ).toBeVisible();
}
test("two independent devices, delivery, restart, offline queue, read privacy", async ({
  browser,
}) => {
  const a = await register(browser, "reem", "ريم", "ar", 390);
  const b = await register(browser, "sara", "Sara", "en", 1280);
  await a.locator(".new").click();
  await a.locator("[name=target]").fill("@sara");
  await a.locator("dialog .primary").click();
  const secret = "كيف حالك اليوم؟ ❤️";
  await a.locator(".composer").waitFor();
  await a.evaluate(() => {
    document.querySelector(".composer").addEventListener(
      "submit",
      () => {
        window.start = performance.now();
        const obs = new MutationObserver(() => {
          if (document.querySelector(".mine")) {
            window.latency = performance.now() - window.start;
            obs.disconnect();
          }
        });
        obs.observe(document.querySelector(".feed"), {
          childList: true,
          subtree: true,
        });
      },
      { once: true },
    );
  });
  await send(a, secret);
  console.log(
    "Submit to local DOM insertion (ms)",
    await a.evaluate(() => window.latency),
  );
  await expect(b.locator(".chat")).toContainText(secret);
  await expect(a.locator('[aria-label="تم التسليم"]')).toBeVisible();
  await b.locator(".chat").click();
  await expect(a.locator('[aria-label="تمت القراءة"]')).toBeVisible();
  await send(b, "All good الحمد لله");
  await expect(a.locator(".feed")).toContainText("All good");
  await a.locator(".thread header button").last().click();
  await b.locator(".thread header button").last().click();
  expect(await a.locator("code").allTextContents()).toEqual(
    (await b.locator("code").allTextContents()).reverse(),
  );
  for (const p of [a, b]) await p.keyboard.press("Escape");
  await a.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await a.context().setOffline(true);
  await send(a, "رسالة عند عودة الإنترنت");
  await expect(a.locator('[aria-label="جارٍ الإرسال"]')).toBeVisible();
  await a.reload();
  await a.locator(".chat").click();
  await expect(a.locator(".feed")).toContainText("عند عودة");
  expect(db.prepare("SELECT count(*) AS n FROM messages").get().n).toBe(2);
  await a.context().setOffline(false);
  await expect(b.locator(".feed")).toContainText("عند عودة", {
    timeout: 11000,
  });
  await expect(a.locator('[aria-label="تمت القراءة"]')).toHaveCount(2);
  await a.screenshot({ path: "test-results/thread-ar.png" });
  await b.screenshot({ path: "test-results/thread-en.png" });
  await b.locator("nav button").last().click();
  await b.getByRole("switch").last().click();
  await b.getByRole("switch").first().click();
  await expect(b.locator("html")).toHaveAttribute("data-theme", "dark");
  await b.locator("nav button").first().click();
  await b.locator(".chat").click();
  await Promise.all([send(b, "Concurrent B"), send(a, "Concurrent A")]);
  for (const page of [a, b])
    await expect(page.locator(".bubble")).toHaveCount(5);
  await expect(a.locator('[aria-label="تم التسليم"]')).toHaveCount(1);
  await b.screenshot({ path: "test-results/night.png" });
  const stored = JSON.stringify(db.prepare("SELECT * FROM messages").all());
  expect(stored).not.toContain(secret);
  expect(stored).not.toContain("Concurrent");
  const local = await a.evaluate(async () => {
    const req = indexedDB.open("rasel");
    const d = await new Promise((r) => (req.onsuccess = () => r(req.result)));
    return Promise.all(
      [...d.objectStoreNames].map(
        (table) =>
          new Promise((r) => {
            const all = d.transaction(table).objectStore(table).getAll();
            all.onsuccess = () => r(all.result);
          }),
      ),
    );
  });
  expect(JSON.stringify(local)).not.toContain(secret);
  await a.context().close();
  await b.context().close();
});
test("admin only shows operational counters and manages private invitations", async ({
  page,
}) => {
  await page.goto(base + "/admin.html");
  await page.locator("input").fill(admin);
  await page.locator("form button").click();
  await page.locator("#create").click();
  await expect(page.locator("output")).toContainText("#invite=");
  const before = await page.locator("li").count();
  expect(before).toBeGreaterThan(0);
  await page.locator("li button").first().click();
  await expect(page.locator("li")).toHaveCount(before - 1);
});
test("lost enrollment and send responses recover without a second account or duplicate", async ({
  browser,
}) => {
  const page = await browser.newPage({ locale: "en" });
  const count = () => db.prepare("SELECT count(*) n FROM accounts").get().n;
  const initial = count();
  await page.goto(base + "/#invite=" + invite(db));
  await page.fill("[name=name]", "Nour");
  await page.fill("[name=handle]", "nour");
  await page.route(
    "**/api/register",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await page.click(".primary");
  await page.getByText("Finish registration").waitFor();
  expect(count()).toBe(initial + 1);
  await page.reload();
  await page.locator("nav").waitFor();
  expect(count()).toBe(initial + 1);
  const peer = await register(browser, "asma", "Asma", "en", 390);
  await page.click(".new");
  await page.fill("[name=target]", "asma");
  await page.click("dialog .primary");
  await page.route(
    "**/api/send",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await send(page, "Delivered once");
  await expect(peer.locator(".chat")).toContainText("Delivered once");
  await page.reload();
  await page.locator(".chat").click();
  await expect(page.locator("[aria-label=Delivered]")).toBeVisible({
    timeout: 11000,
  });
  expect(
    db.prepare("SELECT count(*) n FROM messages WHERE sender='nour'").get().n,
  ).toBe(1);
  await page.context().close();
  await peer.context().close();
});
