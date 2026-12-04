// Tier variants share one canonical recipe, never separate cards or authority.
export const PROMPT_TIERS = Object.freeze(['beginner','intermediate','advanced','expert']);
const GUIDANCE = Object.freeze({
  beginner:'Explain unfamiliar terms briefly, guide one step at a time, and include a small example and clear next action.',
  intermediate:'Use a practical structured approach, explain key choices, and include checkpoints and a usable deliverable.',
  advanced:'Compare credible alternatives, explain trade-offs, specify edge cases, and include validation and failure handling.',
  expert:'Use domain-specific precision, explicit assumptions, constraints, acceptance criteria, regression checks, and appropriate evidence.'
});
export function recommendedTier(recipe) {
  if (recipe.workflowLineage?.length || recipe.modes?.includes('redteam') || ['security','compliance'].includes(recipe.riskLens)) return 'expert';
  if (['audit','debug','test','launch'].includes(recipe.stage) || recipe.modes?.includes('root-cause')) return 'advanced';
  if (['plan','research'].includes(recipe.stage)) return 'intermediate';
  return 'beginner';
}
export function markPrompt(recipe, tier = recommendedTier(recipe)) {
  if (!PROMPT_TIERS.includes(tier)) throw new Error('Invalid PromptOS tier: '+tier);
  return Object.freeze({schema:'promptos/prompt-mark@v1',canonicalId:recipe.id,familyId:recipe.familyId,tier,recommendedTier:recommendedTier(recipe),origin:recipe.status === 'curated' ? 'curated' : 'generated',authority:'prompt-only'});
}
export function tierGuidance(tier) {
  if (!PROMPT_TIERS.includes(tier)) throw new Error('Invalid PromptOS tier: '+tier);
  return GUIDANCE[tier];
}
// Exact normalized body collisions are blocked across all curated packs.
// Semantic near-duplicates still require human review.
export function assertUniqueCuratedBodies(recipes) {
  const seen = new Map();
  for (const recipe of recipes) {
    const key = String(recipe.instructions ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
    if (!key) throw new Error('Missing curated instructions: '+recipe.id);
    if (seen.has(key)) throw new Error('Duplicate curated body: '+seen.get(key)+' / '+recipe.id);
    seen.set(key, recipe.id);
  }
}
