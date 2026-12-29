interface UpgradeRule {
    ability?: string;  // exact ability name, omit for all
    key?: string;      // Lua pattern, matched against the lowercased value name
    pure?: boolean;    // only abilities with pure damage type
    banned?: boolean;
    step?: number;     // change per stack
    up?: number;       // max stacks in the + direction
    down?: number;     // max stacks in the - direction
    integer?: boolean; // round away from the base value
    min?: number;      // limits apply to the magnitude
    max?: number;
}

interface GameConfig {
    upgradeCost: number;   // team currency per upgrade
    startCurrency: number; // keep below upgradeCost
    offerSize: number;
    rewards: { creep: number; hero: number; ward: number; roshan: number; tormentor: number };
    buy: { gold: number; currency: number; multipliers: number[] };
    rarities: { name: string; weight: number; power: number }[];
    goldMultiplier: number;
    xpMultiplier: number;
    respawnTime: number;
    towers: {
        healthMultiplier: number;
        damageMultiplier: number;
        bonusArmor: number,
        healthRegen: number,
        magicalResistance: number
    };
    default_rule: UpgradeRule;
    upgrade_rules: UpgradeRule[];
}

interface CustomNetTableDeclarations {
    game_config: { main: GameConfig; base: GameConfig };
    hero_abilities: { [hero: string]: string[] };
}

interface CustomGameEventDeclarations {
    config_apply: { config: any };
    config_result: { message: string };
    values_request: { ability: string };
    values_result: { ability: string; values: { key: string; value: string }[] };
}