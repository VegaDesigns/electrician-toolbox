/* global __dirname */
const { Buffer } = require('node:buffer');
// Run against a locally served web export. Each scenario gets a new browser context.
// Configure APP_URL, BROWSER_CHANNEL and TEST_REPORT_DIR as in check-web.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const base = (process.env.APP_URL || 'http://localhost:8098').replace(/\/+$/, '');
const out = process.env.TEST_REPORT_DIR || path.join(__dirname, '../test-results');
const key = name => 'electrician-toolbox:' + name + ':v1';
const lists = key('material-lists'), board = key('job-board'), history = key('calc-history');
const appearance = key('appearance'), panel = key('panel-colors'), journal = key('restore-journal'), quiz = key('daily-quiz');

const jobLists = { lists: [{
  id: 'qa-job', title: 'QA job', completed: false, createdAt: 1,
  lines: [{ id: 'qa-item', text: '4 - Fittings', kind: 'material', done: false, previous: [] }],
}] };
const previousBoard = { jobs: [], items: [{
  id: 'qa-task', kind: 'task', title: 'QA saved task', status: 'open', jobId: null,
  location: '', priority: 'normal', dueOn: null, estimateMinutes: null, notes: '',
  quantity: 1, unit: 'ea', checklist: [], materials: [], createdAt: 1, updatedAt: 1, completedAt: null,
}] };
const calculations = Array.from({ length: 51 }, (_, i) => {
  const pinned = i === 50, answer = pinned ? 6 : i + 100;
  return {
    id: 'id' + i, createdAt: 1767225600000 - i * 60000, expression: pinned ? '2 + 4' : i + ' + 100',
    result: String(answer), resultKind: 'number', rawValue: answer, isFavorite: pinned, precision: 16, resultFormat: 'standard',
  };
});
const original = { [lists]: jobLists, [board]: previousBoard, [history]: calculations };
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const click = (p, name) => button(p, name).click();
const input = (p, name) => p.getByRole('textbox', { name, exact: true });
const visible = (p, label) => p.getByText(label, { exact: true }).waitFor();
const read = (p, storageKey) => p.evaluate(k => JSON.parse(localStorage.getItem(k)), storageKey);

async function seed(p, data = original) {
  await p.goto(base);
  await button(p, 'Workpad').waitFor();
  await p.evaluate(records => {
    for (const [k, v] of Object.entries(records)) localStorage.setItem(k, JSON.stringify(v));
  }, data);
}

async function expectOriginal(p) {
  for (const [k, v] of Object.entries(original)) assert.deepEqual(await read(p, k), v, k);
  assert.equal(await read(p, journal), null);
}

async function openPrevious(p) {
  await click(p, 'Jobsite Lists');
  await click(p, /Previous Job Board/);
  await visible(p, 'QA saved task');
}

async function failWrites(p, storageKey) {
  // This patch exists only inside the disposable page and disappears on reload.
  await p.evaluate(target => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, value) {
      if (k === target) throw Error('Simulated storage failure');
      return set.call(this, k, value);
    };
    window.resumeWrites = () => { Storage.prototype.setItem = set; };
  }, storageKey);
}

async function exportFile(p) {
  await p.goto(base + '/backup');
  const [download] = await Promise.all([p.waitForEvent('download'), click(p, 'Export backup')]);
  return JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
}

