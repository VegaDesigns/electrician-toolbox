/**
 * WirIQ Workpad browser regression checks | baseline fcd97d4
 *
 * In the WirIQ repo, run npm run preview:local. In another terminal with
 * that repo as the working directory, run node scripts/check-workpad.cjs.
 * Optional APP_URL overrides the field preview. BROWSER_CHANNEL defaults
 * to msedge on Windows. Use "chromium" for Playwright's bundled browser.
 * Each check launches an isolated context with disposable data. No files,
 * real clipboard, real account, or installed-app data are read or changed.
 * A failure describes expected behavior. Exit code 1 means at least one
 * regression, a browser issue or a setup error. No snapshot approvals.
 */
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = new URL(process.env.APP_URL || 'http://127.0.0.1:8875');
assert.ok(base.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(base.hostname),
  'Use a local HTTP web preview.');
const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium');
const H = 'electrician-toolbox:calc-history:v1';
const P = 'electrician-toolbox:preferences:v1';
const labels = {
  C: 'Clear', B: 'Delete last entry', ft: 'Feet', in: 'Inches', '+': 'Add numbers',
  '-': 'Subtract', '*': 'Multiply', '/': 'Divide', '=': 'Calculate', '.': 'Decimal point',
  fraction: 'Choose fraction', history: 'Open calculation history', settings: 'Open Workpad settings',
};
function row(n, pin = false) {
  return { id: 'test-' + n, expression: n + ' + 1', result: String(n + 1),
    createdAt: 1700000000000 + n * 1000, isFavorite: pin, resultKind: 'number',
    rawValue: n + 1, precision: 16, resultFormat: 'standard' };
}
async function main() {
  const browser = await chromium.launch({ headless: true, ...(channel === 'chromium' ? {} : {channel}) });
  let fails = 0, passes = 0;
  async function check(title, run, seed = {}, { locale = 'en-US', viewport = { width: 390, height: 844 } } = {}) {
    const page = await browser.newPage({ viewport, locale, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(5500);
    try {
      await page.route('**/*', route => new URL(route.request().url()).origin === base.origin
        ? route.continue() : route.abort());
      await page.addInitScript(data => {
        if (sessionStorage.getItem('workpad-check')) return;
        for (const [k,v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
        sessionStorage.setItem('workpad-check','seeded');
      }, seed);
      const button = name => page.getByRole('button', {name, exact: typeof name === 'string'}).first();
      const eq = page.getByRole('textbox', {name: 'Equation', exact: true});
      const history = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), H);
      const settle = () => page.evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 85)))));
      async function tap(...names) {
        for (const k of names) await button(labels[k] || k).tap();
        await settle();
      }
      async function answer() {
        await page.waitForFunction(k => JSON.parse(localStorage.getItem(k) || '[]').length > 0, H);
        return (await history())[0];
      }
      const res = await page.goto(new URL('/workpad',base).href);
      assert.ok(res?.ok(), 'Check APP_URL and run the local preview first');
      await button('8').waitFor();
      await settle();
      await run({page,button,eq,history,tap,answer,settle});
      assert.deepEqual(errors, []);
      passes++;
      console.log('PASS', title);
    } catch (error) {
      fails++;
      console.error('FAIL', title, '\n ', error.message);
    } finally { await page.close(); }
  }
  try {
    await check('Decimal feet are labeled separately and only the active quick format is selected',
      async ({tap,button,page,answer}) => {
        assert.match(await button(labels.settings).innerText(), /Format/);
        await tap('9','0','in','=','settings');
        await page.getByRole('radio',{name:/Decimal feet/}).tap();
        await tap('Done');
        assert.equal((await answer()).result,'7.5 ft');
        assert.match(await button(labels.settings).innerText(), /Decimal feet/);
        assert.equal(await page.locator('[aria-pressed=true]').count(),0);
        await tap('Show result in feet and inches');
        assert.equal((await answer()).result,"7' 6\"");
        assert.equal(await button('Show result in feet and inches').getAttribute('aria-pressed'),'true');
      });
    await check('A pasted minus sign is rejected and a corrected custom fraction can be entered',
      async ({tap,page,answer,history}) => {
        await tap('2','fraction');
        const top = page.getByLabel('Custom fraction numerator');
        await top.fill('-1');
        await page.getByLabel('Custom fraction denominator').fill('8');
        await tap('Add custom fraction');
        assert.match(await page.getByRole('alert').innerText(),/Use digits only/);
        assert.equal((await history()).length,0);
        await top.fill('3');
        await tap('Add custom fraction','in','=');
        assert.equal((await answer()).rawValue,2.375);
      });
    await check('A fresh Spanish browser launches cleanly and uses singular history counts',
      async ({page,button,tap}) => {
        assert.equal(await page.getByRole('heading').first().innerText(),'Calculadora');
        assert.match(await button('Abrir ajustes de la calculadora').innerText(), /Formato/);
        await tap('3','Pulgadas','Calcular','Borrar','4','Pulgadas','Calcular',
          'Abrir historial de cálculos','Guardar cálculo');
        assert.match(await page.getByRole('dialog').innerText(), /1 guardado · 1 reciente/);
      }, {}, {locale: 'es-US', viewport: {width: 320, height: 667}});
    await check('Basic conversions preserve the same raw answer', async ({tap,answer,history}) => {
      await tap('2','ft','+','5','ft','6','in','=');
      const original = await answer();
      assert.equal(original.rawValue,90);
      assert.equal(original.result,"7' 6\"");
      await tap('Show result in inches');
      assert.equal((await answer()).result,'90"');
      assert.equal((await answer()).id,original.id);
      assert.equal((await history()).length,1);
    });
    await check('Precedence and recovery from division by zero', async ({tap,page,answer,history}) => {
      await tap('2','+','3','*','4','=');
      assert.equal((await answer()).result,'14');
      await tap('C','8','/','0','=');
      assert.equal(await page.getByRole('alert').count(),1);
      assert.equal((await history()).length,1);
      await tap('B','4','=');
      assert.equal((await answer()).result,'2');
    });
    await check('Adjacent inch tokens stay rejected', async ({tap,page,history}) => {
      await tap('1','0','in','-','2','in','3','in','=');
      assert.equal((await history()).length,0);
      assert.equal(await page.getByRole('alert').count(),1);
    });
    await check('Implicit inches still work when the second unit was omitted', async ({tap,answer}) => {
      await tap('2','ft','3','=');
      assert.equal((await answer()).rawValue,27);
    });
    await check('W01 Rejected second ft must not be saved as inches', async ({tap,history}) => {
      await tap('2','ft','3','ft','=');
      assert.deepEqual((await history()).map(x => x.expression),[]);
    });
    await check('W02 Re-entering an unchanged chained expression preserves its mark', async ({eq,tap,answer}) => {
      await tap('1','0','fraction','1/16 inch','in','/','6','=','*','3','=');
      const before = await answer();
      assert.equal(before.rawValue,5.03125);
      assert.equal(before.result,'5 1/16"');
      await eq.tap();
      await tap('=');
      const after = await answer();
      assert.equal(after.result,before.result);
      assert.ok(Math.abs(after.rawValue-before.rawValue)<1e-12);
    });
    await check('W03 Decimal and integer forms round to the same 1/16 inch mark', async ({tap,answer}) => {
      await tap('3','.','3','in','/','3','.','2','=');
      const a = await answer();
      await tap('C','3','3','in','/','3','2','=');
      const b = await answer();
      assert.equal(b.result,'1 1/16"');
      assert.equal(a.result,b.result);
    });
    await check('W04 Deleting the only unit resets to plain math', async ({tap,answer,eq}) => {
      await tap('2','ft','B');
      assert.equal(await eq.inputValue(),'');
      await tap('3','.','1','4','=');
      const value = await answer();
      assert.equal(value.result,'3.14');
      assert.equal(value.resultKind,'number');
    });
    const pin = {
      ...row(1,true), expression: '4.3in', result: '4 1/2"', resultKind: 'measure',
      rawValue: 4.3, precision: 2, resultFormat: 'rounded-in',
    };
    await check('W05 Recalled precision survives ignored keys and the next answer uses defaults',
      async ({tap,button,eq,history,answer}) => {
        await tap('history', /^Use calculation 4/);
        for (const key of ['ft','in','B','=','=']) {
          await tap(key);
          assert.equal(await eq.inputValue(), pin.expression, key);
          assert.match(await button('Open Workpad settings').innerText(), /1\/2/, key);
          assert.deepEqual(await history(), [pin], key);
        }
        await tap('C','4','.','3','in','=');
        assert.equal((await answer()).precision,16);
        assert.equal((await answer()).result,'4 5/16"');
        assert.deepEqual((await history())[1],pin);
      }, { [H]: [pin], [P]: {precision:16} });
    await check('W05 Canceling a continuation restores the recalled precision and pin',
      async ({tap,button,eq,history}) => {
        await tap('history', /^Use calculation 4/, '+', 'B', 'B');
        assert.equal(await eq.inputValue(),pin.expression);
        assert.match(await button('Open Workpad settings').innerText(), /1\/2/);
        assert.deepEqual(await history(),[pin]);
      }, { [H]: [pin], [P]: {precision:16} });

    const full = [row(1,true), ...Array.from({length:50},(_,i)=>row(51-i))];
    for (const action of ['Delete calculation 51 + 1','Clear recent calculation history']) {
      await check('W06 Undo at capacity retains the unpinned entry and allows retry after ' + action,
        async ({page,tap,history,button}) => {
          await tap('history', action, 'Remove from saved');
          assert.equal((await history())[0].id,'test-1');
          await tap('Undo');
          const firstAttempt = await history();
          assert.equal(firstAttempt.length,50);
          assert.deepEqual(firstAttempt[0],row(1));
          await page.getByRole('alert').filter({hasText:/Recent is full/i}).waitFor();
          // Pin the newly unpinned item to free one Recent slot and retry the missing row.
          await tap('Save calculation', 'Undo');
          await button('Undo').waitFor({state:'hidden'});
          assert.equal(await page.getByRole('alert').count(),0);
          await page.reload();
          await button('Clear').waitFor();
          const reloaded = await history();
          assert.deepEqual(reloaded.filter(x=>x.isFavorite),[row(1,true)]);
          assert.deepEqual(reloaded.filter(x=>!x.isFavorite),full.slice(1));
        }, { [H]: full });
    }

    await check('W07 Backspacing a continuation must not duplicate history', async ({tap,eq,history}) => {
      await tap('2','+','2','=');
      const original = await history();
      assert.equal(original.length,1);
      await tap('+','B','B');
      assert.equal(await eq.inputValue(),original[0].expression);
      assert.deepEqual(await history(),original);
    });
    await check('W07 Entering the same calculation again creates a distinct record',
      async ({tap,history}) => {
        await tap('2','+','2','=');
        const first = (await history())[0];
        await tap('2','+','2','=');
        const entries = await history();
        assert.equal(entries.length,2);
        assert.deepEqual(entries[1],first);
        assert.notEqual(entries[0].id,first.id);
        assert.equal(entries[0].expression,first.expression);
        assert.equal(entries[0].rawValue,4);
      });
    const legacy = {id:'legacy',expression:'2+3',result:'5',createdAt:1700000000000};
    await check('Legacy history restores an editable equation without inventing a raw result',
      async ({tap,eq,history,button}) => {
        await tap('7','8','history',/2\+3/);
        assert.equal(await eq.inputValue(),legacy.expression);
        assert.equal(await button('Copy answer').count(),0);
        assert.deepEqual(await history(),[legacy]);
        await tap('=');
        const entries = await history();
        assert.equal(entries.length,2);
        assert.equal(entries[0].resultKind,'number');
        assert.equal(entries[0].rawValue,5);
        assert.deepEqual(entries[1],legacy);
      }, { [H]: [legacy] });
    await check('A failed history write retries the raw answer and subsequent saves clear stale warnings',
      async ({page,tap,history,button}) => {
        // Intercept one History write in this disposable page, restoring the
        // original method before throwing so the retry hits real web storage.
        const failOnce = () => page.evaluate(key => {
          const setItem = Storage.prototype.setItem;
          Storage.prototype.setItem = function(k,v) {
            if (this === localStorage && k === key) {
              Storage.prototype.setItem = setItem;
              throw new Error('Simulated history write failure');
            }
            return setItem.call(this,k,v);
          };
        },H);
        await failOnce();
        await tap('1','in','/','3','=');
        await button('Retry saving').waitFor();
        assert.deepEqual(await history(),[pin]);
        await tap('Retry saving');
        await button('Retry saving').waitFor({state:'hidden'});
        assert.equal(await page.getByRole('alert').count(),0);
        const saved = await history();
        assert.equal(saved.length,2);
        assert.deepEqual(saved[1],pin);
        assert.equal(saved[0].rawValue,1/3);
        assert.equal(saved[0].result,'5/16"');
        assert.equal(saved[0].precision,16);

        await failOnce();
        await tap('C','3','+','2','=');
        await button('Retry saving').waitFor();
        await tap('C','3','+','3','=');
        await button('Retry saving').waitFor({state:'hidden'});
        assert.equal((await history())[0].rawValue,6);
        assert.equal(await page.getByRole('alert').count(),0);
        await tap('history');
        await button('Close calculation history').waitFor();
        assert.equal(await page.getByRole('alert').count(),0);
      }, { [H]: [pin] });
  } finally { await browser.close(); }
  console.log(passes + ' passed, ' + fails + ' failed.');
  if (fails) process.exitCode = 1;
}
main().catch(e => {console.error(e); process.exitCode = 1;});
