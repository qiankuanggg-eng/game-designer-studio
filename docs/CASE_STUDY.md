# Case study: "Guardian beats Assassin too hard"

**Every number below comes from the real engine (1.0.0) with fixed seeds.** Reproduce it with `npx tsx scripts/case-study.ts`; the raw output is in [`case-study-output.txt`](case-study-output.txt). The same runs can be repeated in the app (Combat Lab → Versions A/B) with master seed **20261127**.

## 1. The problem

The Dark Wuxia sample is meant to have counters under the subtractive formula: Guardian (high defense) should beat Assassin (many light hits). A designed counter is fine. A matchup the countered side can never win is not.

| Matchup (10,000 battles) | Guardian win rate | 95% interval |
|---|---|---|
| Guardian vs Assassin, baseline | **100.0%** | 100.0%–100.0% |

**Target** (set as a matchup target in Analytics, because a counter shouldn't be judged against 50%): Guardian wins **55–70%**.

**Why it happens:** the Assassin's basic attack (ATK 54) is below the Guardian's flat defense (70), so it deals the minimum of 1 damage. Most of the Assassin's actions are basic attacks.

## 2. Two levers, both with a cliff

**Lever A — lower Guardian defense** (4,000 battles per row):

| Guardian DEF | 70 | 55 | 50 | 49 | 48 | 47 | 45 |
|---|---|---|---|---|---|---|---|
| Guardian win rate | 100.0% | 100.0% | 90.6% | 78.2% | 60.3% | 39.3% | 10.0% |

**Lever B — raise the Shadow Needle multiplier** (the Assassin's 3 s skill; 4,000 battles per row):

| Needle × | 1.4 | 1.8 | 2.0 | 2.2 | 2.3 | 2.4 | 2.6 |
|---|---|---|---|---|---|---|---|
| Guardian win rate | 100.0% | 100.0% | 98.6% | 84.4% | 60.7% | 42.3% | 10.9% |

Both levers sit on a **cliff**: for a long stretch nothing changes, then one step moves the win rate by about 20 points. This is the property of flat (subtractive) defense the project rules warn about. Damage clamps at 1 until hits get bigger than the defense, and then rises quickly.

## 3. Two candidates that hit the target

| Candidate (10,000 battles) | Guardian win rate | 95% interval |
|---|---|---|
| A: Guardian DEF 70 → 48 | **59.9%** | 58.9%–60.9% |
| B: Shadow Needle ×1.4 → ×2.3 | **60.7%** | 59.7%–61.6% |

Judged only on the target metric, both are fixed. The Analytics hint would say "Within target", because the whole interval is inside 55–70%.

## 4. The side-effect check is what matters

The same candidates, run against the other designed matchups and the sample encounter (10,000 battles or runs each):

| Matchup (side A win rate) | Baseline | A (DEF 48) | B (Needle ×2.3) |
|---|---|---|---|
| Bandit vs Guardian (Bandit should win) | 100.0% | 100.0% | 100.0% |
| **Swordsman vs Guardian** | 0.0% | **100.0%** | 0.0% |
| Assassin vs Bandit (Assassin should win) | 76.5% | 76.5% | **96.0%** |
| **Swordsman vs Assassin** | 84.6% | 84.6% | **11.3%** |
| **Encounter full clear** (Swordsman + Iron Vambraces) | 32.8% | 32.8% | **0.0%** |

- **A** fixes Guardian vs Assassin but flips Swordsman vs Guardian from 0% to 100%. The Swordsman's basic hits (ATK 66) go from 1 damage against defense 70 to 18 against defense 48. That is the same cliff, seen from another matchup.
- **B** has three side effects:
  - Swordsman vs Assassin drops from 84.6% to 11.3%.
  - Assassin vs Bandit rises to 96.0%.
  - The encounter becomes unbeatable (32.8% → 0.0%), because the **Hired Knife enemy uses the same Shadow Needle skill**. The coupling isn't visible from the duel at all; only the encounter run shows it.

**Sensitivity** (10,000 battles): DEF 47 / 48 / 49 → 39.3% / 59.9% / 77.8%. Needle ×2.2 / ×2.3 / ×2.4 → 84.2% / 60.7% / 41.9%. Either fix is one small edit away from missing the target again.

## 5. Verification (A/B, same seed)

| | Guardian win rate | 95% interval | n |
|---|---|---|---|
| Before (v1) | 100.0% | 100.0%–100.0% | 10,000 |
| After (A: DEF 48) | 59.9% | 58.9%–60.9% | 10,000 |
| Change | −40.1 pts | intervals don't overlap → difference is likely real | |

## 6. Decision and what's next

**Neither single-number fix ships.** Both meet the target metric, and both break another matchup the design depends on. The tool caught this before a playtest did.

What the data points to:

1. **Root cause: the formula, not one stat.** The sample uses flat (subtractive) defense, which creates cliffs. Switching the formula alone isn't the answer either: in the round-robin under **ratio**, the Assassin beats Guardian 100% and Bandit 94.7% (`npx tsx scripts/matrix.ts`), so it overshoots the other way.
2. **Decouple shared content.** Give the Hired Knife its own skill, so that tuning the Assassin's Shadow Needle can't silently change encounter difficulty.
3. **Next experiment** (needs a planned engine feature): a defense-independent damage component (e.g. an armor-break or true-damage effect type — the `Effect` union is built for this). It would let the Assassin answer the Guardian specifically, without raising its damage against low-defense targets.

### What this demonstrates about the tool

- Targets are explicit and per matchup. Nothing is judged against an assumed 50%.
- Every claim carries its sample size and a Wilson 95% interval, so "60%" is never shown without its uncertainty.
- Same-seed A/B plus a side-effect sweep turns "the number looks right" into "the change is safe", or here, "it isn't".
- Encounters share content with duels, which makes cross-system side effects visible.