async function chooseFile(p, backup) {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), click(p, 'Choose backup file')]);
  await chooser.setFiles({ name: 'qa.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
}

async function confirmReplacement(p, backup) {
  await chooseFile(p, backup);
  const restore = button(p, 'Restore and replace');
  await restore.waitFor();
  assert.equal(await restore.isDisabled(), true);
  await p.getByRole('checkbox').click();
  await restore.click();
}

async function restoreFile(p, backup) {
  await confirmReplacement(p, backup);
  await visible(p, 'Backup restored');
  await click(p, 'Continue');
  await expectOriginal(p);
}

const checks = {
  async 'unpin-at-capacity'(p) {
    await seed(p);
    await click(p, 'Workpad');
    await click(p, 'Open calculation history');
    await click(p, 'Remove from saved');
    await visible(p, '0 saved · 50 recent');
    const updated = await read(p, history);
    assert.equal(updated.length, 50);
    assert.deepEqual(updated[0], { ...calculations[50], isFavorite: false });
    await p.reload();
    await click(p, 'Open calculation history');
    await click(p, /Use calculation 2 \+ 4, result 6/);
    await button(p, 'Open calculation history').waitFor();
    assert.deepEqual(await read(p, history), updated);
  },

  async 'list-input-and-reload'(p) {
    await seed(p);
    await click(p, 'Jobsite Lists');
    await click(p, /QA job/);
    await click(p, '+ Add item');
    await input(p, 'Material text').fill('Rolls');
    for (const value of ['1.5', '1/2', '1000000', '-2']) {
      await input(p, 'Quantity').fill(value);
      await visible(p, 'Use 0 to 999999 whole units.');
      assert.equal(await button(p, 'Add').isDisabled(), true);
      assert.equal(await input(p, 'Quantity').inputValue(), value);
    }
    await input(p, 'Quantity').fill('7');
    await click(p, 'Add');
    await visible(p, '7 - Rolls');
    await click(p, '+ Add note');
    await input(p, 'Note text').fill('a'.repeat(100001));
    await visible(p, 'This entry is too long. Shorten it to keep it in your backup.');
    assert.equal(await button(p, 'Add').isDisabled(), true);
    await input(p, 'Note text').fill('sample note');
    await click(p, 'Add');
    await visible(p, 'sample note');
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).lists[0].lines.length === 3, lists);
    await p.reload();
    await click(p, /QA job/);
    await visible(p, '7 - Rolls');
    await visible(p, 'sample note');
  },

  async 'previous-board-quantities'(p) {
    await seed(p);
    await openPrevious(p);
    await p.getByRole('tab', { name: 'Materials' }).click();
    await input(p, 'Material name').fill('rolls');
    await input(p, 'Quantity').fill('1/2');
    await visible(p, 'Use 1 to 99999 whole units.');
    assert.equal(await button(p, 'Add').isDisabled(), true);
    await input(p, 'Quantity').fill('3');
    await click(p, 'Add');
    await visible(p, 'rolls');
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).items[0].quantity === 3, board);
    await click(p, 'Back to Jobsite Lists');
    await click(p, /Previous Job Board/);
    await visible(p, 'QA saved task');
    await visible(p, 'rolls');
    assert.deepEqual(await read(p, lists), jobLists);
  },

  async 'previous-board-write-retry'(p) {
    await seed(p);
    await openPrevious(p);
    await failWrites(p, board);
    await input(p, 'Add task').fill('QA unsaved task');
    await click(p, 'Add to Previous Job Board');
    await button(p, 'Retry').waitFor();
    assert.deepEqual(await read(p, board), previousBoard);
    assert.doesNotMatch(await p.locator('body').innerText(), /Task added/);
    await click(p, 'Back to Jobsite Lists');
    await click(p, 'Keep editing');
    await p.evaluate(() => window.resumeWrites());
    await click(p, 'Retry');
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).items.length === 2, board);
    await click(p, 'Back to Jobsite Lists');
    await click(p, /Previous Job Board/);
    await visible(p, 'QA unsaved task');
  },

  async 'backup-review-and-replace'(p) {
    const view = { version: 1, themeId: 'volt', mode: 'dark', toolView: 'grid' };
    const quizState = { version: 1, attempts: [] };
    await seed(p, { ...original, [quiz]: quizState, [appearance]: view });
    const good = await exportFile(p);
    assert.equal(Object.keys(good.records).length, 9);
    assert.equal(Object.hasOwn(good.records, quiz), false);
    assert.equal(Object.hasOwn(good.records, 'wiriq:field-test-access:v1'), false);
    assert.deepEqual(JSON.parse(good.records[appearance]), view);
    await chooseFile(p, good);
    await click(p, 'Cancel restore');
    await button(p, 'Choose backup file').waitFor();
    await expectOriginal(p);
    await p.evaluate(k => localStorage.removeItem(k), lists);

    const badView = structuredClone(good);
    badView.records[appearance] = JSON.stringify({ ...view, toolView: 'invalid' });
    await chooseFile(p, badView);
    await p.getByRole('alert').filter({ hasText: /Appearance/ }).waitFor();
    assert.equal(await read(p, lists), null);

    const badPanel = structuredClone(good);
    const swatch = (name, hex, textHex = '#F5F7F8') => ({ name, hex, textHex });
    badPanel.records[panel] = JSON.stringify({ selectedSchemeId: 'qa', customSchemes: [{
      id: 'qa', name: 'QA', isBuiltIn: false, isQuickChoice: false, configurationLabel: '1Ø • Standard branch panel',
      voltageSystem: '120/240V', phaseOrder: ['L1', 'L2'],
      colors: {
        L1: swatch('Black', '#D94A43'), L2: swatch('Red', '#D94A43'),
        neutral: swatch('White', '#F0F1F2', '#12161B'), ground: swatch('Green', '#29945B'),
      },
    }] });
    await chooseFile(p, badPanel);
    await p.getByRole('alert').filter({ hasText: /Panel Colors/ }).waitFor();
    assert.equal(await read(p, lists), null);
    await restoreFile(p, good);
    assert.deepEqual(await read(p, quiz), quizState);
    assert.deepEqual(await read(p, appearance), view);
  },

  async 'restore-after-read-error'(p) {
    await seed(p);
    const good = await exportFile(p);
    await p.evaluate(k => localStorage.setItem(k, '{broken'), lists);
    await p.goto(base + '/job-board');
    await button(p, 'Retry loading').waitFor();
    // Navigate inside the app so the rejected load is still in the same store.
    await click(p, 'Return to toolbox home');
    await click(p, 'Open app settings');
    await click(p, /Backup & restore/);
    await click(p, 'Export backup');
    await p.getByRole('alert').waitFor();
    assert.equal(await p.evaluate(k => localStorage.getItem(k), lists), '{broken');
    await restoreFile(p, good);
    await p.goto(base + '/job-board');
    await button(p, /QA job/).waitFor();
  },

  async 'reject-invalid-backups'(p) {
    await seed(p);
    await p.goto(base + '/backup');
    await chooseFile(p, { format: 'wrong' });
    await p.getByRole('alert').waitFor();
    await chooseFile(p, { excess: 'x'.repeat(5 * 1024 * 1024) });
    await p.getByRole('alert').filter({ hasText: /5 MB/ }).waitFor();
    await expectOriginal(p);
  },

  async 'recover-before-opening-lists'(p) {
    await seed(p);
    const good = await exportFile(p);
    await p.evaluate(({ lists, journal, records }) => {
      localStorage.setItem(journal, JSON.stringify({ version: 1, original: records }));
      localStorage.setItem(lists, JSON.stringify({ lists: [] }));
    }, { lists, journal, records: good.records });
    await p.goto(base + '/job-board');
    await visible(p, 'Previous work recovered');
    await click(p, 'Continue');
    await button(p, /QA job/).waitFor();
    await expectOriginal(p);
  },

  async 'restore-and-rollback-failure'(p) {
    await seed(p);
    const candidate = await exportFile(p);
    candidate.records[lists] = null;
    await failWrites(p, history);
    await confirmReplacement(p, candidate);
    await button(p, 'Retry recovery').waitFor();
    assert.ok(await read(p, journal));
    await p.reload();
    await visible(p, 'Previous work recovered');
    await click(p, 'Continue');
    await expectOriginal(p);
  },
};

async function main() {
  const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(checks);
  for (const name of names) assert.ok(Object.hasOwn(checks, name), 'Unknown check ' + name);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}),
  });
  const report = { cases: [], errors: [] };
  try {
    for (const name of names) {
      const p = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
      p.setDefaultTimeout(10000);
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      p.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      try {
        await checks[name](p);
        assert.deepEqual(errors, []);
        report.cases.push({ name, passed: true });
        console.log('PASS ' + name);
      } catch (error) {
        report.cases.push({ name, passed: false, error: error.message });
        console.error('FAIL ' + name + ': ' + error.message);
        process.exitCode = 1;
      } finally {
        report.errors.push(...errors);
        await p.close();
      }
    }
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(out, 'saved-work-checks.json'), JSON.stringify(report, null, 2));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
