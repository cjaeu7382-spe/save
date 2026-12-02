const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");

test("HTML has unique IDs and every app.js ID reference exists", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size, "duplicate HTML id found");
  const idSet = new Set(ids);
  const references = [...app.matchAll(/\$\(["']([^"']+)["']\)/g)].map(match => match[1]);
  const missing = [...new Set(references.filter(id => !idSet.has(id)))];
  assert.deepEqual(missing, [], "app.js references missing HTML IDs");
});

test("all requested editor controls and preview elements are present", () => {
  const required = [
    "tab-create", "tab-edit", "edit-gif-input", "btn-resize-apply",
    "btn-downsize", "btn-crop-apply", "btn-rotate-90", "btn-rotate-180",
    "btn-rotate-270", "btn-flip-horizontal", "btn-flip-vertical",
    "btn-edit-speed", "btn-cut-apply", "btn-edit-reverse", "btn-optimize",
    "btn-text-apply", "gif-compare", "original-gif-preview", "edited-gif-preview"
  ];
  for (const id of required) assert.match(html, new RegExp('id="' + id + '"'));
  for (const marker of [
    "function resizeSelectedFrames", "function applyDownsizing",
    "function cropAllFrames", "function transformSelectedFrames",
    "function optimizeEditFrames", "function reverseEditFrames",
    "function cutFrames", "function downloadEditedOutput"
  ]) assert.ok(app.includes(marker), "missing implementation: " + marker);
  assert.ok(html.includes('id="opt-loop"'), "repeat setting must remain available");
  for (const removed of ["opt-width", "opt-fit", "opt-delay", "opt-bg", "opt-dither", "edit-format"]) {
    assert.ok(!html.includes('id="' + removed + '"'), "duplicate control should be removed: " + removed);
  }
});

test("standalone GIF converter is removed while editor format conversion remains", () => {
  for (const id of ["convert-gif-input", "btn-gif-jpg", "btn-gif-mp4", "converter-status"]) {
    assert.ok(!html.includes('id="' + id + '"'), "standalone converter control remains: " + id);
  }
  assert.ok(!html.includes("GIF CONVERTER"), "standalone GIF converter section remains");
  assert.ok(html.includes("btn-edit-format") || html.includes("Format Convert"), "editor format conversion should remain");
  assert.ok(!html.includes("@ffmpeg/ffmpeg"), "unused FFmpeg converter library should be removed");
});

test("GIF creation button expands horizontally across its available area", () => {
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(css, /#btn-make\s*\{[^}]*display:\s*block;[^}]*width:\s*100%;[^}]*min-height:\s*54px/);
});

test("selected clip preview and GIF creation actions fit the available screen width", () => {
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(css, /\.range-summary\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0, 1fr\) minmax\(190px, 0\.48fr\)/);
  assert.match(css, /#btn-preview-range,[\s\S]*?#btn-make\s*\{[^}]*width:\s*100%;[^}]*min-height:\s*46px/);
  assert.match(css, /@media\s*\(max-width:\s*600px\)[\s\S]*?\.range-summary\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\)/);
});

test("GIF editing buttons and Resize fields share consistent dimensions and spacing", () => {
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(css, /\.advanced-gif-tools \.tool-grid button,[\s\S]*?\.advanced-gif-tools \.tool-actions button\s*\{[\s\S]*?height:\s*42px/);
  assert.match(css, /\.advanced-gif-tools \.tool-grid input:not\(\[type="checkbox"\]\),[\s\S]*?\.advanced-gif-tools \.tool-grid select\s*\{[\s\S]*?height:\s*42px/);
  assert.match(css, /\.advanced-gif-tools \.tool-actions\s*\{[\s\S]*?margin-top:\s*9px/);
  assert.match(css, /\.advanced-gif-tools \.tool-grid\s*\{[\s\S]*?row-gap:\s*14px/);
});

test("selected frame highlight is drawn inside the card and cannot be clipped", () => {
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(css, /\.frame-card\.active\s*\{[^}]*outline:\s*none;[^}]*border:\s*2px solid var\(--accent\);[^}]*box-sizing:\s*border-box;/);
});

test("GIF encoder writes the requested delay for each frame", async () => {
  global.window = global;
  delete global.GifLab;
  delete require.cache[require.resolve("../encoder.js")];
  require("../encoder.js");
  const frame = {
    width: 2,
    height: 2,
    data: new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 255, 255
    ])
  };
  const blob = await global.GifLab.encodeGif([frame, frame], {
    width: 2, height: 2, delay: 120, delays: [80, 250], loop: 0, dither: false
  });
  const bytes = Buffer.from(await blob.arrayBuffer());
  assert.equal(bytes.subarray(0, 6).toString("ascii"), "GIF89a");
  const marker = Buffer.from([0x21, 0xf9, 0x04, 0x04]);
  const delays = [];
  let offset = 0;
  while ((offset = bytes.indexOf(marker, offset)) !== -1) {
    delays.push(bytes[offset + 4] | (bytes[offset + 5] << 8));
    offset += marker.length;
  }
  assert.deepEqual(delays, [8, 25], "frame delays must be encoded in 1/100 second units");
});

test("GIF encoder respects a reduced color palette", async () => {
  global.window = global;
  delete global.GifLab;
  delete require.cache[require.resolve("../encoder.js")];
  require("../encoder.js");
  const frame = {
    width: 2,
    height: 2,
    data: new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 255, 255
    ])
  };
  const blob = await global.GifLab.encodeGif([frame], {
    width: 2, height: 2, delay: 100, colors: 2, loop: 0, dither: false
  });
  const bytes = Buffer.from(await blob.arrayBuffer());
  const palette = bytes.subarray(13, 13 + 256 * 3);
  let usedEntries = 0;
  for (let i = 0; i < 256; i++) {
    const r = palette[i * 3], g = palette[i * 3 + 1], b = palette[i * 3 + 2];
    if (r || g || b) usedEntries++;
  }
  assert.equal(usedEntries, 2, "two-color mode should store only two non-empty palette entries");
});

test("GIF creation workspace and button span the same full width as the upload dropzone", () => {
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.ok(css.includes(".stage:has(#generator-source-panel:not([hidden])) .editor-workbench"));
  assert.ok(css.includes("grid-template-columns: minmax(0, 1fr);"));
  assert.ok(css.includes(".stage:has(#generator-source-panel:not([hidden])) #frame-workspace,"));
  assert.ok(css.includes(".stage:has(#generator-source-panel:not([hidden])) .export"));
  assert.ok(css.includes("#btn-make[hidden] { display: none !important; }"));
});

test("media-dependent creation controls stay hidden until media is loaded", () => {
  for (const id of ["btn-add", "btn-reverse", "btn-clear", "frame-count", "btn-make"]) {
    const tag = html.match(new RegExp("<[^>]*\\bid=\"" + id + "\"[^>]*>"));
    assert.ok(tag && /\bhidden\b/.test(tag[0]), id + " must be hidden before upload");
  }
  assert.ok(app.includes("const hasUploadedSource = !!activeVideoUrl || frames.length > 0"));
  assert.ok(app.includes("control.hidden = !hasUploadedSource"));
  assert.ok(app.includes("btnMake.hidden = !hasUploadedSource"));
});
