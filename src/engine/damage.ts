import type { CombatRules } from "@/domain/types";

/**
 * Damage of one effect before crit:
 *   subtractive: max(1, attack × multiplier − defense)
 *   ratio:       max(1, attack × multiplier × K / (K + defense))
 * A crit multiplies the summed result of an action by critMultiplier.
 */
export function effectDamage(rules: CombatRules, attack: number, multiplier: number, defense: number): number {
  const raw = attack * multiplier;
  if (rules.damageFormula === "subtractive") return Math.max(1, raw - defense);
  const k = rules.ratioK;
  return Math.max(1, (raw * k) / (k + defense));
}
