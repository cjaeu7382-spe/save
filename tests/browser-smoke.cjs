const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ acceptDownloads: true });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  try {
    await page.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
    await page.locator("#tab-edit").click();
    assert.equal(await page.locator("#generator-source-panel").isHidden(), true);
    assert.equal(await page.locator("#editor-upload-panel").isVisible(), true);

    await page.locator("#edit-gif-input").setInputFiles("/tmp/frame-lab-fixture.gif");
    await page.waitForFunction(() => document.querySelector("#edit-gif-status").textContent.includes("4개 프레임"), { timeout: 45000 });
    assert.equal(await page.locator("#filmstrip .frame-card").count(), 4);
    assert.equal(await page.locator("#original-gif-preview").isVisible(), true);

    // Per-frame text.
    await page.locator("#filmstrip .frame-card").nth(1).click();
    await page.locator("#frame-text").fill("FRAME TEST");
    await page.locator("#btn-text-apply").click();
    assert.ok((await page.locator("#filmstrip .frame-card").nth(1).locator("img").getAttribute("src")).startsWith("data:image/png"));

    // Resize all frames.
    await page.locator("#edit-transform-scope").selectOption("all");
    await page.locator("#edit-resize-width").fill("48");
    await page.locator("#edit-resize-height").fill("0");
    await page.locator("#btn-resize-apply").click();
    await page.waitForFunction(() => document.querySelector("#filmstrip .frame-card img")?.naturalWidth === 48);

    // Rotate and flip.
    await page.locator("#btn-rotate-90").click();
    await page.waitForFunction(() => document.querySelector("#filmstrip .frame-card img")?.naturalWidth === 36);
    await page.locator("#btn-flip-horizontal").click();
    await page.locator("#btn-flip-vertical").click();

    // Crop only the selected frame.
    await page.locator("#crop-scope").selectOption("current");
    await page.locator("#crop-ratio").selectOption("1:1");
    await page.locator("#crop-fill-mode").selectOption("solid");
    await page.locator("#btn-crop-apply").click();
    await page.waitForFunction(() => {
      const img = document.querySelectorAll("#filmstrip .frame-card img")[1];
      return img && img.naturalWidth === img.naturalHeight;
    });

    // File-size/color reduction, frame removal, and spatial resolution reduction.
    await page.locator("#edit-transform-scope").selectOption("all");
    await page.locator("#downsize-size").check();
    await page.locator("#edit-downsize").selectOption("64");
    await page.locator("#downsize-frames").check();
    await page.locator("#downsize-frame-step").selectOption("2");
    await page.locator("#downsize-resolution").check();
    await page.locator("#downsize-resolution-scale").selectOption("0.5");
    await page.locator("#btn-downsize").click();
    assert.equal(await page.locator("#filmstrip .frame-card").count(), 2);
    assert.match(await page.locator("#edit-tools-status").textContent(), /64색/);

    // Animation order, speed, optimization, and cut.
    await page.locator("#btn-edit-reverse").click();
    assert.match(await page.locator("#edit-tools-status").textContent(), /Reverse 완료/);
    await page.locator("#edit-speed").selectOption("2");
    await page.locator("#btn-edit-speed").click();
    assert.match(await page.locator("#edit-tools-status").textContent(), /Speed 적용 완료/);
    await page.locator("#btn-optimize").click();
    assert.match(await page.locator("#edit-tools-status").textContent(), /Optimize 완료/);
    await page.locator("#cut-start").fill("1");
    await page.locator("#cut-end").fill("2");
    await page.locator("#btn-cut-apply").click();
    assert.equal(await page.locator("#filmstrip .frame-card").count(), 2);

    // Before/after preview and GIF export.
    await page.locator("#btn-preview-gif").click();
    await page.waitForFunction(() => {
      const original = document.querySelector("#original-gif-preview");
      const edited = document.querySelector("#edited-gif-preview");
      return original.dataset.frameIndex !== undefined &&
        original.dataset.frameIndex === edited.dataset.frameIndex;
    }, { timeout: 45000 });
    assert.equal(await page.locator("#gif-compare").isVisible(), true);
    await page.locator("#btn-make").click();
    await page.waitForFunction(() => {
      const link = document.querySelector("#download");
      return link && !link.hidden && link.download === "frame-lab.gif";
    }, { timeout: 45000 });
    const gifDownloadPromise = page.waitForEvent("download", { timeout: 45000 });
    await page.locator("#download").click();
    const gifDownload = await gifDownloadPromise;
    assert.equal(gifDownload.suggestedFilename(), "frame-lab.gif");

    // JPG and MP4 conversion remain available in the dedicated converter panel.
    await page.locator("#convert-gif-input").setInputFiles("/tmp/frame-lab-fixture.gif");
    const jpgDownloadPromise = page.waitForEvent("download", { timeout: 45000 });
    await page.locator("#btn-gif-jpg").click();
    const jpgDownload = await jpgDownloadPromise;
    assert.match(jpgDownload.suggestedFilename(), /\.zip$/);

    const mp4DownloadPromise = page.waitForEvent("download", { timeout: 120000 });
    await page.locator("#btn-gif-mp4").click();
    const mp4Download = await mp4DownloadPromise;
    assert.match(mp4Download.suggestedFilename(), /\.mp4$/);

    assert.deepEqual(pageErrors, [], "browser runtime errors detected");
    console.log("Browser smoke test passed: mode separation, GIF upload, Resize, Crop, Downsizing, Rotate/Flip, text, Reverse, Speed, Optimize, Cut, preview, GIF export and dedicated JPG/MP4 conversion.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
