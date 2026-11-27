import { effectDamage } from "./damage";
import { mulberry32 } from "./prng";
import type { BattleEvent, BattleResult, BattleSetup, EngineCombatant } from "./types";

/**
 * Event-driven battle simulation. Rules (also in docs/COMBAT_ENGINE.md):
 *
 * 1. Time is integer milliseconds. Each combatant acts every attackIntervalMs;
 *    the first action happens at t = attackIntervalMs.
 * 2. On each action, the first skill in priority order whose cooldown is ready
 *    replaces the basic attack; its cooldown restarts at that moment. Otherwise a
 *    basic attack (multiplier 1, can crit) is used.
 * 3. Target: the first living enemy (in team order) at the start of the tick.
 * 4. Every action draws exactly one random number for its crit roll (even when
 *    it cannot crit), so the stream stays aligned. crit = canCrit && r < critChance.
 * 5. All actions scheduled at the same millisecond form one tick. They are
 *    computed in a fixed order (team 0 before team 1, then by member index) and
 *    their damage is applied together at the end of the tick. A combatant that
 *    dies in a tick still lands its action in that tick. So the processing order
 *    only decides which random number each action gets — never who survives.
 * 6. After a tick: if both teams are fully defeated → draw (simultaneousDeath);
 *    if one is → the other wins.
 * 7. If the next tick would start after maxBattleTime → draw (maxBattleTime).
 *    Each action is one event. Once maxEvents actions have been processed, no
 *    further actions run; if the battle is still undecided at the end of that
 *    tick → draw (maxEvents).
 */
export function simulateBattle(setup: BattleSetup, seed: number, opts: { log?: boolean } = {}): BattleResult {
  const rng = mulberry32(seed);
  const { rules } = setup;
  const maxTimeMs = Math.round(rules.maxBattleTime * 1000);
  const maxEvents = rules.maxEvents;

  const teams = setup.teams.map((team, ti) =>
    team.map((c, ci) => ({
      c,
      hp: setup.startHp?.[ti]?.[ci] ?? c.hp,
      next: c.attackIntervalMs,
      readyAt: c.skills.map((s) => (setup.skillsReadyAtStart ? 0 : s.cooldownMs)),
      dealt: 0,
    })),
  ) as [State[], State[]];

  const log: BattleEvent[] | undefined = opts.log ? [] : undefined;
  const crits: [number, number] = [0, 0];
  const casts: [number, number] = [0, 0];
  let events = 0;
  let t = 0;

  const alive = (ti: 0 | 1) => teams[ti].some((s) => s.hp > 0);
  const finish = (winner: 0 | 1 | null, reason: BattleResult["reason"], durationMs: number): BattleResult => ({
    winner,
    reason,
    durationMs,
    events,
    damageDealt: [teams[0].map((s) => s.dealt), teams[1].map((s) => s.dealt)],
    hpLeft: [teams[0].map((s) => s.hp), teams[1].map((s) => s.hp)],
    crits,
    skillCasts: casts,
    ...(log ? { log } : {}),
  });

  if (!alive(0) && !alive(1)) return finish(null, "simultaneousDeath", 0);
  if (!alive(0)) return finish(1, "teamDefeated", 0);
  if (!alive(1)) return finish(0, "teamDefeated", 0);

  for (;;) {
    // Next tick = earliest scheduled action among the living.
    let nextT = Infinity;
    for (const team of teams) for (const s of team) if (s.hp > 0 && s.next < nextT) nextT = s.next;
    if (nextT > maxTimeMs) return finish(null, "maxBattleTime", maxTimeMs);
    t = nextT;

    const pending: { ti: 0 | 1; target: State; dmg: number; ev?: BattleEvent }[] = [];
    for (const ti of [0, 1] as const) {
      const enemies = teams[ti === 0 ? 1 : 0];
      teams[ti].forEach((s, ci) => {
        if (s.hp <= 0 || s.next !== t) return;
        if (events >= maxEvents) return; // handled after the loop
        const targetIndex = enemies.findIndex((e) => e.hp > 0);
        if (targetIndex < 0) return;
        const target = enemies[targetIndex]!;
        events++;

        const skillIdx = s.c.skills.findIndex((_, i) => s.readyAt[i]! <= t);
        const skill = skillIdx >= 0 ? s.c.skills[skillIdx]! : null;
        const r = rng();
        const canCrit = skill ? skill.canCrit : true;
        const crit = canCrit && r < s.c.critChance;
        const mults = skill ? skill.damageMultipliers : [1];
        let dmg = 0;
        for (const m of mults) dmg += effectDamage(rules, s.c.attack, m, target.c.defense);
        if (crit) dmg *= s.c.critMultiplier;
        if (skill) {
          s.readyAt[skillIdx] = t + skill.cooldownMs;
          casts[ti]++;
        }
        if (crit) crits[ti]++;
        s.dealt += dmg;
        s.next = t + s.c.attackIntervalMs;
        pending.push({
          ti,
          target,
          dmg,
          ...(log
            ? {
                ev: {
                  t,
                  team: ti,
                  actor: ci,
                  targetTeam: ti === 0 ? 1 : 0,
                  target: targetIndex,
                  action: skill ? skill.id : "basic",
                  actionName: skill ? skill.name : "Basic attack",
                  damage: dmg,
                  crit,
                  targetHpAfter: 0,
                },
              }
            : {}),
        });
      });
    }

    for (const p of pending) p.target.hp -= p.dmg;
    if (log) for (const p of pending) if (p.ev) log.push({ ...p.ev, targetHpAfter: p.target.hp });

    const a0 = alive(0);
    const a1 = alive(1);
    if (!a0 && !a1) return finish(null, "simultaneousDeath", t);
    if (!a1) return finish(0, "teamDefeated", t);
    if (!a0) return finish(1, "teamDefeated", t);

    // Event cap reached and the battle is still undecided → draw.
    if (events >= maxEvents) return finish(null, "maxEvents", t);
  }
}

interface State {
  c: EngineCombatant;
  hp: number;
  next: number;
  readyAt: number[];
  dealt: number;
}
