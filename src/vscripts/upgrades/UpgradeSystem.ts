import { CONFIG, publishConfig, rollTier } from "../config";
import { registerSettings } from "../settings";
import { applyUpgrade, canPick, factorFor, nextStacks, ruleFor } from "./constrains";
import { modifier_upgrades } from "./modifier_upgrades";

export class UpgradeSystem {
    private currency: Record<number, number> = {};
    private players: Record<number, PlayerUpgrades> = {};

    constructor() {
        publishConfig();
        ListenToGameEvent("entity_killed", e => this.onKill(e), undefined);
        ListenToGameEvent("npc_spawned", e => this.onSpawn(e), undefined);
        CustomGameEventManager.RegisterListener("upgrade_pick", (_, e) =>
            this.onPick(e.PlayerID, e.index, e.direction));
        CustomGameEventManager.RegisterListener("currency_buy", (_, e) =>
            this.onBuy(e.PlayerID, e.multiplier));

        // Values change with ability level, so publish again
        ListenToGameEvent("dota_player_learned_ability", e => {
            this.refillOffer(e.PlayerID);
            this.publish(e.PlayerID);
        }, undefined);

        registerSettings(() => this.refresh());
        this.refresh();
    }

    public refresh() {
        for (const team of [DotaTeam.GOODGUYS, DotaTeam.BADGUYS]) this.addCurrency(team, 0);
        for (let i = 0; i < DOTA_MAX_TEAM_PLAYERS; i++) {
            const id = i as PlayerID;
            if (!PlayerResource.IsValidPlayerID(id)) continue;
            this.state(id).offer = []; // rolled with the old settings
            this.refillOffer(id);
            this.publish(id);
            PlayerResource.GetSelectedHeroEntity(id)?.FindModifierByName(modifier_upgrades.name)?.ForceRefresh();
        }
    }

    public giveStartCurrency() {
        for (const team of [DotaTeam.GOODGUYS, DotaTeam.BADGUYS]) this.addCurrency(team, CONFIG.startCurrency);
    }

    private evaluate(choice: Upgrade, source: CDOTABaseAbility, stacks: number) {
        const base = source.GetLevelSpecialValueNoOverride(choice.key, Math.max(source.GetLevel() - 1, 0));
        const valueAt = (n: number) => applyUpgrade(choice.ability, choice.key, base, n);
        const current = valueAt(stacks);
        const plus = valueAt(this.target(choice, stacks, 1));
        const minus = valueAt(this.target(choice, stacks, -1));

        choice.current = current;
        choice.plus = plus;
        choice.minus = minus;
        choice.up = canPick(choice.ability, choice.key, stacks, 1) && Math.abs(plus - current) >= 0.005;
        choice.down = canPick(choice.ability, choice.key, stacks, -1) && Math.abs(minus - current) >= 0.005;
    }

    private onBuy(id: PlayerID, multiplier: number) {
        if (!CONFIG.buy.multipliers.includes(multiplier)) return;
        const cost = CONFIG.buy.gold * multiplier;
        if (PlayerResource.GetGold(id) < cost) return;

        PlayerResource.SpendGold(id, cost, ModifyGoldReason.UNSPECIFIED);
        this.addCurrency(PlayerResource.GetTeam(id), CONFIG.buy.currency * multiplier);
    }

    private sources(hero: CDOTA_BaseNPC_Hero): CDOTABaseAbility[] {
        const result: CDOTABaseAbility[] = [];
        for (let i = 0; i < hero.GetAbilityCount(); i++) {
            const ability = hero.GetAbilityByIndex(i);
            if (!ability || ability.IsAttributeBonus()) continue;
            const name = ability.GetAbilityName();
            const kv = GetAbilityKeyValuesByName(name) as { Innate?: string | number };
            const innate = tostring(kv?.Innate) === "1";
            if (!innate && (ability.GetLevel() === 0 || ability.IsHidden())) continue;
            if (!name.startsWith("special_bonus_")) result.push(ability);
        }
        for (const slot of [16, 17]) {
            const item = hero.GetItemInSlot(slot);
            if (item) result.push(item);
        }
        return result;
    }

    private state(id: PlayerID): PlayerUpgrades {
        return (this.players[id] ??= { charges: 0, offer: [], picks: {}, summary: [] });
    }

    /** Stack count after picking a choice, within the caps */
    private target(choice: Upgrade, stacks: number, direction: number): number {
        const rule = ruleFor(choice.ability, choice.key);
        const next = nextStacks(stacks, direction * CONFIG.rarities[choice.tier - 1].power);
        return Math.max(-rule.down!, Math.min(rule.up!, next));
    }

    /** Fills in the numbers shown for each offered upgrade */
    private preview(id: PlayerID) {
        const hero = PlayerResource.GetSelectedHeroEntity(id);
        if (!hero) return;
        const owned = this.sources(hero);
        const state = this.state(id);

        for (const choice of state.offer) {
            const source = owned.find(a => a.GetAbilityName() === choice.ability);
            if (!source) continue;
            this.evaluate(choice, source, state.picks[choice.ability]?.[choice.key] ?? 0);
        }
    }

