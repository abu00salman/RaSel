import fs from "node:fs";
const assets = {};
for (const f of [
  "index.html",
  "sw.js",
  "logo.svg",
  "manifest.webmanifest",
  "mobile.svg",
  "bay.svg",
  "icons/180.png",
  "icons/192.png",
  "icons/512.png",
  "icons/mask.png",
  ...fs.readdirSync("dist/assets").map((x) => "assets/" + x),
]) {
  assets["/" + f] = [
    {
      svg: "image/svg+xml",
      html: "text/html; charset=utf-8",
      js: "application/javascript",
      css: "text/css",
      webmanifest: "application/manifest+json",
      png: "image/png",
    }[f.split(".").pop()],
    fs.readFileSync("dist/" + f).toString("base64"),
  ];
}
fs.mkdirSync("dist/server", { recursive: true });
fs.writeFileSync(
  "dist/server/index.js",
  "const assets=" +
    JSON.stringify(assets) +
    ",invites=" +
    fs.readFileSync("worker/invites.json") +
    ";\n" +
    fs.readFileSync("worker/api.js"),
);
