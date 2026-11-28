# Case study: "Guardian beats Assassin too hard"

**Problem → two quick fixes rejected → a new engine mechanic → a targeted fix → verified with zero side effects.**

Every number here comes from the real engine with fixed seeds (master seed **20261127**). Reproduce it with `npx tsx scripts/case-study.ts`; the raw output is in [`case-study-output.txt`](case-study-output.txt). The sample project still ships in the "problem" state, so the whole investigation can be replayed in the app: Combat Lab → Analytics → Versions A/B.

## 1. The problem

The Dark Wuxia sample is meant to have counters under the subtractive formula: Guardian (high defense) should beat Assassin (many light hits). A designed counter is fine. A matchup the countered side can never win is not.

| Matchup (10,000 battles) | Guardian win rate | 95% interval |
|---|---|---|
| Guardian vs Assassin, baseline | **100.0%** | 100.0%–100.0% |

**Target:** Guardian wins **55–70%**. This is set as a matchup target in Analytics; a counter shouldn't be judged against 50%.

**Why it happens:** the Assassin's attack (54) is below the Guardian's flat defense (70). Its basic attacks deal the 1-damage minimum, and its skills barely do better.

## 2. The quick fixes have cliffs

**Lever A — lower Guardian defense** (4,000 battles per row):

| Guardian DEF | 70 | 55 | 50 | 49 | 48 | 47 | 45 |
|---|---|---|---|---|---|---|---|
| Guardian win rate | 100.0% | 100.0% | 90.6% | 78.2% | 60.3% | 39.3% | 10.0% |

