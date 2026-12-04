export async function teaserIntelligence(env) {
  if (!env.PROMPTOS_TEASER_INTELLIGENCE) return {status:503,body:{error:"teaser intelligence not configured"}};
  try {
    const query = await env.PROMPTOS_TEASER_INTELLIGENCE.prepare("SELECT prompt_id, variant, event_type, COUNT(*) AS samples, CASE WHEN event_type='test' THEN AVG(rating) END AS average_rating, CASE WHEN event_type='test' THEN SUM(CASE WHEN outcome='success' THEN 1 ELSE 0 END) END AS successes FROM teaser_events WHERE event_day >= date('now','-29 days') AND event_day <= date('now') GROUP BY prompt_id, variant, event_type HAVING COUNT(*) >= 5 ORDER BY prompt_id,variant,event_type").all();
    if(query.success===false || !Array.isArray(query.results)) throw Error("invalid result");
    const rows=query.results.filter(r=>Number.isInteger(r.samples)&&r.samples>=5&&(/^jp-(00[1-9]|0[1-7][0-9]|08[0-4])$/.test(r.prompt_id)||r.prompt_id==="none")&&["original","remix","none"].includes(r.variant)&&["view","copy","remix","test","upgrade"].includes(r.event_type)).map(r=>({prompt_id:r.prompt_id,variant:r.variant,event_type:r.event_type,samples:r.samples,average_rating:r.event_type==="test"&&typeof r.average_rating==="number"&&r.average_rating>=1&&r.average_rating<=5?r.average_rating:null,successes:r.event_type==="test"&&Number.isInteger(r.successes)&&r.successes>=0&&r.successes<=r.samples?r.successes:null}));
    return {status:200,body:{schema:"promptos/teaser-intelligence@v1",source:"jpromptos",window_days:30,minimum_cell_size:5,evidence:"self-reported and client events; not verified executions",authority:"none",rows}};
  } catch {return {status:503,body:{error:"teaser intelligence unavailable"}};}
}