    private publish(id: PlayerID) {
        this.preview(id);
        const state = this.state(id);
        const hero = PlayerResource.GetSelectedHeroEntity(id);
        const owned = hero ? this.sources(hero) : [];

        state.summary = [];
        for (const [ability, keys] of Object.entries(state.picks)) {
            const source = owned.find(a => a.GetAbilityName() === ability);
            for (const [key, stacks] of Object.entries(keys)) {
                if (stacks === 0) continue;
                const percent = Math.round((factorFor(ability, key, stacks) - 1) * 100);
                const current = source && applyUpgrade(ability, key, source.GetLevelSpecialValueNoOverride(key, Math.max(source.GetLevel() - 1, 0)), stacks);
                state.summary.push({ ability, key, percent, current });
            }
        }
        CustomNetTables.SetTableValue("upgrades", tostring(id), state);
    }

    private onSpawn(event: NpcSpawnedEvent) {
        const unit = EntIndexToHScript(event.entindex) as CDOTA_BaseNPC;
        if (!unit.IsRealHero() || unit.HasModifier(modifier_upgrades.name)) return;
        const id = unit.GetPlayerOwnerID();
        if (!PlayerResource.IsValidPlayerID(id)) return;
        this.refillOffer(id);
        this.publish(id);
        modifier_upgrades.apply(unit, unit);
    }

    private onKill(event: EntityKilledEvent) {
        if (event.entindex_attacker === undefined) return;
        const victim = EntIndexToHScript(event.entindex_killed) as CDOTA_BaseNPC;
        const killer = EntIndexToHScript(event.entindex_attacker) as CDOTA_BaseNPC;
        const team = killer.GetTeamNumber();
        if (team !== DotaTeam.GOODGUYS && team !== DotaTeam.BADGUYS) return;
        if (team === victim.GetTeamNumber()) return; // denies

        const rewards = CONFIG.rewards;
        if (victim.IsRealHero()) this.addCurrency(team, rewards.hero);
        else if (victim.GetUnitName() === "npc_dota_roshan") this.addCurrency(team, rewards.roshan);
        else if (victim.GetUnitName() === "npc_dota_miniboss") this.addCurrency(team, rewards.tormentor);
        else if (victim.GetUnitName() === "npc_dota_observer_wards") this.addCurrency(team, rewards.ward);
        else if (victim.IsCreep() && PlayerResource.IsValidPlayerID(killer.GetPlayerOwnerID()))
            this.addCurrency(team, rewards.creep);
    }

    private addCurrency(team: DotaTeam, amount: number) {
        const limit = CONFIG.upgradeCost;
        let total = (this.currency[team] ?? 0) + amount;
        const gained = Math.floor(total / limit);
        total -= gained * limit;
        this.currency[team] = total;
        CustomNetTables.SetTableValue("team_currency", tostring(team), { currency: total, limit });
        if (gained === 0) return;

        for (let i = 0; i < DOTA_MAX_TEAM_PLAYERS; i++) {
            const id = i as PlayerID;
            if (!PlayerResource.IsValidPlayerID(id) || PlayerResource.GetTeam(id) !== team) continue;
            this.state(id).charges += gained;
            this.refillOffer(id);
            this.publish(id);
        }
    }

    private refillOffer(id: PlayerID) {
        const state = this.state(id);
        const hero = PlayerResource.GetSelectedHeroEntity(id);
        if (!hero || state.charges <= 0 || state.offer.length > 0) return;

        const pool = this.candidates(hero);
        while (state.offer.length < CONFIG.offerSize && pool.length > 0) {
            state.offer.push(...pool.splice(RandomInt(0, pool.length - 1), 1));
        }
    }

    /** Every upgradable value of the hero's abilities and neutral items */
    private candidates(hero: CDOTA_BaseNPC_Hero): Upgrade[] {
        const result: Upgrade[] = [];
        const picks = this.state(hero.GetPlayerOwnerID()).picks;

        for (const ability of this.sources(hero)) {
            const name = ability.GetAbilityName();
            const kv = GetAbilityKeyValuesByName(name) as { AbilityValues?: Record<string, any> };

            for (const [key, entry] of Object.entries(kv?.AbilityValues ?? {})) {
                const raw = typeof entry === "object" ? entry.value : entry;
                const [nonzero] = string.find(tostring(raw), "[1-9]");
                const [text] = string.find(tostring(raw), "%a");
                if (nonzero === undefined || text !== undefined) continue;

                const stacks = picks[name]?.[key] ?? 0;
                const choice: Upgrade = { ability: name, key, up: false, down: false, tier: rollTier() };
                this.evaluate(choice, ability, stacks);
                if (choice.up || choice.down) result.push(choice);    
            }
        }
        return result;
    }

    private onPick(id: PlayerID, index: number, direction: number) {
        const state = this.state(id);
        const choice = state.offer[index];
        if (state.charges <= 0 || !choice || (direction !== 1 && direction !== -1)) return;
        const stacks = state.picks[choice.ability]?.[choice.key] ?? 0;
        if (!(direction > 0 ? choice.up : choice.down)) return;

        const ability = (state.picks[choice.ability] ??= {});
        ability[choice.key] = this.target(choice, stacks, direction);
        state.charges--;
        state.offer = [];
        this.refillOffer(id);
        this.publish(id);

        const hero = PlayerResource.GetSelectedHeroEntity(id);
        if (!hero) return;

        const modifier = hero.FindModifierByName(modifier_upgrades.name);
        if (modifier) {
            modifier.IncrementStackCount(); // shows number of picks on the buff icon
            modifier.ForceRefresh();
        }
        // Passives cache their values until refreshed
        this.sources(hero)
            .find(a => a.GetAbilityName() === choice.ability)
            ?.RefreshIntrinsicModifier();
    }
}