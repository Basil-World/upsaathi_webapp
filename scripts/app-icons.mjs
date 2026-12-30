// Draws the app icons and opening screens of android/ and ios/ from the website's icon.
// Only needed again when the logo changes: node scripts/app-icons.mjs
import { readdirSync } from "node:fs";
import sharp from "sharp";

// Only the diamond: the picture has a few stray specks around it
const mask = Buffer.from('<svg width="512" height="512"><path d="M256 40 466 249 256 458 46 249Z"/></svg>');
const cut = await sharp("public/icons/maskable-512.png").ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
const logo = await sharp(cut).extract({ left: 50, top: 42, width: 413, height: 413 }).png().toBuffer();

async function draw(file, width, height, share, { clear = false, round = false } = {}) {
  const size = Math.round(Math.min(width, height) * share);
  const layers = [{ input: await sharp(logo).resize(size, size).toBuffer() }];
  if (round) layers.push({ input: Buffer.from(`<svg width="${width}" height="${height}"><circle cx="${width / 2}" cy="${height / 2}" r="${width / 2}"/></svg>`), blend: "dest-in" });
  const picture = await sharp({ create: { width, height, channels: 4, background: { r: 255, g: 255, b: 255, alpha: clear ? 0 : 1 } } }).composite(layers).png().toBuffer();
  await (clear || round ? sharp(picture) : sharp(picture).flatten({ background: "#fff" })).png().toFile(file);
}

const res = "android/app/src/main/res";
for (const [name, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  await draw(`${res}/mipmap-${name}/ic_launcher.png`, 48 * scale, 48 * scale, 0.86);
  await draw(`${res}/mipmap-${name}/ic_launcher_round.png`, 48 * scale, 48 * scale, 0.78, { round: true });
  await draw(`${res}/mipmap-${name}/ic_launcher_foreground.png`, 108 * scale, 108 * scale, 0.58, { clear: true });
}
for (const folder of readdirSync(res).filter((f) => /^drawable(-(land|port)-.*)?$/.test(f))) {
  const file = `${res}/${folder}/splash.png`;
  const { width, height } = await sharp(file).metadata();
  await draw(file, width, height, 0.35);
}
const assets = "ios/App/App/Assets.xcassets";
await draw(`${assets}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, 0.8);
for (const end of ["", "-1", "-2"]) await draw(`${assets}/Splash.imageset/splash-2732x2732${end}.png`, 2732, 2732, 0.2);
