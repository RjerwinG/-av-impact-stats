import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const base = process.env.BASE_URL ?? "http://127.0.0.1:4173/";
const outDir = "/opt/cursor/artifacts";
const chrome = process.env.CHROME_PATH ?? "/usr/local/bin/google-chrome";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function recordCategoryStat(page, row, category, option) {
  const button = row.getByRole("button", { name: new RegExp(`^${category} for `) });
  await button.scrollIntoViewIfNeeded();
  await button.click();
  const item = page.getByRole("menuitem", { name: new RegExp(`^${option}`) });
  await item.waitFor();
  await item.click();
}

async function categorySummary(row, category) {
  return (await row.getByRole("button", { name: new RegExp(`^${category} for `) }).innerText()).replace(/\s+/g, " ");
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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => false });
  });
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });

  await page.getByRole("heading", { name: "Impact Stats", level: 1 }).waitFor();
  const sport = page.getByRole("combobox", { name: "Sport" });
  assert((await sport.inputValue()) === "volleyball", `default sport ${await sport.inputValue()}`);
  assert((await page.getByRole("button", { name: "Volleyball", exact: true }).count()) === 0, "old volleyball button still shown");
  assert((await page.getByRole("button", { name: "Basketball", exact: true }).count()) === 0, "old basketball button still shown");
  const sportStyle = await sport.evaluate((el) => {
    const style = getComputedStyle(el);
    return { backgroundColor: style.backgroundColor, backgroundImage: style.backgroundImage, color: style.color };
  });
  assert(sportStyle.backgroundColor === "rgb(16, 36, 63)", `sport dropdown background ${sportStyle.backgroundColor}`);
  assert(sportStyle.color === "rgb(255, 255, 255)", `sport dropdown color ${sportStyle.color}`);
  assert(sportStyle.backgroundImage.includes("svg"), "sport dropdown chevron missing");
  const names = [
    "Rae Garcia",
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
  const courtNames = [
    "#1 Rae G.",
    "#2 Sa\u2019mya R.",
    "#3 Khloe H.",
    "#4 Bailey L.",
    "#5 Brenna M.",
    "#6 Aubrey H.",
  ];
  const lineup = page.locator(".av-board");
  for (const name of courtNames) {
    assert((await lineup.getByText(name, { exact: true }).count()) > 0, `missing on-court name ${name}`);
  }
  assert((await lineup.getByText("Rae Garcia").count()) === 0, "full player #1 name still shown on court");
  assert((await lineup.getByText("Khloe Holeman").count()) === 0, "full Khloe name still shown on court");

  await page.evaluate(() => {
    const raw = window.localStorage.getItem("av-impact-stats-v1");
    const data = raw ? JSON.parse(raw) : { players: [], stats: {} };
    data.players = (data.players || []).map((player) =>
      player.id === "p1" ? { ...player, name: "Mikaela Rae Garcia" } : player
    );
    data.stats = data.stats || {};
    data.stats.set1 = data.stats.set1 || {};
    data.stats.set1.p1 = { ...(data.stats.set1.p1 || {}), kills: 2 };
    window.localStorage.setItem("av-impact-stats-v1", JSON.stringify(data));
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".av-board").getByText("#1 Rae G.", { exact: true }).waitFor();
  await page.waitForFunction(() => {
    const raw = window.localStorage.getItem("av-impact-stats-v1");
    if (!raw) return false;
    const data = JSON.parse(raw);
    return data.players?.find((player) => player.id === "p1")?.name === "Rae Garcia";
  });
  const migrated = JSON.parse(await page.evaluate(() => window.localStorage.getItem("av-impact-stats-v1")));
  assert(migrated.players.find((player) => player.id === "p1")?.name === "Rae Garcia", "legacy player #1 name was not migrated");
  assert(migrated.stats.set1.p1.kills === 2, `legacy save lost kills ${migrated.stats?.set1?.p1?.kills}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Impact Stats", level: 1 }).waitFor();

  const voice = page.locator(".av-voice-btn");
  assert((await voice.innerText()).includes("Voice: Off"), "voice button missing");
  const status = page.locator(".av-voice-status");
  assert((await status.innerText()).includes("Voice off"), `status was ${await status.innerText()}`);
  const micAtLoad = page.locator(".av-mic-indicator");
  if ((await micAtLoad.count()) > 0) {
    const loadMicText = (await micAtLoad.innerText()).replace(/\s+/g, " ").trim();
    assert(loadMicText.length > 0, "optional mic indicator was blank");
    assert(!/error|undefined|null/i.test(loadMicText), `optional mic indicator showed an error: ${loadMicText}`);
  }

  const set1 = page.getByRole("button", { name: "S-1" });
  const set1Bg = await set1.evaluate((el) => getComputedStyle(el).backgroundColor);
  assert(set1Bg === "rgb(227, 106, 18)", `S-1 color ${set1Bg}`);

  await page.screenshot({ path: `${outDir}/av-impact-phone-portrait.png`, fullPage: false });
  const portraitColHeader = page.locator(".av-volley-board .av-board-header");
  await portraitColHeader.waitFor();
  const portraitHeads = {
    attack: portraitColHeader.locator(".av-col-head-attack"),
    defense: portraitColHeader.locator(".av-col-head-defense"),
    receive: portraitColHeader.locator(".av-col-head-receive"),
    serve: portraitColHeader.locator(".av-col-head-serve"),
  };
  assert((await portraitHeads.attack.innerText()).replace(/\s+/g, "") === "ATK", `portrait attack header ${await portraitHeads.attack.innerText()}`);
  assert((await portraitHeads.defense.innerText()).replace(/\s+/g, "") === "DEF", `portrait defense header ${await portraitHeads.defense.innerText()}`);
  assert((await portraitHeads.receive.innerText()).replace(/\s+/g, "") === "SR", `portrait receive header ${await portraitHeads.receive.innerText()}`);
  assert((await portraitHeads.serve.innerText()).replace(/\s+/g, "") === "SRV", `portrait serve header ${await portraitHeads.serve.innerText()}`);
  const portraitHeadStyles = await Promise.all(
    Object.values(portraitHeads).map((head) =>
      head.evaluate((el) => {
        const style = getComputedStyle(el);
        return { bg: style.backgroundColor, color: style.color, weight: style.fontWeight };
      })
    )
  );
  assert(portraitHeadStyles.every((style) => Number.parseInt(style.weight, 10) >= 800), `portrait header weight ${JSON.stringify(portraitHeadStyles)}`);
  const portraitHeadBgs = portraitHeadStyles.map((style) => style.bg);
  assert(new Set(portraitHeadBgs).size === 4, `portrait headers are not distinctly colored ${JSON.stringify(portraitHeadBgs)}`);
  const portraitColHeaderBox = await portraitColHeader.boundingBox();
  assert(portraitColHeaderBox && portraitColHeaderBox.y >= 0 && portraitColHeaderBox.y + portraitColHeaderBox.height <= 844, `portrait header overflow ${JSON.stringify(portraitColHeaderBox)}`);
  const portraitButtons = {
    attack: page.locator(".av-board-row:not(.av-board-header)").nth(0).getByRole("button", { name: /^Attack for / }),
    defense: page.locator(".av-board-row:not(.av-board-header)").nth(0).getByRole("button", { name: /^Defense \/ Net for / }),
    receive: page.locator(".av-board-row:not(.av-board-header)").nth(0).getByRole("button", { name: /^Serve Receive for / }),
    serve: page.locator(".av-board-row:not(.av-board-header)").nth(0).getByRole("button", { name: /^Serving for / }),
  };
  const readFill = async (locator) =>
    locator.evaluate((el) => {
      const style = getComputedStyle(el);
      return { bg: style.backgroundColor, color: style.color, border: style.borderTopColor };
    });
  for (const kind of ["attack", "defense", "receive", "serve"]) {
    const headFill = await readFill(portraitHeads[kind]);
    const buttonFill = await readFill(portraitButtons[kind]);
    assert(headFill.bg === buttonFill.bg, `portrait ${kind} header/button background mismatch ${JSON.stringify({ headFill, buttonFill })}`);
    assert(headFill.color === buttonFill.color, `portrait ${kind} header/button text mismatch ${JSON.stringify({ headFill, buttonFill })}`);
  }
  const subOutBtn = page.locator(".av-board-row:not(.av-board-header)").nth(0).getByRole("button", { name: "Sub Out" });
  const subOutFill = await readFill(subOutBtn);
  assert(subOutFill.bg === "rgb(253, 232, 238)", `portrait sub out background ${subOutFill.bg}`);
  assert(subOutFill.color === "rgb(159, 18, 57)", `portrait sub out color ${subOutFill.color}`);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${outDir}/av-impact-phone-portrait-dark.png`, fullPage: false });
  const darkPortraitHead = await portraitHeads.attack.evaluate((el) => getComputedStyle(el).color);
  assert(darkPortraitHead !== "rgb(20, 83, 45)", `dark portrait attack header stayed light ${darkPortraitHead}`);
  const darkAttackButton = await readFill(portraitButtons.attack);
  const darkAttackHead = await readFill(portraitHeads.attack);
  assert(darkAttackHead.bg === darkAttackButton.bg, `dark portrait attack header/button mismatch ${JSON.stringify({ darkAttackHead, darkAttackButton })}`);
  const darkSubOutFill = await readFill(subOutBtn);
  assert(darkSubOutFill.color === "rgb(253, 164, 175)", `dark portrait sub out color ${darkSubOutFill.color}`);
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(150);
  const portraitRows = page.locator(".av-board-row:not(.av-board-header)");
  assert((await portraitRows.count()) === 6, `portrait court rows ${await portraitRows.count()}`);
  const neonGreen = "rgb(57, 255, 20)";
  const neonBlue = "rgb(0, 229, 255)";
  const readJersey = async (locator) =>
    locator.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        color: style.color,
        weight: style.fontWeight,
        variant: style.fontVariantNumeric,
        background: style.backgroundColor,
      };
    });
  for (let i = 0; i < 6; i += 1) {
    const jersey = portraitRows.nth(i).locator(".av-jersey-num");
    assert((await jersey.count()) === 1, `portrait row ${i + 1} jersey badge missing`);
    const style = await readJersey(jersey);
    const expected = i % 2 === 0 ? neonGreen : neonBlue;
    assert(style.color === expected, `portrait row ${i + 1} jersey color ${style.color}, expected ${expected}`);
    assert(style.weight === "900", `portrait row ${i + 1} jersey weight ${style.weight}`);
    assert(style.variant.includes("tabular-nums"), `portrait row ${i + 1} jersey variant ${style.variant}`);
    assert(style.background === "rgb(15, 23, 42)", `portrait row ${i + 1} jersey background ${style.background}`);
  }
  const volleyballBench = [
    { name: "Leila Parkhurst", color: neonGreen },
    { name: "Carine Chikwelu", color: neonBlue },
    { name: "Madison Rothgery", color: neonGreen },
    { name: "Kaci Burton", color: neonBlue },
    { name: "Natalia Serrano", color: neonGreen },
  ];
  for (const player of volleyballBench) {
    const jersey = page.locator(".av-player-id").filter({ hasText: player.name }).locator(".av-jersey-num").first();
    assert((await jersey.count()) === 1, `volleyball bench jersey missing for ${player.name}`);
    const color = await jersey.evaluate((el) => getComputedStyle(el).color);
    assert(color === player.color, `volleyball bench ${player.name} jersey color ${color}, expected ${player.color}`);
  }
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(150);
  for (let i = 0; i < 6; i += 1) {
    const jersey = portraitRows.nth(i).locator(".av-jersey-num");
    const style = await readJersey(jersey);
    const expected = i % 2 === 0 ? neonGreen : neonBlue;
    assert(style.color === expected, `dark portrait row ${i + 1} jersey color ${style.color}, expected ${expected}`);
    assert(style.weight === "900", `dark portrait row ${i + 1} jersey weight ${style.weight}`);
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(150);
  const firstPortrait = await portraitRows.nth(0).boundingBox();
  const lastPortrait = await portraitRows.nth(5).boundingBox();
  assert(firstPortrait && firstPortrait.y >= 0, `first portrait row off screen ${JSON.stringify(firstPortrait)}`);
  assert(lastPortrait && lastPortrait.y + lastPortrait.height <= 844, `starting lineup does not fit portrait ${JSON.stringify(lastPortrait)}`);
  const attackBox = await portraitRows.nth(0).getByRole("button", { name: /^Attack for / }).boundingBox();
  const defenseBox = await portraitRows.nth(0).getByRole("button", { name: /^Defense \/ Net for / }).boundingBox();
  const receiveBox = await portraitRows.nth(0).getByRole("button", { name: /^Serve Receive for / }).boundingBox();
  const serveBox = await portraitRows.nth(0).getByRole("button", { name: /^Serving for / }).boundingBox();
  assert(attackBox && defenseBox && receiveBox && serveBox, "portrait category squares missing");
  assert(Math.abs(attackBox.y - defenseBox.y) < 4 && Math.abs(defenseBox.y - receiveBox.y) < 4 && Math.abs(receiveBox.y - serveBox.y) < 4, "portrait categories are not in one row");
  const portraitRow = page.locator(".av-board-row").filter({ hasText: "Rae G." });
  await portraitRow.getByRole("button", { name: /^Attack for / }).click();
  const portraitAttackMenu = page.getByRole("menu", { name: /Attack for Rae Garcia/ });
  await portraitAttackMenu.waitFor();
  const portraitMenuSize = await portraitAttackMenu.locator(".av-sr-option").first().evaluate((el) => getComputedStyle(el).fontSize);
  assert(portraitMenuSize === "19.2px", `portrait attack menu font ${portraitMenuSize}`);
  const portraitMenuBox = await portraitAttackMenu.boundingBox();
  assert(portraitMenuBox && portraitMenuBox.x >= 0 && portraitMenuBox.x + portraitMenuBox.width <= 394, `portrait attack menu overflow ${JSON.stringify(portraitMenuBox)}`);
  const portraitAttackHead = await readFill(portraitHeads.attack);
  const portraitAttackMenuHead = await portraitAttackMenu.locator(".av-stat-menu-head").evaluate((el) => {
    const style = getComputedStyle(el);
    return { bg: style.backgroundColor, color: style.color };
  });
  const portraitAttackMenuBorder = await portraitAttackMenu.evaluate((el) => getComputedStyle(el).borderTopColor);
  const portraitAttackHeadAccent = await portraitHeads.attack.evaluate((el) => getComputedStyle(el).borderBottomColor);
  assert(portraitAttackMenuHead.bg === portraitAttackHead.bg, `portrait attack pop-up header mismatch ${JSON.stringify({ portraitAttackMenuHead, portraitAttackHead })}`);
  assert(portraitAttackMenuHead.color === portraitAttackHead.color, `portrait attack pop-up header text mismatch ${JSON.stringify({ portraitAttackMenuHead, portraitAttackHead })}`);
  assert(portraitAttackMenuBorder === portraitAttackHeadAccent, `portrait attack pop-up border ${portraitAttackMenuBorder} vs ${portraitAttackHeadAccent}`);
  await page.screenshot({ path: `${outDir}/av-impact-portrait-attack-dropdown.png`, fullPage: false });
  await page.keyboard.press("Escape");
  await portraitRow.getByRole("button", { name: /^Serving for / }).click();
  const portraitServeMenu = page.getByRole("menu", { name: /Serving for Rae Garcia/ });
  await portraitServeMenu.waitFor();
  const portraitServeHead = await readFill(portraitHeads.serve);
  const portraitServeMenuHead = await portraitServeMenu.locator(".av-stat-menu-head").evaluate((el) => {
    const style = getComputedStyle(el);
    return { bg: style.backgroundColor, color: style.color };
  });
  assert(portraitServeMenuHead.bg === portraitServeHead.bg, `portrait serving pop-up header mismatch ${JSON.stringify({ portraitServeMenuHead, portraitServeHead })}`);
  await page.screenshot({ path: `${outDir}/av-impact-portrait-serving-dropdown.png`, fullPage: false });
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.scrollTo(0, 0));

  const scoreboard = page.locator(".av-scoreboard");
  await scoreboard.waitFor();
  const homeWinPill = page.locator(".av-win-pill-home");
  const awayWinPill = page.locator(".av-win-pill-away");
  await homeWinPill.waitFor();
  await awayWinPill.waitFor();
  const readWinPercents = async () => {
    const homeText = (await homeWinPill.innerText()).replace(/\s+/g, " ").trim();
    const awayText = (await awayWinPill.innerText()).replace(/\s+/g, " ").trim();
    const homePct = Number.parseInt(homeText.replace(/[^\d]/g, ""), 10);
    const awayPct = Number.parseInt(awayText.replace(/[^\d]/g, ""), 10);
    return { homeText, awayText, homePct, awayPct };
  };
  const assertWinPlacement = async (label) => {
    const homeNameBox = await page.locator(".av-score-home-name").boundingBox();
    const awayNameBox = await page.locator(".av-score-away-name").boundingBox();
    const homePillBox = await homeWinPill.boundingBox();
    const awayPillBox = await awayWinPill.boundingBox();
    const boardBox = await scoreboard.boundingBox();
    assert((await page.locator(".av-win-pill").count()) === 2, `${label} expected two win pills`);
    assert((await page.locator(".av-court-header > .av-win-pill").count()) === 0, `${label} old opposite-side win pill still shown`);
    assert(homePillBox && homeNameBox && homePillBox.x + homePillBox.width <= homeNameBox.x + 2, `${label} home win % is not left of the home name ${JSON.stringify({ homePillBox, homeNameBox })}`);
    assert(awayPillBox && awayNameBox && awayPillBox.x >= awayNameBox.x + awayNameBox.width - 2, `${label} opponent win % is not right of the opponent name ${JSON.stringify({ awayPillBox, awayNameBox })}`);
    assert(boardBox && homePillBox && homePillBox.x >= boardBox.x - 1, `${label} home win % overflows scoreboard ${JSON.stringify({ boardBox, homePillBox })}`);
    assert(boardBox && awayPillBox && awayPillBox.x + awayPillBox.width <= boardBox.x + boardBox.width + 1, `${label} opponent win % overflows scoreboard ${JSON.stringify({ boardBox, awayPillBox })}`);
    assert(homePillBox && homePillBox.x >= 0 && homePillBox.x + homePillBox.width <= 394, `${label} home win % overflow ${JSON.stringify(homePillBox)}`);
    assert(awayPillBox && awayPillBox.x >= 0 && awayPillBox.x + awayPillBox.width <= (label.includes("landscape") ? 848 : 394), `${label} opponent win % overflow ${JSON.stringify(awayPillBox)}`);
  };
  const portraitBoard = await scoreboard.boundingBox();
  const portraitHeader = await page.locator(".av-court-header").boundingBox();
  assert(portraitBoard && portraitBoard.x >= 0 && portraitBoard.x + portraitBoard.width <= 394, `portrait scoreboard overflow ${JSON.stringify(portraitBoard)}`);
  assert(portraitHeader && portraitBoard && portraitBoard.x + portraitBoard.width <= portraitHeader.x + portraitHeader.width + 1, `portrait scoreboard overflows header ${JSON.stringify({ portraitHeader, portraitBoard })}`);
  await assertWinPlacement("portrait");
  const startingWin = await readWinPercents();
  assert(startingWin.homeText === "50%" && startingWin.awayText === "50%", `starting win pills ${startingWin.homeText} ${startingWin.awayText}`);
  assert(startingWin.homePct + startingWin.awayPct === 100, `starting win percents do not sum to 100 ${JSON.stringify(startingWin)}`);
  assert((await homeWinPill.getAttribute("aria-label")) === "Home Club 50% chance of winning", `starting home win aria ${await homeWinPill.getAttribute("aria-label")}`);
  assert((await awayWinPill.getAttribute("aria-label")) === "Opponent 50% chance of winning", `starting away win aria ${await awayWinPill.getAttribute("aria-label")}`);
  assert((await homeWinPill.getAttribute("title") || "").includes("Home Club 50% vs Opponent 50% chance of winning"), `starting home win tooltip ${await homeWinPill.getAttribute("title")}`);
  assert((await homeWinPill.getAttribute("title") || "").includes("to 25, win by 2"), `starting win tooltip ${await homeWinPill.getAttribute("title")}`);
  assert((await scoreboard.innerText()).includes("Home Club"), "scoreboard missing home name");
  assert((await scoreboard.innerText()).includes("Opponent"), "scoreboard missing opponent name");
  assert((await page.getByRole("heading", { name: /On Court \(6 \/ 6\)/ }).count()) === 0, "old On Court heading still shown");
  await page.getByRole("button", { name: "Increase Home Club score" }).click();
  await page.getByRole("button", { name: "Increase Home Club score" }).click();
  await page.getByRole("button", { name: "Increase Opponent score" }).click();
  assert((await scoreboard.locator(".av-score-value").nth(0).innerText()) === "2", "home score did not increment");
  assert((await scoreboard.locator(".av-score-value").nth(1).innerText()) === "1", "away score did not increment");
  const leadingWin = await readWinPercents();
  assert(leadingWin.homePct > 50, `leading home win pill ${leadingWin.homeText}`);
  assert(leadingWin.awayPct < 50, `leading opponent win pill ${leadingWin.awayText}`);
  assert(leadingWin.homePct + leadingWin.awayPct === 100, `leading win percents do not sum to 100 ${JSON.stringify(leadingWin)}`);
  assert((await homeWinPill.getAttribute("aria-label")) === `Home Club ${leadingWin.homePct}% chance of winning`, `leading home win aria ${await homeWinPill.getAttribute("aria-label")}`);
  assert((await awayWinPill.getAttribute("aria-label")) === `Opponent ${leadingWin.awayPct}% chance of winning`, `leading away win aria ${await awayWinPill.getAttribute("aria-label")}`);
  assert((await homeWinPill.getAttribute("title") || "").includes(`Home Club ${leadingWin.homePct}% vs Opponent ${leadingWin.awayPct}% chance of winning`), `leading win tooltip ${await homeWinPill.getAttribute("title")}`);
  await page.reload({ waitUntil: "networkidle" });
  const scoreboardAgain = page.locator(".av-scoreboard");
  assert((await scoreboardAgain.locator(".av-score-value").nth(0).innerText()) === "2", "home score did not persist");
  assert((await scoreboardAgain.locator(".av-score-value").nth(1).innerText()) === "1", "away score did not persist");
  const persistedWin = await readWinPercents();
  assert(persistedWin.homePct === leadingWin.homePct && persistedWin.awayPct === leadingWin.awayPct, `win percents did not persist ${JSON.stringify(persistedWin)}`);
  const scoredSave = JSON.parse(await page.evaluate(() => window.localStorage.getItem("av-impact-stats-v1")));
  assert(scoredSave.scores.set1.home === 2 && scoredSave.scores.set1.away === 1, `saved scores ${JSON.stringify(scoredSave.scores)}`);
  const lastPortraitAfterScore = await page.locator(".av-board-row:not(.av-board-header)").nth(5).boundingBox();
  assert(lastPortraitAfterScore && lastPortraitAfterScore.y + lastPortraitAfterScore.height <= 844, `starting lineup does not fit portrait after scoreboard update ${JSON.stringify(lastPortraitAfterScore)}`);
  await page.screenshot({ path: `${outDir}/av-impact-scoreboard-portrait.png`, fullPage: false });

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
  const landBoard = await page.locator(".av-scoreboard").boundingBox();
  const landHomePill = await homeWinPill.boundingBox();
  const landAwayPill = await awayWinPill.boundingBox();
  assert(landBoard && landBoard.y >= 0 && landBoard.y + landBoard.height <= 80, `landscape scoreboard overflow ${JSON.stringify(landBoard)}`);
  assert(landHomePill && landHomePill.y >= 0 && landHomePill.y + landHomePill.height <= 80, `landscape home win pill overflow ${JSON.stringify(landHomePill)}`);
  assert(landAwayPill && landAwayPill.y >= 0 && landAwayPill.y + landAwayPill.height <= 80, `landscape opponent win pill overflow ${JSON.stringify(landAwayPill)}`);
  await assertWinPlacement("landscape");
  const landscapeWin = await readWinPercents();
  assert(landscapeWin.homePct === leadingWin.homePct && landscapeWin.awayPct === leadingWin.awayPct, `landscape win percents ${JSON.stringify(landscapeWin)}`);
  assert(landscapeWin.homePct + landscapeWin.awayPct === 100, `landscape win percents do not sum to 100 ${JSON.stringify(landscapeWin)}`);
  assert(await page.getByRole("button", { name: "Increase Home Club score" }).isVisible(), "landscape score buttons hidden");
  assert(await homeWinPill.isVisible() && await awayWinPill.isVisible(), "landscape win pills hidden");
  const landscapeHeader = page.locator(".av-volley-board .av-board-header");
  const landscapeHeadText = (await landscapeHeader.innerText()).replace(/\s+/g, " ");
  assert(/attack/i.test(landscapeHeadText), `landscape attack header ${landscapeHeadText}`);
  assert(/defense \/ net/i.test(landscapeHeadText), `landscape defense header ${landscapeHeadText}`);
  assert(/serve receive/i.test(landscapeHeadText), `landscape receive header ${landscapeHeadText}`);
  assert(/serving/i.test(landscapeHeadText), `landscape serve header ${landscapeHeadText}`);
  const landscapeHeaderBox = await landscapeHeader.boundingBox();
  assert(landscapeHeaderBox && landscapeHeaderBox.x >= 0 && landscapeHeaderBox.x + landscapeHeaderBox.width <= 848, `landscape header overflow ${JSON.stringify(landscapeHeaderBox)}`);
  assert(landscapeHeaderBox && landscapeHeaderBox.y >= 0 && landscapeHeaderBox.y + landscapeHeaderBox.height <= 396, `landscape header below fold ${JSON.stringify(landscapeHeaderBox)}`);
  await page.screenshot({ path: `${outDir}/av-impact-phone-landscape.png`, fullPage: false });
  await page.screenshot({ path: `${outDir}/av-impact-stat-headers-landscape.png`, fullPage: false });

  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(150);
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert(darkBg === "rgb(12, 18, 24)", `dark background ${darkBg}`);
  const darkBoardColor = await page.locator(".av-score-home-name").evaluate((el) => getComputedStyle(el).color);
  assert(darkBoardColor !== "rgb(0, 0, 0)", `dark scoreboard name color ${darkBoardColor}`);
  await page.screenshot({ path: `${outDir}/av-impact-phone-landscape-dark.png`, fullPage: false });
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(150);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${outDir}/av-impact-desktop.png`, fullPage: false });

  const mikaela = page.locator(".av-board-row").filter({ hasText: "Rae G." });
  await mikaela.getByRole("button", { name: /^Attack for / }).click();
  await page.getByRole("menu", { name: /Attack for Rae Garcia/ }).waitFor();
  const desktopAttackMenu = page.getByRole("menu", { name: /Attack for Rae Garcia/ });
  const desktopKill = desktopAttackMenu.getByRole("menuitem", { name: /^Kill/ });
  const desktopError = desktopAttackMenu.getByRole("menuitem", { name: /^Error/ });
  const killBg = await desktopKill.evaluate((el) => getComputedStyle(el).backgroundColor);
  const errorBg = await desktopError.evaluate((el) => getComputedStyle(el).backgroundColor);
  assert(killBg !== errorBg, `attack pop-up kill/error colors were not distinct ${killBg} ${errorBg}`);
  await page.screenshot({ path: `${outDir}/av-impact-attack-dropdown.png`, fullPage: false });
  await page.getByRole("menuitem", { name: /^Kill/ }).click();
  assert((await categorySummary(mikaela, "Attack")).includes("K1"), "kill did not increment");
  assert((await mikaela.innerText()).includes("1.000"), "hit % did not update");

  await page.reload({ waitUntil: "networkidle" });
  const mikaelaAgain = page.locator(".av-board-row").filter({ hasText: "Rae G." });
  assert((await categorySummary(mikaelaAgain, "Attack")).includes("K1"), "kill did not persist");
  const saved = await page.evaluate(() => window.localStorage.getItem("av-impact-stats-v1"));
  assert(saved, "localStorage missing");
  const data = JSON.parse(saved);
  assert(data.stats.set1.p1.kills === 1, `saved kills ${data.stats?.set1?.p1?.kills}`);
  assert(data.history.at(-1).stat === "kills", "history missing kill");
  assert(data.history.at(-1).playerLabel === "#1 Rae Garcia", "history label changed");
  assert(data.players.find((player) => player.id === "p1")?.name === "Rae Garcia", "saved player #1 name changed");

  await page.getByRole("button", { name: /Export Match CSV/ }).click();
  const csv = await page.locator(".code-block").innerText();
  assert(csv.includes("Rae Garcia,1,On Court,1,"), "csv missing the kill");
  await page.getByRole("button", { name: "Copy CSV" }).click();
  await page.getByRole("button", { name: "Copied CSV" }).waitFor();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Save PDF" }).click(),
  ]);
  assert(download.suggestedFilename().endsWith(".pdf"), `pdf name ${download.suggestedFilename()}`);
  assert(download.suggestedFilename().includes("volleyball"), `volleyball pdf name ${download.suggestedFilename()}`);
  const pdfPath = await download.path();
  assert(pdfPath, "pdf download missing");
  const { readFile } = await import("node:fs/promises");
  const pdfBytes = await readFile(pdfPath);
  assert(pdfBytes.length > 0, "pdf download was empty");
  assert(pdfBytes.subarray(0, 5).toString() === "%PDF-", "download is not a pdf");
  const pdfText = pdfBytes.toString("latin1");
  assert(pdfText.includes("Sets 1"), `pdf missing match score: ${pdfText.slice(0, 400)}`);
  assert(pdfText.includes("Set 1 2"), "pdf missing set 1 score");
  await page.getByRole("status").filter({ hasText: "PDF saved to your device." }).waitFor();
  const volleyballNote = await page.getByRole("status").filter({ hasText: "PDF saved to your device." }).innerText();
  assert(volleyballNote.includes(download.suggestedFilename()), `volleyball save note ${volleyballNote}`);

  await page.evaluate(() => {
    const raw = window.localStorage.getItem("av-impact-stats-v1");
    const data = JSON.parse(raw);
    delete data.scores;
    window.localStorage.setItem("av-impact-stats-v1", JSON.stringify(data));
  });
  await page.reload({ waitUntil: "networkidle" });
  const legacyRow = page.locator(".av-board-row").filter({ hasText: "Rae G." });
  assert((await categorySummary(legacyRow, "Attack")).includes("K1"), "legacy save lost the kill");
  assert((await page.locator(".av-scoreboard .av-score-value").nth(0).innerText()) === "0", "legacy save did not default home score");
  const mikaelaReloaded = page.locator(".av-board-row").filter({ hasText: "Rae G." });

  await page.getByRole("button", { name: /Undo/ }).click();
  assert((await categorySummary(mikaelaReloaded, "Attack")).includes("K0"), "undo failed");
  await page.reload({ waitUntil: "networkidle" });
  const afterUndo = page.locator(".av-board-row").filter({ hasText: "Rae G." });
  assert((await categorySummary(afterUndo, "Attack")).includes("K0"), "undo did not persist");

  await recordCategoryStat(page, afterUndo, "Attack", "Kill");
  await page.getByRole("button", { name: "S-2" }).click();
  await recordCategoryStat(page, afterUndo, "Defense / Net", "Dig");
  await page.reload({ waitUntil: "networkidle" });
  const onSet2 = page.locator(".av-board-row").filter({ hasText: "Rae G." });
  assert((await categorySummary(onSet2, "Defense / Net")).includes("D1"), "set 2 dig missing");
  assert((await categorySummary(onSet2, "Attack")).includes("K0"), "set 2 showed set 1 kill");
  await page.getByRole("button", { name: "S-1" }).click();
  assert((await categorySummary(onSet2, "Attack")).includes("K1"), "set 1 kill missing after set change");

  const bailey = page.locator(".av-board-row").filter({ hasText: "Bailey L." });
  const khloe = page.locator(".av-board-row").filter({ hasText: "Khloe H." });
  await recordCategoryStat(page, bailey, "Attack", "Assist");
  await recordCategoryStat(page, khloe, "Attack", "Kill");
  await page.getByRole("heading", { name: /Setter → Hitter/ }).waitFor();
  const connectionText = (await page.locator(".av-connections").innerText()).replace(/\s+/g, " ");
  assert(connectionText.includes("#4 Bailey → #3 Khloe · 1"), `connection missing: ${connectionText}`);
  await page.getByRole("button", { name: "Match Total" }).click();
  const matchConnections = (await page.locator(".av-connections").innerText()).replace(/\s+/g, " ");
  assert(matchConnections.includes("#4 Bailey → #3 Khloe · 1"), `match connection missing: ${matchConnections}`);
  assert(/sets/i.test(await page.locator(".av-scoreboard").innerText()), "match view missing Sets label");
  assert((await page.getByRole("button", { name: "Increase Home Club score" }).count()) === 0, "match view still has score buttons");
  const matchHomePill = page.locator(".av-win-pill-home");
  const matchAwayPill = page.locator(".av-win-pill-away");
  const matchHomePct = Number.parseInt((await matchHomePill.innerText()).replace(/[^\d]/g, ""), 10);
  const matchAwayPct = Number.parseInt((await matchAwayPill.innerText()).replace(/[^\d]/g, ""), 10);
  assert(matchHomePct + matchAwayPct === 100, `match win percents do not sum to 100 ${matchHomePct} ${matchAwayPct}`);
  const matchHomeName = await page.locator(".av-score-home-name").boundingBox();
  const matchAwayName = await page.locator(".av-score-away-name").boundingBox();
  const matchHomeBox = await matchHomePill.boundingBox();
  const matchAwayBox = await matchAwayPill.boundingBox();
  assert(matchHomeBox && matchHomeName && matchHomeBox.x + matchHomeBox.width <= matchHomeName.x + 2, `match home win % is not left of the home name ${JSON.stringify({ matchHomeBox, matchHomeName })}`);
  assert(matchAwayBox && matchAwayName && matchAwayBox.x >= matchAwayName.x + matchAwayName.width - 2, `match opponent win % is not right of the opponent name ${JSON.stringify({ matchAwayBox, matchAwayName })}`);
  await page.getByRole("button", { name: "S-1" }).click();
  await page.getByRole("button", { name: /Undo/ }).click();
  await page.getByRole("button", { name: /Undo/ }).click();
  assert((await page.locator(".av-connections-hint").count()) > 0, "undo did not clear the connection hint");
  await page.getByRole("button", { name: "Increase Home Club score" }).click();
  await page.getByRole("button", { name: "S-2" }).click();
  await page.getByRole("button", { name: "Increase Opponent score" }).click();
  await page.getByRole("button", { name: "S-1" }).click();
  await page.getByRole("button", { name: "Reset Set 1" }).click();
  assert((await page.locator(".av-scoreboard .av-score-value").nth(0).innerText()) === "0", "set reset did not clear home score");
  await page.getByRole("button", { name: "S-2" }).click();
  assert((await page.locator(".av-scoreboard .av-score-value").nth(1).innerText()) === "1", "set reset cleared another set score");
  await page.getByRole("button", { name: "Match Total" }).click();
  await page.getByRole("button", { name: "Reset Match" }).click();
  await page.getByRole("button", { name: "S-2" }).click();
  assert((await page.locator(".av-scoreboard .av-score-value").nth(1).innerText()) === "0", "match reset did not clear set 2 score");
  await page.getByRole("button", { name: "S-1" }).click();

  await onSet2.getByRole("button", { name: "Sub Out" }).click();
  const subDialog = page.getByRole("dialog", { name: "Choose a sub" });
  await subDialog.waitFor();
  const subOutJersey = await subDialog.locator("p .av-jersey-num").evaluate((el) => getComputedStyle(el).color);
  assert(subOutJersey === "rgb(57, 255, 20)", `sub out player jersey color ${subOutJersey}`);
  const subBenchExpected = ["rgb(57, 255, 20)", "rgb(0, 229, 255)", "rgb(57, 255, 20)", "rgb(0, 229, 255)", "rgb(57, 255, 20)"];
  const subBenchJerseys = subDialog.locator(".sub-list .av-jersey-num");
  assert((await subBenchJerseys.count()) === 5, `sub out bench jerseys ${await subBenchJerseys.count()}`);
  for (let i = 0; i < 5; i += 1) {
    const color = await subBenchJerseys.nth(i).evaluate((el) => getComputedStyle(el).color);
    assert(color === subBenchExpected[i], `sub out bench row ${i + 1} jersey color ${color}, expected ${subBenchExpected[i]}`);
  }
  const subTitleSize = await subDialog.locator("h2").evaluate((el) => getComputedStyle(el).fontSize);
  const subBodySize = await subDialog.locator("p").evaluate((el) => getComputedStyle(el).fontSize);
  assert(subBodySize === "19.2px", `sub out body font ${subBodySize}`);
  assert(Number.parseFloat(subTitleSize) >= 28, `sub out title font ${subTitleSize}`);
  const subDialogStyle = await subDialog.evaluate((el) => {
    const style = getComputedStyle(el);
    return { border: style.borderTopColor, bg: style.backgroundColor };
  });
  const subTitleColor = await subDialog.locator("h2").evaluate((el) => getComputedStyle(el).color);
  assert(subDialogStyle.border === "rgb(190, 18, 60)", `sub out pop-up border ${subDialogStyle.border}`);
  assert(subTitleColor === "rgb(159, 18, 57)", `sub out pop-up title color ${subTitleColor}`);
  await page.screenshot({ path: `${outDir}/av-impact-sub-out-popup.png`, fullPage: false });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${outDir}/av-impact-sub-out-popup-dark.png`, fullPage: false });
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(150);
  await subDialog.getByRole("button", { name: "Sub In" }).first().click();
  await page.reload({ waitUntil: "networkidle" });
  const board = page.locator(".av-board");
  assert((await board.getByText("Leila P.").count()) > 0, "sub did not bring Leila on court");
  assert((await board.getByText("Rae G.").count()) === 0, "Rae still on court");

  await page.getByRole("button", { name: /Voice/ }).click();
  await page.waitForFunction(() => {
    const text = document.querySelector(".av-voice-status")?.textContent ?? "";
    return !text.includes("Voice off");
  });
  const voiceStatus = await page.locator(".av-voice-status").innerText();
  assert(voiceStatus.trim().length > 0, "voice status empty after toggle");
  const onButton = page.getByRole("button", { name: /Voice: On/ });
  if ((await onButton.count()) > 0) {
    const mic = page.locator(".av-mic-indicator");
    await mic.waitFor({ state: "visible" });
    const micText = (await mic.innerText()).replace(/\s+/g, " ").trim();
    assert(micText.length > 0, "mic indicator empty while Voice is on");
    assert(!/error|undefined|null/i.test(micText), `mic indicator showed an error: ${micText}`);
    assert(
      /mic:|system mic|default mic|airpods|headset|microphone|fake/i.test(micText) || micText.length > 0,
      `mic indicator text ${micText}`
    );
    const micBox = await mic.boundingBox();
    assert(micBox && micBox.width > 0 && micBox.height > 0, "mic indicator has no size");
    await page.screenshot({ path: `${outDir}/av-impact-mic-indicator.png`, fullPage: false });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(100);
    assert(await mic.isVisible(), "mic indicator hidden in landscape");
    const landBox = await mic.boundingBox();
    assert(landBox && landBox.y + landBox.height <= 396, `mic indicator overflows landscape: ${JSON.stringify(landBox)}`);
    const landRows = page.locator(".av-board-row:not(.av-board-header)");
    const lastLand = await landRows.nth(5).boundingBox();
    assert(lastLand && lastLand.y + lastLand.height <= 396, `last court row overflows with mic indicator: ${JSON.stringify(lastLand)}`);
    await page.screenshot({ path: `${outDir}/av-impact-mic-indicator-landscape.png`, fullPage: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);
    if ((await mic.count()) > 0 && (await mic.isVisible())) {
      const portraitBox = await mic.boundingBox();
      assert(portraitBox && portraitBox.x + portraitBox.width <= 394, `mic indicator overflows portrait: ${JSON.stringify(portraitBox)}`);
      await page.screenshot({ path: `${outDir}/av-impact-mic-indicator-portrait.png`, fullPage: false });
      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${outDir}/av-impact-mic-indicator-portrait-dark.png`, fullPage: false });
      await page.emulateMedia({ colorScheme: "light" });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    if ((await onButton.count()) > 0) await onButton.click();
  }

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
  await sport.waitFor({ state: "visible" });
  await sport.selectOption("basketball");
  assert((await sport.inputValue()) === "basketball", "sport dropdown did not switch");
  await page.getByRole("heading", { name: /On Court \(5 \/ 5\)/ }).waitFor();
  assert((await page.getByRole("heading", { name: "No players on the court yet" }).count()) === 0, "empty court still shown");
  await page.waitForFunction(() => window.localStorage.getItem("impact-stats-basketball-v1"));
  const bbRaw = await page.evaluate(() => window.localStorage.getItem("impact-stats-basketball-v1"));
  const bbState = JSON.parse(bbRaw);
  assert(Array.isArray(bbState.players) && bbState.players.length === 10, `basketball roster ${bbState.players?.length}`);
  assert(bbState.players.filter((player) => player.onCourt).length === 5, "court did not start with 5 slots");
  assert(bbState.players.filter((player) => !player.onCourt).length === 5, "bench did not start with 5 slots");
  assert(
    bbState.players.every((player) => !String(player.name).trim() && !String(player.number).trim() && !String(player.position).trim()),
    "blank roster had player info"
  );
  const volleyRaw = await page.evaluate(() => window.localStorage.getItem("av-impact-stats-v1"));
  assert(volleyRaw.includes("Rae Garcia"), "volleyball roster changed");
  assert((await page.locator(".bb-sheet").getByText("Rae Garcia").count()) === 0, "volleyball name leaked into basketball");

  const cards = page.locator(".bb-card");
  const benchRows = page.locator(".bb-bench-row");
  assert((await cards.count()) === 5, `court cards ${await cards.count()}`);
  assert((await benchRows.count()) === 5, `bench rows ${await benchRows.count()}`);
  for (let i = 1; i <= 5; i += 1) {
    assert((await cards.nth(i - 1).innerText()).includes(`#${i}`), `court slot #${i} missing`);
    assert((await benchRows.nth(i - 1).innerText()).includes(`#${i + 5}`), `bench slot #${i + 5} missing`);
    const courtJersey = await cards.nth(i - 1).locator(".av-jersey-num").evaluate((el) => getComputedStyle(el).color);
    const benchJersey = await benchRows.nth(i - 1).locator(".av-jersey-num").evaluate((el) => getComputedStyle(el).color);
    const courtExpected = i % 2 === 1 ? "rgb(57, 255, 20)" : "rgb(0, 229, 255)";
    const benchExpected = (i + 5) % 2 === 1 ? "rgb(57, 255, 20)" : "rgb(0, 229, 255)";
    assert(courtJersey === courtExpected, `basketball court slot #${i} jersey color ${courtJersey}, expected ${courtExpected}`);
    assert(benchJersey === benchExpected, `basketball bench slot #${i + 5} jersey color ${benchJersey}, expected ${benchExpected}`);
  }

  await page.getByRole("button", { name: /Roster/ }).click();
  const rosterNames = page.locator(".bb-roster-row").getByLabel("Player name");
  const rosterNumbers = page.locator(".bb-roster-row").getByLabel("Jersey #");
  assert((await rosterNames.count()) === 10, `roster name fields ${await rosterNames.count()}`);
  assert((await rosterNames.first().inputValue()) === "", "starter name was prefilled");
  assert((await rosterNumbers.first().inputValue()) === "", "starter jersey was prefilled");
  await rosterNames.first().fill("Avery");
  await cards.first().getByText("Avery", { exact: true }).waitFor();
  await rosterNames.first().fill("");
  await cards.first().getByText("#1", { exact: true }).waitFor();
  assert(await page.getByRole("button", { name: "Add to court" }).isDisabled(), "add to court should wait for an open spot");
  const form = page.locator(".bb-add-form");
  await form.getByLabel("Jersey #").fill("99");
  await form.getByRole("button", { name: "Add to bench" }).click();
  assert((await benchRows.count()) === 6, `bench after add ${await benchRows.count()}`);
  assert((await cards.count()) === 5, "adding a bench player changed the court");

  await cards.first().getByRole("button", { name: "Sub Out" }).click();
  await page.getByRole("dialog", { name: "Choose a sub" }).getByRole("button", { name: "Sub In" }).first().click();
  assert((await cards.count()) === 5, "sub changed the court count");
  assert((await benchRows.count()) === 6, "sub changed the bench count");
  assert((await cards.first().innerText()).includes("#6"), "sub did not bring the first bench slot onto the court");
  assert((await benchRows.first().innerText()).includes("#1"), "sub did not send the starter to the bench");

  await page.screenshot({ path: `${outDir}/av-impact-basketball-portrait.png`, fullPage: false });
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
  await page.screenshot({ path: `${outDir}/av-impact-basketball-landscape.png`, fullPage: false });
  await bbRows.nth(0).getByRole("button", { name: /^\+2 for/ }).click();
  const homeScore = page.locator(".bb-live-score strong").first();
  await homeScore.waitFor();
  assert((await homeScore.innerText()) === "2", `home score ${await homeScore.innerText()}`);
  await page.locator(".bb-opp").getByRole("button", { name: "+2", exact: true }).click();
  assert((await page.locator(".bb-live-score strong").nth(1).innerText()) === "2", "opponent score did not increase");

  const [bbDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Save PDF" }).click(),
  ]);
  assert(bbDownload.suggestedFilename().endsWith(".pdf"), `basketball pdf name ${bbDownload.suggestedFilename()}`);
  assert(bbDownload.suggestedFilename().includes("basketball"), `basketball pdf name ${bbDownload.suggestedFilename()}`);
  const bbPdfPath = await bbDownload.path();
  assert(bbPdfPath, "basketball pdf download missing");
  const bbPdfBytes = await readFile(bbPdfPath);
  assert(bbPdfBytes.length > 0, "basketball pdf download was empty");
  assert(bbPdfBytes.subarray(0, 5).toString() === "%PDF-", "basketball download is not a pdf");
  await page.getByRole("status").filter({ hasText: "PDF saved to your device." }).waitFor();
  const basketballNote = await page.getByRole("status").filter({ hasText: "PDF saved to your device." }).innerText();
  assert(basketballNote.includes(bbDownload.suggestedFilename()), `basketball save note ${basketballNote}`);

  assert(pageErrors.length === 0, `page errors: ${pageErrors.join(" | ")}`);
  console.log("browser checks passed");
  console.log("voice status after toggle:", voiceStatus.replace(/\s+/g, " "));
} finally {
  await browser.close();
}
