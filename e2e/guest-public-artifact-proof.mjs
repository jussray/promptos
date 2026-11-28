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
    assert.equal(await page.locator('#guestPromptTemplate option').count(),5);
    for(let i=0;i<5;i++){
      await page.locator('#guestPromptTemplate').selectOption(String(i));
      await page.locator('#guestPromptContext').fill('Guest example '+i);
      await page.locator('#guestPromptCompile').click();
      assert.match(await page.locator('#guestPromptOutput').textContent(),new RegExp('Guest example '+i));
    }
    assert.equal(await page.locator('#guestCopy').isEnabled(),true);
    assert.equal(await page.locator('#appShell,#billingCheckout,#saveCustom,#importBtn').count(),0);
    assert.deepEqual(network,[]);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Isolated guest candidate desktop/mobile: five templates, compile, no premium DOM or network requests.');
}finally{await browser.close();}
