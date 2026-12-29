export const CONFIG: GameConfig = {
    upgradeCost: 1000,
    startCurrency: 800,
    offerSize: 20,
    rewards: { creep: 1, hero: 100, ward: 50, roshan: 500, tormentor: 500 },
    buy: { gold: 35, currency: 1, multipliers: [1, 10, 100, 1000] },
    rarities: [
        { name: "Common", weight: 70, power: 1 },
        { name: "Rare", weight: 25, power: 3 },
        { name: "Epic", weight: 5, power: 8 },
    ],
    goldMultiplier: 10,
    xpMultiplier: 10,
    respawnTime: 10,
    towers: {
        healthMultiplier: 20,
        damageMultiplier: 10,
        bonusArmor: 80,
        healthRegen: 100,
        magicalResistance: 99
    },
    default_rule: { step: 0.5, up: 50, down: 20 },
    upgrade_rules: [
        { key: "cooldown", step: 0.06, up: 8, down: 12 },   // at most -42%
        { key: "delay", step: 0.1, up: 8, down: 8 },
        { key: "interval", step: 0.08, up: 8, down: 8, min: 0.1 },
        { key: "duration", step: 0.06, up: 50 },            // at most +60%
        { key: "stun.*duration", step: 0.04, up: 8 },       // at most +32%
        { key: "bash.*duration", step: 0.04, up: 8 },
        { key: "root.*duration", step: 0.04, up: 8 },
        { key: "silence.*duration", step: 0.04, up: 8 },
        { key: "hex.*duration", step: 0.04, up: 8 },
        { key: "fear.*duration", step: 0.04, up: 8 },
        { key: "radius", max: 1800 },
        { key: "range", max: 2500 },
        { key: "chance", max: 80 },
        { key: "count", integer: true, up: 8, down: 3, min: 1 },
        { key: "charges", integer: true, up: 8, down: 3, min: 1 },
        { key: "bounces", integer: true, up: 8, down: 3, min: 1 },
        { key: "targets", integer: true, up: 8, down: 3, min: 1 },
        { pure: true, key: "damage", up: 3 },               // at most +60%
        { key: "pure", up: 3 },
        { key: "tooltip", banned: true }
    ]
};

/** Call again after changing CONFIG, e.g. from the future settings menu */
export function publishConfig() {
    CustomNetTables.SetTableValue("game_config", "main", CONFIG);
}

/** Weighted roll, returns 1 for the first rarity */
export function rollTier(): number {
    let roll = RandomInt(1, CONFIG.rarities.reduce((sum, r) => sum + r.weight, 0));
    return CONFIG.rarities.findIndex(r => (roll -= r.weight) <= 0) + 1;
}