import { CONFIG, publishConfig } from "./config";

// Rule fields are optional, so they are checked by name. "" / 0 only mark the type.
const RULE_FIELDS: Record<string, any> = {
    ability: "", key: "", pure: false, banned: false, integer: false,
    step: 0, up: 0, down: 0, min: 0, max: 0,
};

function mergeRule(input: any, path: string): UpgradeRule {
    if (typeof input !== "object") throw `${path}: expected a block`;
    const result: Record<string, any> = {};
    for (const key of Object.keys(input) as string[]) {
        if (RULE_FIELDS[key] === undefined) throw `${path}.${key}: unknown setting`;
        result[key] = merge(RULE_FIELDS[key], input[key], `${path}.${key}`);
    }
    return result;
}

/** Deep copy of `input`, checked against the shape of `template`. Missing keys keep template values. */
function merge(template: any, input: any, path: string): any {
    // Booleans arrive from the UI as 0 or 1
    if (typeof template === "boolean" && (input === 0 || input === 1)) return input === 1;
    if (typeof template !== "object") {
        if (typeof input !== typeof template) throw `${path}: expected ${typeof template}`;
        if (typeof input === "number" && input < 0) throw `${path}: must not be negative`;
        return input;
    }
    if (typeof input !== "object") throw `${path}: expected a list or block`;

    if (Array.isArray(template)) {
        // Arrays sent from the UI arrive as tables keyed by index
        const keys = (Object.keys(input) as string[]).sort((a, b) => Number(a) - Number(b));
        if (keys.length === 0) throw `${path}: must not be empty`;
        const isRules = path.endsWith(".upgrade_rules");
        return keys.map(k => isRules
            ? mergeRule(input[k], `${path}[${k}]`)
            : merge(template[0], input[k], `${path}[${k}]`));
    }

    if (path.endsWith(".default_rule")) return { ...template, ...mergeRule(input, path) };

    const fields = template as Record<string, any>;
    for (const key of Object.keys(input) as string[]) {
        if (fields[key] === undefined) throw `${path}.${key}: unknown setting`;
    }
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(fields)) {
        result[key] = merge(value, input[key] ?? value, `${path}.${key}`);
    }
    return result;
}

/** Rules that the shape alone does not cover */
function validate(config: GameConfig) {
    for (const rule of config.upgrade_rules) {
        // Throws on a broken Lua pattern
        if (rule.key !== undefined) string.find("", rule.key);
    }
    if (config.upgradeCost < 1) throw "upgradeCost: must be at least 1";
    if (config.buy.gold < 1) throw "buy.gold: must be at least 1";
    if (config.rarities.some(r => r.weight % 1 !== 0 || r.power % 1 !== 0)) {
        throw "rarities: weight and power must be whole numbers";
    }
    if (config.rarities.every(r => r.weight === 0)) throw "rarities: all weights are 0";
}

function publishHeroAbilities() {
    const heroes = LoadKeyValues("scripts/npc/npc_heroes.txt") as Record<string, any>;
    for (const [hero, data] of Object.entries(heroes)) {
        if (!hero.startsWith("npc_dota_hero_") || hero === "npc_dota_hero_base"
            || hero === "npc_dota_hero_target_dummy") continue;
        const abilities: string[] = [];
        for (let i = 1; i <= 25; i++) {
            const name: string | undefined = data[`Ability${i}`];
            if (name && name !== "generic_hidden" && !name.startsWith("special_bonus_")) abilities.push(name);
        }
        CustomNetTables.SetTableValue("hero_abilities", hero, abilities);
    }
}

export function registerSettings(onChange: () => void) {
    publishHeroAbilities();
    CustomNetTables.SetTableValue("game_config", "base", merge(CONFIG, CONFIG, "config"));
    
    CustomGameEventManager.RegisterListener("values_request", (_, event) => {
        const player = PlayerResource.GetPlayer(event.PlayerID);
        if (!player) return;
        const kv = GetAbilityKeyValuesByName(event.ability) as { AbilityValues?: Record<string, any> };
        const values: { key: string; value: string }[] = [];
        for (const [key, entry] of Object.entries(kv?.AbilityValues ?? {})) {
            values.push({ key, value: tostring(typeof entry === "object" ? entry.value : entry) });
        }
        CustomGameEventManager.Send_ServerToPlayer(player, "values_result", { ability: event.ability, values });
    });

    CustomGameEventManager.RegisterListener("config_apply", (_, event) => {
        const player = PlayerResource.GetPlayer(event.PlayerID);
        if (!player) return;
        const reply = (message: string) =>
            CustomGameEventManager.Send_ServerToPlayer(player, "config_result", { message });

        if (!GameRules.PlayerHasCustomGameHostPrivileges(player)) return reply("Only the host can do this");
        if (GameRules.State_Get() >= GameState.GAME_IN_PROGRESS) return reply("Settings are locked after 0:00");

        try {
            const next: GameConfig = merge(CONFIG, event.config, "config");
            validate(next);
            Object.assign(CONFIG, next); // keep the same object, others import it
        } catch (error) {
            return reply(`${error}`);
        }
        publishConfig();
        onChange();
        reply("Applied");
    });
}