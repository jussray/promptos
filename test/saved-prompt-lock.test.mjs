import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Source-level guard: parts/app.js is a browser IIFE, so these assertions pin the lock
// structure. Behavioral proof lives in the Playwright check on the exact head.
const src = readFileSync(new URL("../parts/app.js", import.meta.url), "utf8");

function fnBody(name) {
  const start = src.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} must exist`);
  const end = src.indexOf("\n}\n", start);
  assert.notEqual(end, -1, `${name} must close`);
  return src.slice(start, end + 3);
}

test("saved custom prompts are locked by default", () => {
  assert.match(src, /var CUSTOM_PROMPTS_UNLOCKED = false;/);
});

test("saveCustomPrompt requires server admission before unlocking and writing", () => {
  const body = fnBody("saveCustomPrompt");
  const gate = body.indexOf("window.PromptOSBilling.admit()");
  const unlock = body.indexOf("CUSTOM_PROMPTS_UNLOCKED = true");
  const push = body.indexOf("STATE.custom.push(");
  assert.ok(gate >= 0 && unlock > gate && push > unlock, "server admission must precede unlock and write");
  assert.match(body, /return false;/);
  assert.match(body, /return true;/);
});

test("importState gates custom prompts and only unlocks after admission", () => {
  const body = fnBody("importState");
  assert.match(body, /window\.PromptOSBilling\.admit\(\)/);
  assert.match(body, /if \(CUSTOM_PROMPTS_UNLOCKED && incoming\.length\)/);
});

test("renderCustomList shows a locked placeholder instead of an empty list", () => {
  const body = fnBody("renderCustomList");
  assert.match(body, /if \(!CUSTOM_PROMPTS_UNLOCKED\)/);
  assert.match(body, /locked/i);
});

test("all three save call sites await server admission", () => {
  const total = (src.match(/saveCustomPrompt\(/g) || []).length;
  assert.equal(total, 4, "one definition plus exactly three call sites");
  const awaits = (src.match(/if \(await saveCustomPrompt\(/g) || []).length;
  assert.equal(awaits, 3, "every save must await the server decision");
});

test("personal prompt state is inaccessible through library and export while locked", () => {
  assert.match(fnBody("allPrompts"), /CUSTOM_PROMPTS_UNLOCKED\s*\?\s*STATE\.custom\s*:\s*\[\]/);
  assert.match(fnBody("serializeState"), /CUSTOM_PROMPTS_UNLOCKED\s*\?\s*STATE\.custom\s*:\s*\[\]/);
});

test("identity transitions lock personal data, invalidate in-flight writes and repaint all surfaces", () => {
  const body = fnBody("lockPersonalSession");
  assert.match(body, /CUSTOM_PROMPTS_UNLOCKED = false/);
  assert.match(body, /personalSessionGeneration\+\+/);
  assert.match(body, /renderAll\(\)/);
  assert.match(src, /\['promptos:authed', 'promptos:guest', 'promptos:signedout'\]/);
  assert.match(fnBody("saveCustomPrompt"), /generation !== personalSessionGeneration/);
  assert.match(fnBody("importState"), /generation !== personalSessionGeneration/);
});

test("workspace stays locked until the server confirms paid admission", () => {
  const auth = readFileSync(new URL("../parts/auth.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /data-continue-as-guest/);
  assert.match(html, /id="appShell"[^>]*inert/);
  assert.match(auth, /async function refreshWorkspace\(/);
  assert.match(auth, /await window\.PromptOSBilling\.accessStatus\(\)/);
  assert.match(auth, /access !== 'paid'/);
  assert.match(auth, /access === 'free'/);
  assert.match(html, /id="beginnerLibrary"[^>]*hidden/);
  assert.match(auth, /credential !== verifiedIdToken/);
  assert.match(auth, /window\.addEventListener\('focus', refreshWorkspace\)/);
  assert.doesNotMatch(auth, /function bootAsGuest\(/);
  assert.ok(html.indexOf('id="billingUpgrade"') < html.indexOf('id="appShell"'), "checkout must be reachable outside locked workspace");
});

test("all JSON imports require fresh paid admission, including empty and preferences-only imports", async () => {
  for (const json of ['{"custom":[]}', '{"theme":"light"}', '{"stars":{"a":true}}', '{"custom":[{"id":"c_1"}]}']) {
    const state = {custom:[{id:"existing"}], stars:{}, theme:"dark"};
    let calls = 0, renders = 0;
    const context = {STATE:state, CUSTOM_PROMPTS_UNLOCKED:true, personalSessionGeneration:0,
      window:{PromptOSBilling:{admit:async()=>{calls++;return false;}}},
      selectPersonalSubject:()=>{throw new Error("denied import selected subject");},
      toast:()=>{}, renderAll:()=>{renders++;}, applyTheme:()=>{}};
    const invoke = runInNewContext("(" + "async " + fnBody("importState").trim() + ")",context);
    await invoke(json);
    assert.equal(calls,1);
    assert.equal(renders,0);
    assert.equal(state.theme,"dark");
    assert.equal(state.custom[0].id,"existing");
    assert.deepEqual(state.stars,{});
  }
});

test("empty imports do not unlock, confirm, render or write the personal library", async () => {
  const stateSource = readFileSync(new URL("../parts/state.js", import.meta.url), "utf8");
  for (const durable of [false,true]) for (const json of ["{}",'{"custom":[]}']) {
    const notes=[];
    const context={module:{exports:{}}, personalSessionGeneration:0, CUSTOM_PROMPTS_UNLOCKED:false,
      STATE:{custom:[{id:"old"}],stars:{},theme:"dark"}, window:{PromptOSBilling:{admit:async()=>"tester"}},
      durableLibraryEnabled:()=>durable, durableLibraryTransaction:()=>assert.fail("no durable write"),
      selectPersonalSubject:()=>assert.fail("no subject switch"), confirm:()=>assert.fail("no confirmation"),
      toast:s=>notes.push(s), renderAll:()=>assert.fail("no render")};
    runInNewContext(stateSource,context);
    context.PromptState=context.module.exports;
    const invoke=runInNewContext("("+"async "+fnBody("importState").trim()+")",context);
    assert.equal(await invoke(json),false);
    assert.match(notes.at(-1),/No (personal prompts|state changes) to import/);
    assert.equal(context.CUSTOM_PROMPTS_UNLOCKED,false);
    assert.equal(context.STATE.custom[0].id,"old");
  }
  assert.equal(JSON.parse(createRequire(import.meta.url)("../parts/state.js").serializeState({custom:[],stars:{},theme:"dark"})).custom.length,0);
});

test("membership status does not claim that all workspace features are available", async () => {
  const billing = readFileSync(new URL("../parts/billing.js", import.meta.url), "utf8");
  for (const [paid, expectedMode, expectedCopy] of [
    [true, "paid", "Paid membership verified."],
    [false, "free", "Free account verified. You can use the beginner library."],
    [null, null, "Account access could not be verified. Check your sign-in and try again."]
  ]) {
    const status = {};
    const window = {PromptOSAuth:{getIdToken: () => "synthetic-credential"}, addEventListener() {}};
    const document = {
      querySelector: selector => selector.includes("billing-api") ? {content:"https://billing.example.invalid"} : null,
      getElementById: id => id === "billingStatus" ? status : null,
      addEventListener() {}
    };
    runInNewContext(billing, {window, document, URL, fetch: async () => ({ok: true, json: async () => ({paid})})});
    assert.equal(await window.PromptOSBilling.accessStatus(), expectedMode);
    assert.equal(status.textContent, expectedCopy);
  }
});
