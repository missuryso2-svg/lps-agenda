import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const { C2_QA_PLAYWRIGHT, C2_QA_CHROME, K3A3_SCREENSHOTS } = process.env;
const app = new URL(process.env.K3A3_APP_URL ?? "http://127.0.0.1:59932");
assert.equal(app.hostname, "127.0.0.1", "Use the loopback QA app");
const { chromium } = await import(pathToFileURL(C2_QA_PLAYWRIGHT).href);
const browser = await chromium.launch({ executablePath: C2_QA_CHROME });
const widths = [320, 360, 375, 390, 414, 768, 1024, 1440];

function luminance(rgb) {
  const channels = rgb.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(value => Number(value) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

async function contrast(page, foreground, background) {
  const colors = await page.evaluate(([text, surface]) => [
    getComputedStyle(document.querySelector(text)).color,
    getComputedStyle(document.querySelector(surface)).backgroundColor,
  ], [foreground, background]);
  const values = colors.map(luminance).sort((a, b) => b - a);
  return Number(((values[0] + 0.05) / (values[1] + 0.05)).toFixed(2));
}


async function assertLayout(page, label) {
  const dimensions = await page.evaluate(() => {
    const header = document.querySelector(".account-header > div");
    const controls = header.querySelectorAll("a, button");
    const [left, right] = [header.getBoundingClientRect().left, header.getBoundingClientRect().right];
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      contained: [...controls].every(control => {
        const rect = control.getBoundingClientRect();
        return rect.left >= left - 1 && rect.right <= right + 1;
      }),
      documentOverflowPolicy: getComputedStyle(document.documentElement).overflowX,
      bodyOverflowPolicy: getComputedStyle(document.body).overflowX,
    };
  });
  assert.equal(dimensions.overflow, 0, label);
  assert.ok(dimensions.contained, label);
  for (const policy of [dimensions.documentOverflowPolicy, dimensions.bodyOverflowPolicy]) {
    assert.ok(!["hidden", "clip"].includes(policy), label);
  }
}

try {
  for (const theme of ["light", "dark"]) {
    for (const width of widths) {
      const context = await browser.newContext({
        viewport: { width, height: 812 },
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      try {
        await context.addInitScript(value => localStorage.setItem("theme", value), theme);
        const page = await context.newPage();
        await page.route("**/*", route => {
          const url = new URL(route.request().url());
          return url.origin === app.origin ? route.continue() : route.abort();
        });
        const response = await page.goto(new URL("/login", app).href);
        assert.equal(response.status(), 200);
        await page.locator("html." + theme).waitFor({ state: "attached" });
        await page.evaluate(() => document.fonts.ready);
        await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
        const label = theme + "/" + width;
        await assertLayout(page, label);
        const titleContrast = await contrast(page, "main h1", ".account-experience");
        const copyContrast = await contrast(page, ".account-heading p", ".account-experience");
        assert.ok(titleContrast >= 4.5 && copyContrast >= 4.5, label);
        if (width === 375 && K3A3_SCREENSHOTS) {
          await page.screenshot({ path: join(K3A3_SCREENSHOTS, theme + "-375-after.png") });
        }
        const order = [];
        for (let step = 0; step < 4; step++) {
          await page.keyboard.press("Tab");
          order.push(await page.evaluate(() => {
            const active = document.activeElement;
            return [active.classList.contains("account-skip"), active.classList.contains("account-brand"),
              active.classList.contains("account-back"), active.classList.contains("account-theme")].indexOf(true);
          }));
          assert.ok(await page.evaluate(() => document.activeElement.matches(":focus-visible")), label);
        }
        assert.deepEqual(order, [0, 1, 2, 3], label);
        const email = page.locator('input[autocomplete="username"]');
        const password = page.locator('input[autocomplete="current-password"]');
        await email.fill("login-qa@example.test");
        await password.fill("InvalidQaPassword123");
        await assertLayout(page, label + " credentials-filled");
        let release;
        const held = new Promise(resolve => { release = resolve; });
        await page.route("**/login", async route => {
          if (route.request().method() === "POST") await held;
          await route.fallback();
        });
        try {
          await page.getByRole("button", { name: "Entrar", exact: true }).click();
          await page.getByRole("button", { name: "Entrando..." }).waitFor();
          await assertLayout(page, label + " pending");
        } finally {
          release();
        }
        await page.getByRole("alert").filter({ hasText: /inválid|credencia|incorret/i }).waitFor();
        await assertLayout(page, label + " error");
        if (width === 320) {
          await page.setViewportSize({ width: 640, height: 812 });
          await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
          await assertLayout(page, label + " 200% zoom");
        }
        console.log(JSON.stringify({ theme, width, overflow: 0, keyboard: true, credentialHints: true,
          pending: true, error: true, titleContrast, copyContrast, zoom: width === 320 ? 200 : undefined }));
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
