// Two cards per business (optional): the main card for smaller orders and a "big order" card.
// Mirrors server/src/shared/program.js.

export const hasBigCard = (program) => !!program?.bigCard?.enabled;
export const TIERS = (program) => (hasBigCard(program) ? ['main', 'big'] : ['main']);

/** Card settings for one tier, in the same shape as the main program, so LoyaltyCard can draw it. */
export function tierProgram(program, tier) {
  if (tier !== 'big' || !hasBigCard(program)) return program;
  const b = program.bigCard;
  return { ...program, name: b.name, stampsRequired: b.stampsRequired, reward: b.reward, rewardDetails: b.rewardDetails };
}

/** Stamps a membership has on one tier's card. */
export const tierStamps = (m, tier) => (tier === 'big' ? m?.bigStamps || 0 : m?.stamps || 0);

/** "Orders under €20" / "Orders of €20 or more" */
export const tierRule = (t, program, tier) =>
  t(tier === 'big' ? 'tiers.bigRule' : 'tiers.mainRule', { amount: `€${program.bigCard?.minAmount ?? 20}` });
