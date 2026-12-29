import { BaseModifier, registerModifier } from "../lib/dota_ts_adapter";
import { applyUpgrade  } from "./constrains"; 

/** Each stack multiplies (or divides) the value by this */

// Runs on BOTH server and client, which is what keeps tooltips correct.
@registerModifier(getfenv(1), "upgrades/modifier_upgrades")
export class modifier_upgrades extends BaseModifier {
    IsPermanent() { return true; }
    IsPurgable() { return false; }
    RemoveOnDeath() { return false; }
    GetTexture() { return "rune_arcane"; }

    DeclareFunctions(): ModifierFunction[] {
        return [
            ModifierFunction.OVERRIDE_ABILITY_SPECIAL,
            ModifierFunction.OVERRIDE_ABILITY_SPECIAL_VALUE,
        ];
    }

    private stacksFor(event: ModifierOverrideAbilitySpecialEvent): number {
        const id = this.GetParent().GetPlayerOwnerID();
        const state = CustomNetTables.GetTableValue("upgrades", tostring(id));
        const ability = state?.picks?.[event.ability.GetAbilityName()];
        return ability?.[event.ability_special_value] ?? 0;
    }

    GetModifierOverrideAbilitySpecial(event: ModifierOverrideAbilitySpecialEvent): 0 | 1 {
        return this.stacksFor(event) !== 0 ? 1 : 0;
    }

    GetModifierOverrideAbilitySpecialValue(event: ModifierOverrideAbilitySpecialEvent): number {
        const base = event.ability.GetLevelSpecialValueNoOverride(
            event.ability_special_value, event.ability_special_level);
        return applyUpgrade(event.ability.GetAbilityName(), event.ability_special_value,
            base, this.stacksFor(event));
    }
}
