interface Upgrade {
    ability: string;
    key: string;
    up: boolean;
    down: boolean;
    tier: number;
    current?: number;
    plus?: number;
    minus?: number;
}

interface PlayerUpgrades {
    charges: number;
    offer: Upgrade[];
    summary: { ability: string; key: string; percent: number; current?: number }[];
    // ability name -> value name -> stacks (negative = decreased)
    picks: Record<string, Record<string, number>>;
}

interface CustomNetTableDeclarations {
    team_currency: { [team: string]: { currency: number; limit: number } };
    upgrades: { [playerId: string]: PlayerUpgrades };
}

interface CustomGameEventDeclarations {
    upgrade_pick: { index: number; direction: number };
    currency_buy: { multiplier: number };
}