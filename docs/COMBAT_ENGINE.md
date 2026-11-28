# Combat Engine

Engine version **1.1.0** (`src/engine/types.ts → ENGINE_VERSION`). Pure TypeScript, no React or DOM. Runs in a Web Worker in the app and in Node for tests and scripts. Every stored run and version snapshot records the engine version.

## Inputs

`resolveCombatant(project, characterId)` turns a character into an engine combatant:

- It checks the character, its skills and the project rules first. Invalid input (HP ≤ 0, crit chance outside 0–1, negative cooldown, missing skill…) is **refused** with readable errors; it is never simulated.
- Times are converted from seconds to **integer milliseconds**. Attack intervals below 1 ms become 1 ms.
- Skills keep the character's order: index 0 has the highest cast priority.
- **Effective stats** = base stats + the sum of every equipped item's modifiers (flat, additive, order-independent). Effective stats are validated like base stats: gear that pushes crit chance above 1 or attack interval to ≤ 0 is refused with an explanation, never silently clamped.

## Battle rules

| # | Rule |
|---|---|
| 1 | Each combatant acts every `attackInterval`. The **first action happens at t = attackInterval**, not t = 0. |
| 2 | On every action, the **first skill in priority order that is off cooldown replaces the basic attack**, and its cooldown restarts at that moment. If no skill is ready, the combatant uses a basic attack (multiplier 1, can crit). Skills and basic attacks share the same swing timer. |
| 3 | `skillsReadyAtStart = true` (default): every skill is usable at the first action. `false`: each skill starts on its full cooldown. |
| 4 | Target = the first living enemy in team order at the start of the tick. In 1v1 this is always the opponent. |
| 5 | Effects resolve in authoring order and are summed. **damage** = `max(1, attack × m − DEF)` (subtractive) or `max(1, attack × m × K / (K + DEF))` (ratio), where DEF is the target's **effective defense**: `max(0, defense − active armor breaks)`. **trueDamage** = `max(1, attack × m)` and ignores defense. **armorBreak** deals no damage. **A crit multiplies the action's total damage by `critMultiplier`**, never the armor break. Damage is not rounded. |
| 5b | **armorBreak** `{ amount, duration }` is applied at the end of the tick (like damage), so it affects the target's defense from the next tick on. Re-applying the same skill refreshes its expiry instead of stacking (breaks are keyed by skill, so two attackers using the *same* skill share one break). Breaks from *different* skills add up. A break expires once `t ≥ appliedAt + duration`. Effective defense never goes below 0. |
| 6 | **Every action draws exactly one random number** for its crit roll, even when it can't crit, so the random stream stays aligned. `crit = canCrit && r < critChance`. So chance 0 never crits and chance 1 always crits. |
| 7 | **Simultaneous actions:** all actions scheduled at the same millisecond form one tick. They are computed in a fixed order (team 0 before team 1, then by member index), and their damage is **applied together at the end of the tick**. A combatant killed in a tick still lands its own action in that tick. Processing order therefore only decides which random number each action gets; it never decides who survives. |
| 8 | After each tick: both teams defeated → **draw (`simultaneousDeath`)**; one team defeated → the other team wins. |
| 9 | If the next tick would start after `maxBattleTime` → **draw (`maxBattleTime`)**, with duration = maxBattleTime. |
| 10 | Each action counts as one event. Once `maxEvents` actions have been processed, no more actions run; if the battle is still undecided at the end of that tick → **draw (`maxEvents`)**. A kill on exactly the last allowed event still counts as a win. |

## Encounters (team battles in sequence)

- An encounter is a hero against waves, in order. Each wave is one battle: `[hero]` vs `[all wave enemies]`, using the rules above. Enemies all act on their own timers; each targets the hero, and the hero targets the first living enemy.
- The hero's HP carries over. After a cleared wave the hero heals `healBetweenWaves × maxHP` (capped at max HP). Cooldowns reset at the start of each wave.
- A lost or drawn wave (any draw reason) ends the run at that wave. Each cleared wave pays its gold reward.
- Run *i* uses `deriveSeed(master, i)`; wave *w* of that run uses `deriveSeed(runSeed, w)`, so any run, or any wave in it, replays alone.
- Per wave, Analytics reports **clear given reached** (cleared ÷ runs that started the wave) and **alive after wave** (cleared ÷ all runs), both with Wilson 95% intervals.
- Economy: expected gold per run = Σ reward × share of runs clearing that wave; expected runs to afford an item = cost ÷ mean gold per run.

## Randomness and reproducibility

- PRNG: **mulberry32** (32-bit state; fast; not cryptographic).
- The master seed is a uint32. Battle *i* uses `deriveSeed(master, i)`, a splitmix32-style mix of the master seed and the index.
- Same inputs + same master seed → identical results, in any environment.
- Any single battle can be **replayed alone**, with a full event log, without re-running the others. The Combat Lab replay does exactly this from the run's frozen inputs.

## Batches, Worker, cancellation

- Battles run in chunks of 250 inside a Web Worker (`src/engine/sim.worker.ts`). The Worker yields between chunks, reports progress at most every 50 ms, and checks for cancellation.
- A cancelled run keeps the battles that finished. It is stored with `isComplete: false`, and every view labels it **"Incomplete run — cancelled"** with "completed of requested". The battles that did finish are identical to the first battles of a full run with the same seed (tested).
- Each run stores a frozen copy of the resolved combatants and rules (`inputs`), so results and replays stay exact even after the project is edited.

## Statistics (see `src/engine/analysis.ts`)

| Metric | Definition |
|---|---|
| n | Completed battles |
| Win rate A / B, draw rate | count / n. Draws are included in n, so the three add up to 100% |
| 95% interval | Wilson score interval (z = 1.96) |
| Mean / median duration | Simulated seconds over all n battles |
| Mean damage | Average total damage a side deals per battle, including overkill on the final hit |
| DPS | Total damage across all battles ÷ total battle time (ratio of sums) |

## Performance (measured)

- Node: 240,000 sample-roster battles (12 pairings × 10,000 × 2 formulas) in about 7.3 s (`npx tsx scripts/matrix.ts`).
- Browser (Chromium 158, preview build): 10,000 Swordsman-vs-Bandit battles in 0.86 s, including the Worker round-trip and rendering.

## Tests

`src/engine/__tests__/` covers: true damage (ignores defense, floor, crits), armor break (end-of-tick timing, duration, refresh vs stacking, defense floor, ratio formula), the 1.0.0 compatibility pin, the case study's option C regression, both formulas, the damage floor, timing of the first action, skill replacement and cooldown, priority order, skills-ready toggle, crit chance 0 and 1, canCrit=false, mutual kill → draw, a dying attacker still landing its hit (and mirror symmetry), the maxBattleTime and maxEvents caps, a kill on the last allowed event, seed reproducibility, single-battle replay matching the batch, PRNG sanity, invalid-input refusal, chunked runs matching a single synchronous batch, and cancellation producing a partial, incomplete result.

## Version history

| Version | Change | Compatibility |
|---|---|---|
| 1.0.0 | Initial engine: damage effects, team battles, encounters | — |
| 1.1.0 | Adds `trueDamage` and `armorBreak` effects; event log records armor breaks | Projects with only `damage` effects produce **byte-identical** results to 1.0.0. This is pinned by a test (`effects.test.ts`) and was checked by diffing the full sample matrix and encounter reports. |

## Changing the rules

Any change that can alter results needs three things together: bump `ENGINE_VERSION`, update this document, and add a test. Runs and snapshots from older engine versions keep their recorded version, and A/B comparisons show it.
