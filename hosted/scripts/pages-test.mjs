import { chromium } from "playwright";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { expect } from "@playwright/test";
const codes = [1, 2].map(() => randomBytes(16).toString("base64url"));
const hashes = codes.map((c) => createHash("sha256").update(c).digest("hex"));
const source = readFileSync("dist/server/index.js", "utf8")
  .replace(/invites=\[.*?\];/, "invites=" + JSON.stringify(hashes) + ";")
  .replace("2026-12-21", "2099-12-21");
const worker = (
  await import(
    "data:text/javascript;base64," + Buffer.from(source).toString("base64")
  )
).default;
const sql = new DatabaseSync(":memory:");
function query(s, p = []) {
  return {
    bind: (...params) => query(s, params),
    first: () => sql.prepare(s).get(...p),
    all: () => ({ results: sql.prepare(s).all(...p) }),
    run: () => ({ meta: sql.prepare(s).run(...p) }),
  };
}
const DB = { prepare: query, batch: (qs) => qs.map((q) => q.all()) };
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const pages = [];
  for (const [i, name] of ["first", "second"].entries()) {
    const p = await browser.newPage({
      locale: "en",
      serviceWorkers: "block",
      viewport: { width: 390, height: 844 },
    });
    pages.push(p);
    await p.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (
          this.buffer?.length > 1000 &&
          this.buffer.getChannelData(0).some((v) => Math.abs(v) > 0.001)
        )
          window.audioFrames = (window.audioFrames || 0) + 1;
        return start.apply(this, args);
      };
    });
    p.on("pageerror", (e) => console.log(e.message));
    await p.route("**/*", async (route) => {
      const r = route.request();
      if (r.url().startsWith("https://abu00salman.github.io/RaSel/"))
        return route.fulfill({
          path:
            "pages-dist/" +
            (new URL(r.url()).pathname.slice(7) || "index.html"),
        });
      const response = await worker.fetch(
        new Request(r.url(), {
          method: r.method(),
          body: r.postData() || undefined,
          headers: r.headers(),
        }),
        { DB },
      );
      if (!response.ok) console.log(response.status, r.url());
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
    await p.goto(
      i ? "https://abu00salman.github.io/RaSel/" : "https://rasel.test/",
    );
    await p.fill("[name=name]", name);
    await p.fill("[name=handle]", name);
    await p.fill("[name=invite]", codes[i]);
    await p.click(".primary");
    await p.waitForSelector("nav");
  }
  const [a, b] = pages;
  await a.click(".new");
  await a.fill("[name=target]", "second");
  await a.click("dialog .primary");
  await a.fill("textarea", "before transfer");
  await a.click(".composer button[type=submit],.composer button:not([type])");
  await b.waitForSelector(".chat");
  await a.click(".back");
  await a.locator("nav button").last().click();
  await a.click(".transfer");
  await a.waitForSelector("a[download]");
  const code = await a.locator("dialog[open] code").textContent();
  const wait = a.waitForEvent("download");
  await a.click("a[download]");
  const file = await (await wait).path();
  await a.goto("https://abu00salman.github.io/RaSel/");
  await a.click(".transfer");
  await a.setInputFiles("input[type=file]", file);
  await a.fill("input[type=password]", code);
  await a.click("dialog[open] .primary");
  await a.waitForSelector(".chat", { timeout: 6000 });
  await a.click(".chat");
  await expect(a.locator(".feed")).toContainText("before transfer");
  console.log("Account and message transferred");
  await a.click('[aria-label="Record voice"]');
  await a.waitForTimeout(1400);
  await a.click(".recbar button");
  await a.click('[aria-label="Send recording"]');
  await b.click(".chat");
  await b.click(".attachment");
  await b.waitForFunction(
    () => document.querySelector("audio")?.readyState >= 2,
  );
  console.log("Voice recording received and decoded");
  await a.setInputFiles("input[type=file]", process.env.VIDEO);
  await b.click(".attachment");
  await b.waitForFunction(
    () => document.querySelector("video.viewer")?.videoWidth > 0,
  );
  console.log("Video attachment received and decoded");
  for (const mode of ["Audio", "Video"]) {
    for (const p of pages) await p.evaluate(() => (window.audioFrames = 0));
    await a.click('.thread [aria-label="' + mode + ' call"]');
    await b.click("[aria-label=Answer]");
    for (const p of pages) {
      await expect(p.locator(".who")).toContainText("Connected", {
        timeout: 18000,
      });
      await p.waitForFunction((video) => {
        const el = document.querySelector(".far");
        return (
          (el?.currentTime > 0 && (!video || el.videoWidth > 0)) ||
          (window.audioFrames >= 2 &&
            (!video || document.querySelector("img.far")?.naturalWidth > 0))
        );
      }, mode === "Video");
    }
    await a.click("[aria-label=Mute]");
    await expect(a.locator("[aria-label=Mute]")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await b.click('[aria-label="Hang up"]');
    await a.waitForSelector(".callpanel", { state: "hidden" });
    console.log(mode, "bidirectional media OK");
  }
} finally {
  await browser.close();
  sql.close();
}
