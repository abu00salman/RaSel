import sharp from "sharp";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const svg = readFileSync("public/logo.svg", "utf8");
const square = svg.replace('rx="32"', 'rx="0"');
const mask = square
  .replace(
    '<path fill="url(#g)"',
    '<g transform="translate(16,16) scale(.75)"><path fill="url(#g)"',
  )
  .replace("</svg>", "</g></svg>");
const render = (s, n, path) =>
  sharp(Buffer.from(s), { density: 900 }).resize(n).png().toFile(path);
for (const n of [
  16, 20, 29, 32, 40, 48, 58, 60, 64, 72, 76, 80, 87, 96, 120, 128, 144, 152,
  167, 180, 192, 256, 512, 1024,
])
  await render(svg, n, "public/icons/" + n + ".png");
await render(mask, 512, "public/icons/mask.png");
for (const [name, s] of Object.entries({
  dark: svg
    .replace("#5edbff", "#195891")
    .replace("#098bff", "#081526")
    .replace("#0350f5", "#090f1a"),
  transparent: svg
    .replace(/<rect.*\n<path.*\n/, "")
    .replace('fill="url(#g)"', 'fill="url(#o)"')
    .replace('stroke="url(#o)"', 'stroke="white"'),
  tinted: svg
    .replace("#5edbff", "#aaa")
    .replace("#098bff", "#444")
    .replace("#0350f5", "#111"),
})) {
  writeFileSync("public/icons/" + name + ".svg", s);
  await render(s, 1024, "public/icons/" + name + ".png");
}
if (existsSync("ios/App"))
  await sharp(Buffer.from(square), { density: 800 })
    .resize(1024)
    .removeAlpha()
    .png()
    .toFile(
      "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png",
    );
if (existsSync("android/app"))
  for (const [density, n] of Object.entries({
    mdpi: 48,
    hdpi: 72,
    xhdpi: 96,
    xxhdpi: 144,
    xxxhdpi: 192,
  })) {
    const dir = "android/app/src/main/res/mipmap-" + density + "/";
    for (const icon of ["ic_launcher", "ic_launcher_round"])
      await render(svg, n, dir + icon + ".png");
    await render(mask, n * 2.25, dir + "ic_launcher_foreground.png");
  }
import { globSync } from "node:fs";
for (const path of globSync(
  "{android/app/src/main/res/drawable*/splash.png,ios/App/App/Assets.xcassets/Splash.imageset/*.png}",
)) {
  const { width, height } = await sharp(path).metadata();
  const size = Math.round(Math.min(width, height) * 0.19);
  const input = await sharp(Buffer.from(svg), { density: 800 })
    .resize(size)
    .png()
    .toBuffer();
  await sharp({ create: { width, height, channels: 3, background: "#f7faff" } })
    .composite([{ input }])
    .png()
    .toFile(path);
}
const bay = readFileSync("public/bay.svg", "utf8");
writeFileSync(
  "public/mobile.svg",
  bay
    .replace(
      "translate(226 238) rotate(-8 108 72)",
      "translate(228 344) scale(.8) rotate(-8 108 72)",
    )
    .replace(
      "M-24 259C47 260 65 414 177 408C275 404 239 326 202 344C150 372 216 435 311 340",
      "M-24 368C68 437 134 454 182 451C244 447 232 408 209 415C186 425 212 459 285 420",
    ),
);
