import { CONFIG } from "../config";

const pureCache: Record<string, boolean> = {};

function isPure(ability: string): boolean {
    const kv = GetAbilityKeyValuesByName(ability) as { AbilityUnitDamageType?: string };
    return (pureCache[ability] ??= kv?.AbilityUnitDamageType === "DAMAGE_TYPE_PURE");
}

function readRule(data: any): UpgradeRule {
    const rule: Record<string, any> = {};
    for (const [key, value] of Object.entries(data as Record<string, any>)) {
        if (key === "pure" || key === "banned" || key === "integer") rule[key] = value === 1 || value === true;
        else if (typeof value === "number") rule[key] = Math.floor(value * 10000 + 0.5) / 10000;
        else rule[key] = value;
    }
    return rule;
}

/** The server owns CONFIG. The client has its own copy, so it reads the published one. */
function currentRules(): { defaults: UpgradeRule; list: UpgradeRule[] } {
    const data = IsServer() ? undefined : CustomNetTables.GetTableValue("game_config", "main");
    if (!data) return { defaults: CONFIG.default_rule, list: CONFIG.upgrade_rules };

    const rules = data.upgrade_rules as any;
    const keys = (Object.keys(rules) as any[]).sort((a, b) => Number(a) - Number(b));
    return { defaults: readRule(data.default_rule), list: keys.map(k => readRule(rules[k])) };
}

export function ruleFor(ability: string, key: string): UpgradeRule {
    const { defaults, list } = currentRules();
    const result: UpgradeRule = { ...defaults };
    const lower = key.toLowerCase();
    for (const rule of list) {
        if (rule.ability !== undefined && rule.ability !== ability) continue;
        if (rule.key !== undefined && string.find(lower, rule.key)[0] === undefined) continue;
        if (rule.pure && !isPure(ability)) continue;
        Object.assign(result, rule);
    }
    return result;
}

export function nextStacks(stacks: number, direction: number): number {
    return stacks * direction < 0 ? 0 : stacks + direction;
}

export function canPick(ability: string, key: string, stacks: number, direction: number): boolean {
    const rule = ruleFor(ability, key);
    const next = nextStacks(stacks, direction);
    return !rule.banned && next <= rule.up! && next >= -rule.down!;
}

/** Multiplier for a number of stacks, before rounding and clamping */
export function factorFor(ability: string, key: string, stacks: number): number {
    const step = ruleFor(ability, key).step!;
    return stacks >= 0 ? 1 + step * stacks : 1 / (1 - step * stacks);
}

export function applyUpgrade(ability: string, key: string, base: number, stacks: number): number {
    const rule = ruleFor(ability, key);
    const size = Math.abs(base);
    let value = size * factorFor(ability, key, stacks);
    if (rule.integer) value = stacks > 0 ? Math.ceil(value) : Math.floor(value);
    // A limit never pushes a value past where it started
    if (rule.max !== undefined) value = Math.min(value, Math.max(rule.max, size));
    if (rule.min !== undefined) value = Math.max(value, Math.min(rule.min, size));
    return base < 0 ? -value : value;
}