const fs = require("node:fs");
const path = require("node:path");
global.window = global;
require("../encoder.js");

(async () => {
  const width = 64, height = 48, frames = [];
  for (let f = 0; f < 4; f++) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        data[i] = (x * 3 + f * 47) % 256;
        data[i + 1] = (y * 5 + f * 31) % 256;
        data[i + 2] = (x + y + f * 61) % 256;
        data[i + 3] = 255;
      }
    }
    frames.push({ width, height, data });
  }
  const blob = await global.GifLab.encodeGif(frames, {
    width, height, delay: 100, loop: 0, dither: false
  });
  const output = "/tmp/frame-lab-fixture.gif";
  fs.writeFileSync(output, Buffer.from(await blob.arrayBuffer()));
  console.log("Created animated GIF fixture:", output, "bytes:", blob.size);
})().catch(error => { console.error(error); process.exitCode = 1; });
