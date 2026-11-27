// Game Designer Studio — Unity data classes for the "Export for Unity" JSON (schema gds-unity-1).
//
// STATUS: V3 preview. These classes mirror src/engine/unityExport.ts field by field and
// follow JsonUtility's rules (top-level object, [Serializable] classes, public fields,
// arrays of classes or primitives, no dictionaries/nulls). They have NOT been compiled
// or run inside Unity yet — please verify in your Unity version before relying on them.
//
// Usage: put the exported *.unity.json in your project as a TextAsset, then:
//   var data = JsonUtility.FromJson<GdsData>(textAsset.text);

using System;
using UnityEngine;

namespace GameDesignerStudio
{
    [Serializable]
    public class GdsStats
    {
        public float hp;
        public float attack;
        public float defense;
        public float attackInterval;   // seconds
        public float critChance;       // 0–1
        public float critMultiplier;
    }

    [Serializable]
    public class GdsRules
    {
        public string damageFormula;   // "subtractive" | "ratio"
        public float ratioK;
        public float maxBattleTime;    // seconds
        public int maxEvents;
    }

    [Serializable]
    public class GdsCharacter
    {
        public string id;
        public string name;
        public string characterClass;
        public int level;
        public GdsStats baseStats;
        public GdsStats effectiveStats; // base + equipped item modifiers
        public string[] skillIds;       // index 0 = highest cast priority
        public string[] equipmentIds;
    }

    [Serializable]
    public class GdsSkill
    {
        public string id;
        public string name;
        public string description;
        public float cooldown;          // seconds
        public bool canCrit;
        public float[] damageMultipliers;
    }

    [Serializable]
    public class GdsItem
    {
        public string id;
        public string name;
        public string slot;
        public float cost;
        public GdsStats mods;           // flat, additive
    }

    [Serializable]
    public class GdsWave
    {
        public string name;
        public float reward;
        public string[] enemyIds;
    }

    [Serializable]
    public class GdsEncounter
    {
        public string id;
        public string name;
        public string heroId;
        public float healBetweenWaves;  // 0–1 of max HP
        public GdsWave[] waves;
    }

    [Serializable]
    public class GdsData
    {
        public string schema;           // "gds-unity-1"
        public string engineVersion;
        public string projectName;
        public string exportedAt;
        public GdsRules rules;
        public GdsCharacter[] characters;
        public GdsSkill[] skills;
        public GdsItem[] items;
        public GdsEncounter[] encounters;

        /// Damage of one effect before crit, matching the Game Designer Studio engine 1.0.0.
        public float EffectDamage(float attack, float multiplier, float defense)
        {
            float raw = attack * multiplier;
            if (rules.damageFormula == "subtractive") return Mathf.Max(1f, raw - defense);
            return Mathf.Max(1f, raw * rules.ratioK / (rules.ratioK + defense));
        }
    }
}
