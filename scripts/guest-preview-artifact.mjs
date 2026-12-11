// Generate the public-only guest preview from the canonical beginner library.
// Never copy the full application HTML or its script graph into this artifact.
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BEGINNER_IDS=['Understand a topic','Plan a project','Improve my writing','Learn from feedback','Write a clear message'];
export function renderGuestPreview(source){
  const match=source.match(/<section id="beginnerLibrary"[^>]*>([\s\S]*?)<\/section>/);
  if(!match) throw new Error('Missing canonical beginner library');
  const body=match[1];
  const rows=[...body.matchAll(/<details><summary>([^<]+)<\/summary><p>([^<]+)<\/p><\/details>/g)];
  if(rows.length!==5||(body.match(/<details\b/g)||[]).length!==5||
     rows.some((row,i)=>row[1]!==BEGINNER_IDS[i]||!row[2].trim())){
    throw new Error('Beginner library must contain exactly five canonical plain-text templates');
  }
  const details=rows.map(row=>'<details><summary>'+escapeHtml(row[1])+'</summary><p>'+escapeHtml(row[2])+'</p></details>').join('\n');
  return '<!DOCTYPE html>\n<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; style-src \'unsafe-inline\'; form-action \'none\'; base-uri \'none\'"><title>PromptOS — Beginner preview</title><style>\n'+
  '*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 85% 0%,#18285c,transparent 45%),#071122;color:#edf7fc;font:16px/1.55 system-ui,sans-serif}main{max-width:740px;margin:auto;padding:clamp(22px,5vw,56px)}header{margin-bottom:28px}.brand{color:#38eaa0;font:700 13px monospace;letter-spacing:.12em}h1{font-size:clamp(32px,6vw,54px);line-height:1.08;margin:14px 0}h2{font-size:22px}p{color:#bbc9db}section{border:1px solid #30475c;background:#101c30;border-radius:18px;padding:20px;margin:16px 0}details{padding:12px 0;border-bottom:1px solid #30475c}summary{cursor:pointer;font-weight:600}form{display:grid;gap:10px;margin-top:24px}textarea,select,button{font:inherit;border-radius:9px;padding:11px;border:1px solid #43617c;background:#071122;color:#edf7fc;width:100%}button{background:#38eaa0;color:#03140d;font-weight:700;cursor:pointer}button:disabled{opacity:.5;cursor:default}pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;background:#071122;border-radius:9px}small{color:#bbc9db}a{color:#38eaa0}</style></head><body><main><header><div class="brand">PromptOS · Beginner preview</div><h1>Turn a thought into something you can use.</h1><p>Explore five beginner prompt examples. Sign in or create a free account in PromptOS to compile a beginner prompt. Advanced recipes, workflows and personal libraries are subscriber features.</p></header><section id="beginnerLibrary" aria-label="Free beginner prompt library"><h2>Five beginner prompts</h2>'+details+
  '<p id="accountRequired">Account access is not available in this preview.</p></section><section><h2>Subscriber workspace</h2><p>Subscription access is not available in this preview. No payment or personal information is collected here.</p></section></main></body></html>\n';
}