**Lever B — raise the Shadow Needle multiplier** (the Assassin's 3 s skill; 4,000 battles per row):

| Needle × | 1.4 | 1.8 | 2.0 | 2.2 | 2.3 | 2.4 | 2.6 |
|---|---|---|---|---|---|---|---|
| Guardian win rate | 100.0% | 100.0% | 98.6% | 84.4% | 60.7% | 42.3% | 10.9% |

Both sit on a **cliff**. Nothing changes for a long stretch, then one step moves the win rate by about 20 points. That's flat (subtractive) defense: damage clamps at 1 until a hit exceeds the defense, then rises quickly.

## 3. Both quick fixes hit the target and break something else

| Candidate (10,000 battles) | Guardian vs Assassin |
|---|---|
| A: Guardian DEF 70 → 48 | 59.9% [58.9–60.9%] |
| B: Shadow Needle ×1.4 → ×2.3 | 60.7% [59.7–61.6%] |

Side effects (10,000 battles or runs each):

| Matchup (side A win rate) | Baseline | A (DEF 48) | B (Needle ×2.3) |
|---|---|---|---|
| Bandit vs Guardian (Bandit should win) | 100.0% | 100.0% | 100.0% |
| **Swordsman vs Guardian** | 0.0% | **100.0%** | 0.0% |
| Assassin vs Bandit (Assassin should win) | 76.5% | 76.5% | **96.0%** |
| **Swordsman vs Assassin** | 84.6% | 84.6% | **11.3%** |
| **Encounter full clear** (Swordsman + Iron Vambraces) | 32.8% | 32.8% | **0.0%** |

- **A** flips Swordsman vs Guardian from 0% to 100%. It's the same cliff, seen from the Swordsman (attack 66 vs defense 48).
- **B** wrecks two matchups and makes the encounter unbeatable. The encounter breaks because the Hired Knife enemy **used the same Shadow Needle skill**, a coupling no duel would reveal.
- Sensitivity: DEF 47/48/49 → 39.3% / 59.9% / 77.8%; Needle ×2.2/2.3/2.4 → 84.2% / 60.7% / 41.9%. Either fix is one small edit away from missing the target again.

**Decision: reject both.** Two actions followed:

1. **Decouple shared content.** The Hired Knife now has its own *Back-Alley Needle* with identical numbers. Encounter results are unchanged (verified identical), but Assassin tuning can no longer leak into encounters.
2. **Add the missing mechanic.** The engine had no way to deal damage that behaves differently against heavy armor. Engine **1.1.0** adds two effect types:
   - **true damage**: ignores defense.
   - **armor break**: lowers defense for a few seconds.
   
   Damage-only projects produce byte-identical results to 1.0.0; this is checked by a pinned test.

## 4. First try with the new mechanic: armor break — rejected

Armor break sounded Guardian-specific: you can't remove more defense than a target has. The data says otherwise:

| Heartpiercer + armor break (10,000 battles) | Guardian vs Assassin | Swordsman vs Assassin (base 84.6%) | Assassin vs Bandit (base 76.5%) |
|---|---|---|---|
| −35 DEF for 5 s | 51.1% | **0.1%** | 94.2% |
| −40 DEF for 5 s | 8.8% | **0.1%** | 94.2% |

The Assassin's hits (54) also sit near the **Swordsman's** defense (35). Removing that defense nearly triples the Assassin's damage against the Swordsman, so every armor-break setting that moved the target crushed another matchup. I also tried compensating with a lower Assassin attack during exploration (that grid search is not in the script). The best combination still flipped Assassin vs Bandit from 76.5% to about 40%.

## 5. The targeted fix: split damage into a normal part and a true part

The insight is arithmetic. Split a skill's multiplier `m` into a normal part `m₁` and a true part `m₂ = m − m₁`. For any target whose defense is below `attack × m₁`, the total is unchanged:

```
(54 × m₁ − DEF) + 54 × m₂  =  54 × m − DEF
```

Against heavy armor, the normal part bottoms out at 1 while the true part still lands in full. So the change only matters where the cliff is.

**Option C:** Shadow Needle = 0.7× damage + 0.7× true · Heartpiercer = 0.7× damage + 2.3× true. Then 54 × 0.7 = 37.8, safely above the Swordsman's 35 and the Bandit's 10.

| Matchup (10,000 battles, same seed) | Baseline | Option C | |
|---|---|---|---|
| **Guardian vs Assassin (target 55–70%)** | 100.0% | **68.6%** [67.7–69.5%] | whole interval inside the target |
| Bandit vs Guardian | 100.0% | 100.0% | identical |
| Swordsman vs Guardian | 0.0% | 0.0% | identical |
| Assassin vs Bandit | 76.5% | 76.5% | identical |
| Swordsman vs Assassin | 84.6% | 84.6% | identical |
| Encounter full clear (Swordsman + Iron Vambraces) | 32.8% | 32.8% | identical |

"Identical" means the same win count on the same seed, not just a similar percentage.

**No cliff.** Heartpiercer's normal part 0.67 / 0.70 / 0.72 / 0.75 gives 66.5% / 68.6% / 71.8% / 75.8%, about one point per 0.01.

**The margin matters, and the data showed why.** With the needle's normal part at 0.65, 54 × 0.65 = 35.1 is just 0.1 above the Swordsman's defense. The 1-damage floor then adds a sliver per hit, and Swordsman vs Assassin moves from 84.6% to **83.6%**. Hence 0.7.

## 6. Verification (A/B, same seed)

| | Guardian win rate | 95% interval | n |
|---|---|---|---|
| Before (v1) | 100.0% | 100.0%–100.0% | 10,000 |
| After (option C) | **68.6%** | 67.7%–69.5% | 10,000 |
| Change | −31.4 pts | intervals don't overlap → difference is likely real | |

In the app this is: Versions → save "v1" → edit the two skills' effects in the Skill Inspector (Add effect → True damage) → A/B Guardian vs Assassin, seed 20261127, 10,000 battles. Analytics then reports the matchup as **On target**, based on the interval and the matchup target.

## 7. What this demonstrates

- **Targets are explicit and per matchup.** Nothing is judged against an assumed 50%.
- **Every claim carries n and a Wilson 95% interval.**
- **Same-seed A/B plus a side-effect sweep** separates "the number looks right" (A, B) from "the change is safe" (C).
- **Duels and encounters share content**, so cross-system side effects show up, and get removed (decoupling).
- **When tuning numbers can't fix a design, the tool shows that**, and points to the mechanic worth adding. Engine 1.1 added it without changing a single existing result.
