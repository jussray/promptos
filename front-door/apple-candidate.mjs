import base from './worker.mjs';
import {handleAppleBrowserRequest} from '../cloudflare-worker/apple-auth/browser.mjs';
export default {async fetch(request,env){return await handleAppleBrowserRequest(request,env)||base.fetch(request,env);}};
