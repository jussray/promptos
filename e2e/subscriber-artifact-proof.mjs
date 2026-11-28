import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {installBillingFixture,signInFixture} from './workspace-entry.mjs';

const browser=await chromium.launch({headless:true});
try{
  for(const viewport of [{width:1440,height:960},{width:390,height:844}]){
    const page=await browser.newPage({viewport});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>requests.push(r.url()));
    const state={paid:false,durable:true,remoteCatalog:true,library:new Map()};
    await page.goto(process.env.PROMPTOS_SUBSCRIBER_BASE_URL||'http://127.0.0.1:4175');
    await installBillingFixture(page,state);
    assert(await page.locator('#appShell').isHidden());
    assert.equal(requests.filter(u=>u.includes('/prompts/catalog')).length,0);
    await signInFixture(page);
    await page.waitForFunction(()=>document.querySelector('#billingStatus')?.textContent.includes('Verified free'));
    assert(await page.locator('#appShell').isHidden());
    assert.equal(requests.filter(u=>u.includes('/prompts/catalog')).length,0);
    state.paid=true;
    await page.locator('#billingRecheck').click();
    await page.locator('#subscriberRecipes button').first().waitFor();
    await page.locator('#subscriberRecipes button').first().click();
    await page.locator('#subscriberInputs textarea').first().fill('Fixture goal');
    await page.locator('#subscriberCompile').click();
    await page.waitForFunction(()=>document.querySelector('#subscriberOutput')?.textContent==='Compiled: Fixture goal');
    await page.locator('#subscriberSave').click();
    await page.waitForFunction(()=>document.querySelector('#subscriberLibrary').textContent.includes('Fixture recipe'));
    await page.locator('#subscriberBuilderTask').fill('Build fixture');
    await page.locator('#subscriberBuilder').locator('button[type=submit]').click();
    await page.waitForFunction(()=>document.querySelector('#subscriberOutput')?.textContent==='Builder: Build fixture');
    await page.locator('#subscriberFreestyleAsk').fill('Plan fixture');
    await page.locator('#subscriberFreestyle').locator('button[type=submit]').click();
    await page.waitForFunction(()=>document.querySelector('#subscriberOutput')?.textContent==='Freestyle: Plan fixture');
    const saved={id:'c_import_fixture',title:'Imported fixture',sub:'',cat:'custom',platforms:['chatgpt'],body:'Imported body',ts:1,emoji:'✨'};
    await page.locator('#subscriberImport').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({custom:[saved]}))});
    await page.waitForFunction(()=>document.querySelector('#subscriberLibrary').textContent.includes('Imported fixture'));
    const download=page.waitForEvent('download');
    await page.locator('#subscriberExport').click();
    const file=await download;
    assert.match(file.suggestedFilename(),/promptos.*json/);
    await page.reload({waitUntil:'domcontentloaded'});
    await signInFixture(page);
    await page.waitForFunction(()=>document.querySelector('#subscriberLibrary').textContent.includes('Fixture recipe'));
    state.paid=false;
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.locator('#appShell').waitFor({state:'hidden'});
    assert.equal(await page.locator('#subscriberRecipes button').count(),0);
    assert.equal(await page.locator('#subscriberLibrary').textContent(),'');
    assert.equal(await page.locator('#subscriberOutput').textContent(),'');
    assert.equal(await page.locator('#subscriberBuilderTask').inputValue(),'');
    assert.equal(await page.locator('#subscriberFreestyleAsk').inputValue(),'');
    assert(!requests.some(u=>/catalog-runtime|p0[5-9]-|p10-|parts\/app\.js/.test(u)));
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Isolated subscriber candidate: mocked entitlement, remote recipe compile, save/reload and revocation passed.');
}finally{await browser.close();}
