import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const browser=await chromium.launch({headless:true});
try{
  for(const viewport of [{width:1440,height:960},{width:390,height:844}]){
    const page=await browser.newPage({viewport});
    const errors=[],network=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{if(/^https?:/.test(request.url()))network.push(request.url());});
    await page.goto(pathToFileURL(path.resolve('_guest_site/index.html')).href);
    assert.equal(await page.locator('#beginnerLibrary details').count(),5);
    assert.equal(await page.locator('form,input,textarea,select,button,script,#guestPromptCompile,#guestPromptOutput,#guestCopy').count(),0);
    assert.match(await page.locator('header').textContent(),/Sign in or create a free account/);
    assert.match(await page.locator('#accountRequired').textContent(),/Account access is not available/);
    assert.equal(await page.locator('#appShell,#billingCheckout,#saveCustom,#importBtn').count(),0);
    assert.deepEqual(network,[]);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Isolated guest candidate desktop/mobile: five read-only examples, account requirement, no anonymous compilation or network requests.');
}finally{await browser.close();}
