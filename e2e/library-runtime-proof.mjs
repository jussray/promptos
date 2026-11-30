import assert from 'node:assert/strict';
const base='http://127.0.0.1:8793/fixture-library';
const a='fixture-a',b='fixture-b';
const owner=t=>'https://accounts.google.com#runtime-'+t;
const record={id:'c_runtime_fixture',title:'Restart fixture',sub:'',cat:'coding',platforms:['chatgpt'],body:'Synthetic prompt only',ts:1,emoji:'✨'};
const request=(token,method='GET',data)=>fetch(base,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
const expected=(token,revision,prompts)=>({subject:owner(token),revision,prompts});
let ready=false;
for(let i=0;i<60;i++){
  try{const response=await request(null);assert.equal(response.status,401);ready=true;break;}
  catch(error){if(error instanceof assert.AssertionError)throw error;await new Promise(resolve=>setTimeout(resolve,1000));}
}
assert(ready,'local workerd did not start');
async function read(token){const response=await request(token);assert.equal(response.status,200);return response.json();}
const phase=process.argv[2];
if(phase==='seed'){
  assert.deepEqual(await read(a),expected(a,0,[]));
  assert.deepEqual(await read(b),expected(b,0,[]));
  const writes=await Promise.all([request(a,'POST',{revision:0,prompts:[record]}),request(a,'POST',{revision:0,prompts:[{...record,title:'Competing fixture'}]})]);
  assert.deepEqual(writes.map(response=>response.status).sort(),[200,409]);
  const stored=await read(a);
  assert.equal(stored.revision,1);
  assert.equal(stored.prompts.length,1);
  assert.equal(stored.prompts[0].id,record.id);
  assert.deepEqual(await read(b),expected(b,0,[]));
  const next=await request(a,'POST',{revision:1,prompts:[record]});
  assert.equal(next.status,200);
  assert.deepEqual(await next.json(),expected(a,2,[record]));
}else if(phase==='restart'){
  assert.deepEqual(await read(a),expected(a,2,[record]),'SQLite data must survive process restart');
  assert.deepEqual(await read(b),expected(b,0,[]));
  assert.equal((await request(a,'POST',{revision:1,prompts:[]})).status,409);
  assert.deepEqual(await read(a),expected(a,2,[record]));
  assert.equal((await request(b,'POST',{revision:0,prompts:[{...record,body:'API_KEY=real-value'}]})).status,400);
  assert.deepEqual(await read(b),expected(b,0,[]));
}else throw Error('Specify seed or restart');
console.log(JSON.stringify({phase,localRuntime:true,syntheticData:true,passed:true,productionVerified:false}));
