import { UpgradeSystem } from "./upgrades/UpgradeSystem";
import { reloadable } from "./lib/tstl-utils";
import { CONFIG } from "./config";

const heroSelectionTime = 20;

declare global {
    interface CDOTAGameRules {
        Addon: GameMode;
    }
}

@reloadable
export class GameMode {
    public static Precache(this: void, context: CScriptPrecacheContext) {
    }

    public static Activate(this: void) {
        GameRules.Addon = new GameMode();
    }

    private upgrades!: UpgradeSystem;
    
    constructor() {
        this.configure();
        this.upgrades = new UpgradeSystem();

        ListenToGameEvent("game_rules_state_change", () => this.OnStateChange(), undefined);
        ListenToGameEvent("npc_spawned", event => this.OnNpcSpawned(event), undefined);

        const mode = GameRules.GetGameModeEntity();
        mode.SetFreeCourierModeEnabled(true);
        mode.SetUseTurboCouriers(true);

        mode.SetModifyExperienceFilter(event => {
            event.experience = Math.floor(event.experience * CONFIG.xpMultiplier);
            return true;
        }, this);

        mode.SetModifyGoldFilter(event => {
            event.gold = Math.floor(event.gold * CONFIG.goldMultiplier);
            return true;
        }, this);

        mode.SetFixedRespawnTime(CONFIG.respawnTime);
    }

    private configure(): void {
        GameRules.SetCustomGameTeamMaxPlayers(DotaTeam.GOODGUYS, 3);
        GameRules.SetCustomGameTeamMaxPlayers(DotaTeam.BADGUYS, 3);

        GameRules.SetShowcaseTime(0);
        GameRules.SetHeroSelectionTime(heroSelectionTime);
        GameRules.SetUseUniversalShopMode(true);

        GameRules.SetCustomGameSetupAutoLaunchDelay(300);
    }

    private applyStartSettings(): void {
        GameRules.GetGameModeEntity().SetFixedRespawnTime(CONFIG.respawnTime);
        this.upgrades.giveStartCurrency();
    }

    public OnStateChange(): void {
        const state = GameRules.State_Get();

        if (state === GameState.PRE_GAME) {
            Timers.CreateTimer(0.2, () => this.StartGame());
        }
    }

    private StartGame(): void {
        print("Game starting!");
        this.applyStartSettings()

        const buff = CONFIG.towers;
        for (const tower of Entities.FindAllByClassname("npc_dota_tower") as CDOTA_BaseNPC[]) {
            const health = Math.floor(tower.GetMaxHealth() * buff.healthMultiplier);
            tower.SetBaseMaxHealth(health);
            tower.SetMaxHealth(health);
            tower.SetHealth(health);

            tower.SetBaseHealthRegen(buff.healthRegen);

            tower.SetBaseMagicalResistanceValue(buff.magicalResistance)

            tower.SetBaseDamageMin(Math.floor(tower.GetBaseDamageMin() * buff.damageMultiplier));
            tower.SetBaseDamageMax(Math.floor(tower.GetBaseDamageMax() * buff.damageMultiplier));
            tower.SetPhysicalArmorBaseValue(tower.GetPhysicalArmorBaseValue() + buff.bonusArmor);
        }
    }

    public Reload() {
        print("Script reloaded!");
    }

    private OnNpcSpawned(event: NpcSpawnedEvent) {

    }
}