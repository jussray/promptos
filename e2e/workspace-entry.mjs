// Test-only provider fixture. Never run this against a deployed origin.
export async function installBillingFixture(page, state = {paid:true}) {
  const origin = new URL(page.url()).origin;
  if (!['127.0.0.1','localhost'].includes(new URL(origin).hostname)) throw new Error('Local mock only');
  await page.route('https://billing.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const headers = {'Access-Control-Allow-Origin': '*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'};
    if (route.request().method() === 'OPTIONS') return route.fulfill({status:204,headers});
    if (!route.request().headers().authorization) return route.fulfill({status:401,headers,body:'{}'});
    const offer = {billingMode:'test',firstInvoiceAmountMinor:100,renewalAmountMinor:999,currency:'usd',interval:'month',termsUrl:'https://merchant.example/terms'};
    const allowed = state.paid && state.admit !== false;
    const encoded=route.request().headers().authorization.split(' ')[1]?.split('.')[1];
    const subject='https://accounts.google.com#'+JSON.parse(Buffer.from(encoded,'base64url').toString()).sub;
    if(state.remoteCatalog&&(path==='/prompts/quick'||path==='/prompts/quick/open')){
      const finish=(status,body)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
      if(!allowed)return finish(402,{error:'paid account required'});
      if(path==='/prompts/quick')return finish(200,{version:'fixture',total:1,offset:0,limit:24,recipes:[{id:'quick:160',title:'Quick fixture',description:'Quick fixture',pack:'general',platforms:['chatgpt','claude']}]});
      const data=route.request().postDataJSON();
      return finish(200,{title:'Quick fixture',versions:{[data.platform]:'Quick '+data.platform}});
    }
    if(state.remoteCatalog && (path==='/prompts/builder'||path==='/prompts/freestyle')){
      if(!allowed)return route.fulfill({status:402,headers,contentType:'application/json',body:'{}'});
      const input=route.request().postDataJSON();
      const body=path==='/prompts/builder'?{title:input.task,sub:'Builder',cat:input.pack,platforms:[input.platform],versions:{[input.platform]:'Builder: '+input.task}}:{title:input.ask,sub:'Freestyle',cat:'plan',platforms:input.platforms,versions:Object.fromEntries(input.platforms.map(p=>[p,'Freestyle: '+input.ask]))};
      return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
    }
    if(state.remoteCatalog && (path==='/prompts/catalog'||path==='/prompts/compile')){
      const finish=(status,body)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
      if(!allowed)return finish(402,{error:'paid account required'});
      if(path==='/prompts/catalog')return finish(200,{version:'fixture-v1',total:1,offset:0,limit:24,recipes:[{id:'fixture-recipe',title:'Fixture recipe',description:'Fixture description',pack:'general',platform:'chatgpt',inputs:['goal']}]});
      const input=route.request().postDataJSON();
      return finish(200,{ok:true,readyToCopy:true,preview:'Compiled: '+input.inputs.goal,provenance:{recipeId:input.recipeId}});
    }
    if(path==='/prompts/memory'&&state.memory){
      const finish=(status,body)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
      if(!allowed)return finish(402,{error:'paid account required'});
      if(!state.durable||state.memoryOutage)return finish(503,{error:'account storage unavailable'});
      const row=state.memory.get(subject)||{revision:0,prompts:[]};
      if(route.request().method()==='GET')return finish(200,row);
      const input=route.request().postDataJSON();
      if(input.revision!==row.revision)return finish(409,{error:'memory revision conflict'});
      let prompts=row.prompts.slice();
      if(input.action==='record'){
        const now=new Date().toISOString();
        prompts.push({...input.prompt,id:'pm_'+crypto.randomUUID(),ownerScope:subject,laneId:'general',northStar:{metric:'founder_intent_outcome'},route:{recommendedExecutors:['chief'],channel:null,executionAuthority:'advisory-only',publicationRequiresApproval:true},status:'generated',libraryVisibility:'revision',outcomes:[],createdAt:now,updatedAt:now});
      }else if(input.action==='outcome'){
        const index=prompts.findIndex(p=>p.id===input.promptId);
        if(index<0)return finish(404,{error:'not found'});
        const p=prompts[index];prompts[index]={...p,status:input.outcome.founderIntentSatisfied===false?'revision_required':'outcome_pending',outcomes:p.outcomes.concat({...input.outcome,provenance:'user-reported',at:new Date().toISOString()})};
      }else return finish(400,{error:'invalid action'});
      const next={revision:row.revision+1,prompts};state.memory.set(subject,next);return finish(200,next);
    }
    if(path==='/prompts/library'){
      const finish=(status,body)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
      if(!allowed) return finish(402,{error:'paid account required'});
      if(!state.durable||state.libraryOutage) return finish(503,{error:'storage unavailable'});
      const row=state.library.get(subject)||{revision:0,prompts:[]};
      if(route.request().method()==='GET') return finish(200,row);
      const input=route.request().postDataJSON();
      if(input.revision!==row.revision) return finish(409,{error:'conflict'});
      const next={revision:row.revision+1,prompts:input.prompts};
      state.library.set(subject,next);
      return finish(200,next);
    }
    const body = path === '/billing/entitlement' ? {paid:state.paid === true} :
      path === '/billing/offer' ? {offer} :
      path === '/billing/checkout' ? {...offer,url:'https://checkout.stripe.com/c/test_fixture'} :
      allowed ? {admitted:true,subject} : {error:'paid account required'};
    return route.fulfill({status:path === '/prompts/admit' && !allowed ? 402 : 200,headers,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.route(origin+'/**', async route => {
    if (!route.request().isNavigationRequest()) return route.continue();
    const response = await route.fetch();
    let body = (await response.text()).replace('<meta name="promptos-billing-api" content="">','<meta name="promptos-billing-api" content="https://billing.test">');
    if(state.durable) body=body.replace('<meta name="promptos-durable-library" content="disabled">','<meta name="promptos-durable-library" content="enabled">');
    return route.fulfill({response,body});
  });
  await page.reload({waitUntil:'domcontentloaded'});
}
export async function signInFixture(page, subject='test-owner') {
  await page.evaluate(subject => {
    const payload = btoa(JSON.stringify({sub:subject,name:'Test Account',email:'fixture@example.invalid'})).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
    window.__promptosGsiCallback({credential:'mock.'+payload+'.signature'});
  }, subject);
}
// Compatibility name for prior browser proofs; this is a paid fixture, not guest admission.
export async function enterGuestWorkspace(page) {
  await installBillingFixture(page);
  await page.locator('#welcomeScreen').waitFor({state:'visible'});
  await page.locator('[data-start-onboarding]').click();
  await signInFixture(page);
  await page.locator('#appShell').waitFor({state:'visible'});
}
