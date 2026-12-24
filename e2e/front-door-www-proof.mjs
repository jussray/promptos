import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright';
import worker from '../front-door/worker.mjs';

// Loopback-only fixture: Chromium follows real HTTP redirects. The adapter
// asserts the Worker's complete external destination before mapping it to loopback.
const canonical = 'https://promptos.jussco.company';
const alias = 'https://www.promptos.jussco.company';
async function listen(publicOrigin, canonicalFixture) {
  const server = createServer(async (request, response) => {
    try {
      assert.match(request.url, /^\/(?!\/)/);
      const result = await worker.fetch(new Request(publicOrigin + request.url, { method: request.method }));
      const headers = Object.fromEntries(result.headers);
      if (headers.location) {
        assert.equal(result.status, 308);
        assert.equal(headers.location, canonical + request.url);
        assert.ok(canonicalFixture);
        headers.location = canonicalFixture + request.url;
      }
      response.writeHead(result.status, headers);
      response.end(await result.text());
    } catch (error) {
      console.error(error);
      response.writeHead(500);
      response.end();
    }
  });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  return { server, origin: 'http://127.0.0.1:' + server.address().port };
}

const current = await listen(canonical);
let legacy, browser;
try {
  legacy = await listen(alias, current.origin);
  browser = await chromium.launch({
    headless: true,
    ...(process.env.FRONT_DOOR_CHROMIUM_PATH ? { executablePath: process.env.FRONT_DOOR_CHROMIUM_PATH } : {})
  });
  for (const viewport of [{width:1440,height:960},{width:390,height:844}]) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      const final = await page.goto(legacy.origin + '/?from=alias');
      assert.equal(final.status(), 200);
      assert.equal(page.url(), current.origin + '/?from=alias');
      assert.equal(final.request().redirectedFrom().url(), legacy.origin + '/?from=alias');
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), canonical + '/');
      assert.equal((await page.getByRole('heading',{level:1}).innerText()).replace(/\s+/g,' ').trim(),'PromptOS');
      assert.equal(await page.getByRole('link',{name:'Sign up or log in'}).getAttribute('href'),'https://promptos.jussco.chatgpt.site/');
      assert.equal(await page.locator('#capabilities article').count(),4);
      for(const name of ['Create','Organize','Automate','Discover']) assert.equal(await page.getByRole('heading',{name,exact:true}).count(),1);
      assert.equal(await page.getByRole('region',{name:'Workspace entry'}).getByRole('link',{name:'Open workspace'}).getAttribute('href'),'https://promptos.jussco.chatgpt.site/');
      assert.equal(await page.locator('form,input,textarea').count(),0);
      assert.match(await page.locator('.hero').evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/data:image\/jpeg;base64,/);

      await page.getByRole('link',{name:'See a workflow example'}).click();
      assert.equal(new URL(page.url()).hash,'#workflow-example');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      for (const origin of [current.origin, legacy.origin]) {
        assert.equal((await page.goto(origin + '/admin')).status(),404);
        assert.equal(page.url(), origin + '/admin');
      }
      console.log(`PASS local www redirect, product identity, account link, example navigation, layout and private-path refusal: ${viewport.width}x${viewport.height}`);
    } finally { await context.close(); }
  }
} finally {
  await browser?.close();
  for (const fixture of [legacy, current]) fixture?.server.close();
}
