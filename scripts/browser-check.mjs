import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const base = process.env.BASE_URL ?? "http://127.0.0.1:4173/";
const outDir = "/opt/cursor/artifacts";
const chrome = process.env.CHROME_PATH ?? "/usr/local/bin/google-chrome";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});

const pageErrors = [];
try {
  await mkdir(outDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });

  await page.getByRole("heading", { name: "Impact Stats", level: 1 }).waitFor();
  const names = [
    "Mikaela Rae Garcia",
    "Sa\u2019mya Ritchie",
    "Khloe Holeman",
    "Bailey Lewis",
    "Brenna McBryde",
    "Aubrey Haubruge",
    "Leila Parkhurst",
    "Carine Chikwelu",
    "Madison Rothgery",
    "Kaci Burton",
    "Natalia Serrano",
  ];
  for (const name of names) {
    assert((await page.getByText(name).count()) > 0, `missing player ${name}`);
  }

  const voice = page.locator(".av-voice-btn");
  assert((await voice.innerText()).includes("Voice: Off"), "voice button missing");
  const status = page.locator(".av-voice-status");
  assert((await status.innerText()).includes("Voice off"), `status was ${await status.innerText()}`);

  const set1 = page.getByRole("button", { name: "S-1" });
  const set1Bg = await set1.evaluate((el) => getComputedStyle(el).backgroundColor);
  assert(set1Bg === "rgb(227, 106, 18)", `S-1 color ${set1Bg}`);

  await page.screenshot({ path: `${outDir}/av-impact-phone-portrait.png`, fullPage: false });

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(100);
  const metricsDisplay = await page.locator(".av-metrics-wrap").evaluate((el) => getComputedStyle(el).display);
  assert(metricsDisplay === "none", `metrics display ${metricsDisplay}`);
  const h1Display = await page.locator("h1").evaluate((el) => getComputedStyle(el).display);
  assert(h1Display === "none", `h1 display ${h1Display}`);
  assert(await voice.isVisible(), "voice button hidden in landscape");
  assert(await status.isVisible(), "voice status hidden in landscape");
  const courtRows = page.locator(".av-board-row:not(.av-board-header)");
  assert((await courtRows.count()) === 6, `court rows ${await courtRows.count()}`);
  const last = await courtRows.nth(5).boundingBox();
  assert(last && last.y + last.height <= 396, `last court row overflows: ${JSON.stringify(last)}`);
  await page.screenshot({ path: `${outDir}/av-impact-phone-landscape.png`, fullPage: false });

  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(150);
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert(darkBg === "rgb(12, 18, 24)", `dark background ${darkBg}`);
  await page.screenshot({ path: `${outDir}/av-impact-phone-landscape-dark.png`, fullPage: false });
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(150);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${outDir}/av-impact-desktop.png`, fullPage: false });

  const mikaela = page.locator(".av-board-row").filter({ hasText: "Mikaela Rae Garcia" });
  await mikaela.getByRole("button", { name: /^Kill / }).click();
  assert((await mikaela.getByRole("button", { name: /^Kill / }).innerText()).includes("1"), "kill did not increment");
  assert((await mikaela.innerText()).includes("1.000"), "hit % did not update");

  await page.reload({ waitUntil: "networkidle" });
  const mikaelaAgain = page.locator(".av-board-row").filter({ hasText: "Mikaela Rae Garcia" });
  assert((await mikaelaAgain.getByRole("button", { name: /^Kill / }).innerText()).includes("1"), "kill did not persist");
  const saved = await page.evaluate(() => window.localStorage.getItem("av-impact-stats-v1"));
  assert(saved, "localStorage missing");
  const data = JSON.parse(saved);
  assert(data.stats.set1.p1.kills === 1, `saved kills ${data.stats?.set1?.p1?.kills}`);
  assert(data.history.at(-1).stat === "kills", "history missing kill");
  assert(data.history.at(-1).playerLabel === "#1 Mikaela Rae Garcia", "history label changed");

  await page.getByRole("button", { name: /Export Match CSV/ }).click();
  const csv = await page.locator(".code-block").innerText();
  assert(csv.includes("Mikaela Rae Garcia,1,On Court,1,"), "csv missing the kill");
  await page.getByRole("button", { name: "Copy CSV" }).click();
  await page.getByRole("button", { name: "Copied CSV" }).waitFor();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Save PDF" }).click(),
  ]);
  assert(download.suggestedFilename().endsWith(".pdf"), `pdf name ${download.suggestedFilename()}`);
  const pdfPath = await download.path();
  assert(pdfPath, "pdf download missing");
  const { readFile } = await import("node:fs/promises");
  const pdfBytes = await readFile(pdfPath);
  assert(pdfBytes.subarray(0, 4).toString() === "%PDF", "download is not a pdf");

  await page.getByRole("button", { name: /Undo/ }).click();
  assert((await mikaelaAgain.getByRole("button", { name: /^Kill / }).innerText()).includes("0"), "undo failed");
  await page.reload({ waitUntil: "networkidle" });
  const afterUndo = page.locator(".av-board-row").filter({ hasText: "Mikaela Rae Garcia" });
  assert((await afterUndo.getByRole("button", { name: /^Kill / }).innerText()).includes("0"), "undo did not persist");

  await afterUndo.getByRole("button", { name: /^Kill / }).click();
  await page.getByRole("button", { name: "S-2" }).click();
  await afterUndo.getByRole("button", { name: /^Dig / }).click();
  await page.reload({ waitUntil: "networkidle" });
  const onSet2 = page.locator(".av-board-row").filter({ hasText: "Mikaela Rae Garcia" });
  assert((await onSet2.getByRole("button", { name: /^Dig / }).innerText()).includes("1"), "set 2 dig missing");
  assert((await onSet2.getByRole("button", { name: /^Kill / }).innerText()).includes("0"), "set 2 showed set 1 kill");
  await page.getByRole("button", { name: "S-1" }).click();
  assert((await onSet2.getByRole("button", { name: /^Kill / }).innerText()).includes("1"), "set 1 kill missing after set change");

  await onSet2.getByRole("button", { name: "Sub Out" }).click();
  await page.getByRole("dialog", { name: "Choose a sub" }).getByRole("button", { name: "Sub In" }).first().click();
  await page.reload({ waitUntil: "networkidle" });
  const board = page.locator(".av-board");
  assert((await board.getByText("Leila Parkhurst").count()) > 0, "sub did not bring Leila on court");
  assert((await board.getByText("Mikaela Rae Garcia").count()) === 0, "Mikaela still on court");

  await page.getByRole("button", { name: /Voice/ }).click();
  await page.waitForFunction(() => {
    const text = document.querySelector(".av-voice-status")?.textContent ?? "";
    return !text.includes("Voice off");
  });
  const voiceStatus = await page.locator(".av-voice-status").innerText();
  assert(voiceStatus.trim().length > 0, "voice status empty after toggle");
  const onButton = page.getByRole("button", { name: /Voice: On/ });
  if ((await onButton.count()) > 0) await onButton.click();

  const manifestRes = await page.request.get(new URL("manifest.webmanifest", base).toString());
  assert(manifestRes.ok(), "manifest request failed");
  const manifest = await manifestRes.json();
  assert(manifest.name === "Impact Stats", "manifest name");
  assert(manifest.display === "standalone", "manifest display");
  for (const icon of manifest.icons) {
    const iconRes = await page.request.get(new URL(icon.src, base).toString());
    assert(iconRes.ok(), `icon missing ${icon.src}`);
  }
  const apple = await page.request.get(new URL("icons/apple-touch-icon.png", base).toString());
  assert(apple.ok(), "apple touch icon missing");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Basketball", exact: true }).click();
  await page.getByRole("heading", { name: "No players on the court yet" }).waitFor();
  await page.waitForFunction(() => window.localStorage.getItem("impact-stats-basketball-v1"));
  const bbRaw = await page.evaluate(() => window.localStorage.getItem("impact-stats-basketball-v1"));
  const bbState = JSON.parse(bbRaw);
  assert(Array.isArray(bbState.players) && bbState.players.length === 0, "basketball roster was not blank");
  const volleyRaw = await page.evaluate(() => window.localStorage.getItem("av-impact-stats-v1"));
  assert(volleyRaw.includes("Mikaela Rae Garcia"), "volleyball roster changed");

  for (let i = 1; i <= 5; i += 1) {
    const form = page.locator(".bb-add-form");
    await form.getByLabel("Jersey #").fill(String(i + 10));
    await form.getByLabel("Player name").fill(`Player ${i}`);
    await form.getByLabel("Position").fill(i === 1 ? "G" : "");
    await form.getByRole("button", { name: "Add to court" }).click();
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const bbRows = page.locator(".bb-sheet .av-board-row:not(.av-board-header)");
  await bbRows.nth(4).waitFor();
  assert((await bbRows.count()) === 5, `basketball court rows ${await bbRows.count()}`);
  const lastBox = await bbRows.nth(4).boundingBox();
  assert(lastBox, "fifth basketball row missing");
  assert(lastBox.y + lastBox.height <= 396, `fifth player off screen ${JSON.stringify(lastBox)}`);
  for (let i = 0; i < 5; i += 1) {
    const row = bbRows.nth(i);
    for (const label of ["+2", "2×", "+3", "3×", "REB", "AST", "FT+", "FT×", "STL", "BLK", "TO"]) {
      const pattern = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const button = row.getByRole("button", { name: new RegExp(`^${pattern} for`) });
      const box = await button.boundingBox();
      assert(box, `${label} missing on row ${i}`);
      assert(box.x >= -1 && box.x + box.width <= 848, `${label} row ${i} off to the side ${JSON.stringify(box)}`);
      assert(box.y + box.height <= 396, `${label} row ${i} below the fold ${JSON.stringify(box)}`);
    }
  }
  await bbRows.nth(0).getByRole("button", { name: /^\+2 for/ }).click();
  const homeScore = page.locator(".bb-live-score strong").first();
  await homeScore.waitFor();
  assert((await homeScore.innerText()) === "2", `home score ${await homeScore.innerText()}`);
  await page.locator(".bb-opp").getByRole("button", { name: "+2", exact: true }).click();
  assert((await page.locator(".bb-live-score strong").nth(1).innerText()) === "2", "opponent score did not increase");

  assert(pageErrors.length === 0, `page errors: ${pageErrors.join(" | ")}`);
  console.log("browser checks passed");
  console.log("voice status after toggle:", voiceStatus.replace(/\s+/g, " "));
} finally {
  await browser.close();
}
