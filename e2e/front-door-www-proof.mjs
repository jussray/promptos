import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import worker from '../front-door/worker.mjs';

// Local Worker fixture only: no deployment, account, or payment-provider calls.
const canonical='https://www.promptos.jussco.company';
const browser=await chromium.launch({headless:true});
try {
  for (const viewport of [{width:1440,height:960},{width:390,height:844}]) {
    const context=await browser.newContext({viewport,serviceWorkers:'block'});
    try {
      await context.route(/^https:\/\/(?:www\.)?promptos\.jussco\.company\//,async route=>{
        const request=route.request();
        const response=await worker.fetch(new Request(request.url(),{method:request.method()}));
        await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
      });
      const page=await context.newPage();
      await page.goto('https://promptos.jussco.company/');
      assert.equal(page.url(),canonical+'/');
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),canonical+'/');
      assert.equal(await page.getByRole('heading',{level:1}).innerText(),'Intent in. Governed workflow out.');
      assert.equal(await page.getByRole('link',{name:'Sign in or create a free account'}).getAttribute('href'),'https://tpromptos.foundercontrolroom.org/account');
      await page.getByRole('link',{name:'See a workflow example'}).click();
      assert.equal(new URL(page.url()).hash,'#workflow-example');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      const denied=await page.goto(canonical+'/admin');
      assert.equal(denied.status(),404);
      console.log(`PASS local www routing, product identity, account link, example navigation, mobile fit and private-path denial: ${viewport.width}x${viewport.height}`);
    } finally {await context.close();}
  }
} finally {await browser.close();}
