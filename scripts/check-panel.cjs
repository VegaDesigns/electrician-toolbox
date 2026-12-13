// Run against the local field-test web export. Each language gets fresh browser storage.
// APP_URL and BROWSER_CHANNEL override the local preview and installed browser.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = new URL(process.env.APP_URL || 'http://127.0.0.1:8875');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Use a local test export');
const panelKey = 'electrician-toolbox:panel-colors:v1';
const sizes = [[320, 667], [375, 667], [390, 844], [430, 932]];
const translations = {
  en: {
    language: 'English', home: 'Panel Colors', enter: 'Enter circuit number', chooser: /^Panel colors:/,
    modes: { free: /^Test Free/, pro: /^Test Pro/ }, preset: /Save a job preset, Pro/i,
    colors: ['Blue', 'Black', 'Yellow'], phases: ['Phase C', 'Leg L1', 'Phase C'],
    choices: [/commercial 120V panel/i, /residential panel/i, /commercial 277V panel/i],
  },
  es: {
    language: 'Español', home: 'Colores del tablero', enter: 'Confirmar número de circuito',
    chooser: /^Colores del tablero:/, modes: { free: /^Gratis de prueba/, pro: /^Pro de prueba/ },
    preset: /Guardar ajuste del trabajo, Pro/i,
    colors: ['Azul', 'Negro', 'Amarillo'], phases: ['Fase C', 'Línea L1', 'Fase C'],
    choices: [/comercial común de 120V/i, /residencial común/i, /comercial común de 277V/i],
  },
};
const systems = ['208Y/120V', '120/240V', '480Y/277V'];
const ids = ['standard-120-208', 'standard-120-240', 'standard-277-480'];

async function run(browser, language) {
  const t = translations[language];
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, locale: 'en-US', reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  const go = path => page.goto(new URL(path, base).href);
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const enter = button(t.enter);
  const stored = (key, field, expected) => page.waitForFunction(
    ([k, f, value]) => JSON.parse(localStorage.getItem(k) || '{}')?.[f] === value, [key, field, expected],
  );
  async function mode(value) {
    await go('/settings');
    await button(t.modes[value]).click();
    await stored('wiriq:field-test-access:v1', 'mode', value);
  }
  async function select(index) {
    await button(t.chooser).click();
    await button(t.preset).waitFor();
    for (const option of t.choices) {
      const name = await button(option).getAttribute('aria-label');
      assert.doesNotMatch(name, /,\s*Pro\b/i, 'Standard systems must be free');
    }
    await button(t.choices[index]).click();
    await stored(panelKey, 'selectedSchemeId', ids[index]);
    await button(t.chooser).getByText(systems[index], { exact: true }).waitFor();
  }
  async function verifyKeys() {
    // Playwright auto-scrolls when it clicks. Measure first to catch off-screen controls.
    await enter.waitFor();
    const metrics = await enter.evaluate(el => {
      const keys = [...document.querySelectorAll('[role=button]')].filter(
        key => /^\d$/.test(key.getAttribute('aria-label') || '') || key === el,
      );
      const boxes = keys.map(key => key.getBoundingClientRect());
      const visible = boxes.every(r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth &&
        r.bottom <= innerHeight && r.width >= 48 && r.height >= 48);
      let scrolled = false;
      for (let parent = el; parent; parent = parent.parentElement) {
        if (parent.scrollTop > 0) scrolled = true;
      }
      return { count: boxes.length, visible, scrolled, enterBottom: el.getBoundingClientRect().bottom,
        screenHeight: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    assert(metrics.count === 11 && metrics.visible && !metrics.scrolled && !metrics.overflow,
      language + ' keypad failed ' + JSON.stringify(metrics));
    return metrics.enterBottom;
  }
  async function circuitFive(index) {
    // The home widget also shows the saved voltage while the tool is open.
    await button(t.chooser).getByText(systems[index], { exact: true }).waitFor();
    await verifyKeys();
    await button('5').click();
    const y = await verifyKeys();
    await enter.click();
    const result = page.locator('[aria-live=polite][aria-label]').filter({ hasText: t.phases[index] });
    await result.waitFor();
    assert.deepEqual((await result.innerText()).trim().split(/\s*\n\s*/), [t.colors[index].toUpperCase(), t.phases[index]]);
    assert.match(await result.getAttribute('aria-label'), /^(Circuit|Circuito) 5,/);
    await verifyKeys();
    return y;
  }
  try {
    await go('/settings');
    await page.getByRole('radio', { name: t.language, exact: true }).click();
    await stored('electrician-toolbox:appearance:v1', 'language', language);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await go('/');
      await button(t.home).click();
      const y = await circuitFive(0);
      console.log('PASS', language, width + 'x' + height, 'Home → 5 → Enter, bottom', y);
    }
    await mode('pro');
    await page.setViewportSize({ width: 320, height: 667 });
    await go('/panel-colors');
    await select(1);
    await circuitFive(1);
    await mode('free');
    await go('/panel-colors');
    await stored(panelKey, 'selectedSchemeId', ids[1]);
    await circuitFive(1);
    for (const index of [2, 0, 1]) {
      await select(index);
      await circuitFive(index);
    }
    await page.reload();
    await circuitFive(1);
    await button(t.chooser).click();
    await button(t.preset).click();
    await page.waitForURL(url => url.pathname === '/pro');
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'Pro → Free retains circuit 5, all three systems work, new preset requires Pro');
  } finally {
    await page.close();
  }
}

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined);
  const browser = await chromium.launch({ channel, headless: true });
  try {
    for (const language of ['en', 'es']) await run(browser, language);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
