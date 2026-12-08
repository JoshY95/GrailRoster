const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const index = require('../data/catalogue-index.json');

(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844}});
    const page = await context.newPage();
    await page.route('**/rest/v1/**', route => route.abort());
    await page.goto(process.env.GRAILROSTER_BASE_URL || 'http://127.0.0.1:8767');
    await page.locator('#allSets .set-card').first().waitFor({state:'attached'});
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true}));
    });
    const before = await page.evaluate(() => {
      const card = state.catalogue.cards.find(c => c.id === '2025-TNWWE-BASE-1');
      state.collection[card.id] = {status:'owned',quantity:1,updatedAt:new Date().toISOString()};
      saveCollection();
      return {id:card.id,count:state.catalogue.cards.length};
    });
    assert.equal(before.count,index.cardCount);
    await context.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#allSets .set-card').first().waitFor({state:'attached'});
    const after = await page.evaluate(id => ({count:state.catalogue.cards.length,owned:state.collection[id]?.status,
      sets:state.catalogue.sets.map(s=>s.id)}),before.id);
    assert.equal(after.count,index.cardCount);
    assert.equal(after.owned,'owned');
    assert.deepEqual([...after.sets].sort(),index.sets.map(s=>s.id).sort());
    const royalty = '2026-topps-royalty-wwe';
    await page.locator(`#dashboardSets [data-set-id="${royalty}"]`).click();
    const numbering = page.locator('#setContext .royalty-numbering');
    await numbering.locator('summary').click();
    assert.match(await numbering.innerText(), /Base \/99, Red \/75, Purple \/50, Blue \/25, Gold \/10, Green \/5, Platinum 1\/1/);
    assert.match(await numbering.innerText(), /not guarantee every card/);
    assert.match(await numbering.innerText(), /Liquid Gold 1\/1.*not verified/);
    assert.equal(await numbering.locator('li').count(), 35);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Royalty numbering fits mobile');
    await page.locator('#cardList [data-open-card="2026-TRWWE-BC-1"]').first().click();
    assert.match(await page.locator('#cardDialog .royalty-card-numbering').innerText(), /for this subset/);
    await page.keyboard.press('Escape');
    await page.locator('#globalSearch').fill('AFA-JC');
    await page.locator('#cardList [data-open-card="2026-TRWWE-AFA-AFA-JC"]').first().click();
    assert.match(await page.locator('#cardDialog .royalty-card-numbering').innerText(), /Topps lists a 1\/1 for this card/);
    await page.keyboard.press('Escape');
    await page.locator('#globalSearch').fill('AFA-CR');
    await page.locator('#cardList [data-open-card="2026-TRWWE-AFA-AFA-CR"]').first().click();
    assert.equal(await page.locator('#cardDialog .royalty-card-numbering').count(), 0);
    await page.keyboard.press('Escape');
    await page.locator('#setFilter').selectOption('2025-topps-now-wwe');
    assert.equal(await numbering.count(), 0);
    console.log('PASS: offline split catalogue and ownership; mobile Royalty numbering, scoped and unverified cards.');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
