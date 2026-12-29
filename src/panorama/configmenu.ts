{
const root = $.GetContextPanel();

root.visible = false;
//root.style.zIndex = 100;

function showIfHost() {
    const info = Game.GetLocalPlayerInfo();
    if (!info) {
        $.Schedule(0.5, showIfHost);
        return;
    }
    root.visible = Boolean(info.player_has_host_privileges);
}
showIfHost();

const box = root.FindChildTraverse("ConfigBox")!;
const text = root.FindChildTraverse("ConfigText") as TextEntry;
const status = root.FindChildTraverse("ConfigStatus") as LabelPanel;

const picker = root.FindChildTraverse("Picker")!;
const heroList = root.FindChildTraverse("HeroList")!;
const abilityList = root.FindChildTraverse("AbilityList")!;

function showAbilities(hero: string) {
    abilityList.RemoveAndDeleteChildren();
    const abilities = CustomNetTables.GetTableValue("hero_abilities", hero);
    for (const name of Object.values(abilities ?? {})) {
        const image = $.CreatePanel("DOTAAbilityImage", abilityList, "");
        image.abilityname = name;
        image.AddClass("AbilityIcon");
        image.SetPanelEvent("onactivate", () => {
            GameEvents.SendCustomGameEventToServer("values_request", { ability: name });
            $.DispatchEvent("CopyStringToClipboard", `"${name}"`, null);
            status.text = `Copied "${name}"`;
        });
        image.SetPanelEvent("onmouseover", () => $.DispatchEvent("DOTAShowAbilityTooltip", image, name));
        image.SetPanelEvent("onmouseout", () => $.DispatchEvent("DOTAHideAbilityTooltip", image));
    }
}

const valueList = root.FindChildTraverse("ValueList")!;

GameEvents.Subscribe("values_result", event => {
    valueList.RemoveAndDeleteChildren();
    for (const { key, value } of Object.values(event.values)) {
        const button = $.CreatePanel("Button", valueList, "");
        $.CreatePanel("Label", button, "").text = `${key}: ${value}`;
        button.SetPanelEvent("onactivate", () => {
            const rule = JSON.stringify({ ability: event.ability, key: `^${key.toLowerCase()}$` });
            $.DispatchEvent("CopyStringToClipboard", rule, null);
            status.text = `Copied ${rule}`;
        });
    }
});

root.FindChildTraverse("ConfigAbilities")!.SetPanelEvent("onactivate", () => {
    picker.ToggleClass("Hidden");
    heroList.RemoveAndDeleteChildren();
    const heroes = CustomNetTables.GetAllTableValues("hero_abilities").map(e => e.key as string).sort();
    for (const hero of heroes) {
        const image = $.CreatePanel("DOTAHeroImage", heroList, "");
        image.heroname = hero;
        image.heroimagestyle = "icon";
        image.AddClass("HeroIcon");
        image.SetPanelEvent("onactivate", () => showAbilities(hero));
    }
});

/** Net tables turn arrays into objects with numeric keys; turn them back */
function restore(value: any): any {
    if (typeof value === "number") return Math.round(value * 10000) / 10000;
    if (typeof value !== "object") return value;
    const keys = Object.keys(value);
    if (keys.every(k => /^\d+$/.test(k))) {
        return keys.sort((a, b) => Number(a) - Number(b)).map(k => restore(value[k]));
    }
    const result: Record<string, any> = {};
    for (const k of keys) result[k] = restore(value[k]);
    return result;
}

function load(which: "base" | "main") {
    const config = CustomNetTables.GetTableValue("game_config", which);
    if (!config) return;
    text.text = JSON.stringify(restore(config), null, 2);
    $.DispatchEvent("CopyStringToClipboard", text.text, null);
    status.text = "Copied";
}

function apply() {
    let config: any;
    try {
        config = JSON.parse(text.text);
    } catch (error) {
        status.text = String(error);
        return;
    }
    GameEvents.SendCustomGameEventToServer("config_apply", { config });
}

root.FindChildTraverse("ConfigToggle")!.SetPanelEvent("onactivate", () => box.ToggleClass("Hidden"));
root.FindChildTraverse("ConfigBase")!.SetPanelEvent("onactivate", () => load("base"));
root.FindChildTraverse("ConfigCurrent")!.SetPanelEvent("onactivate", () => load("main"));
root.FindChildTraverse("ConfigApply")!.SetPanelEvent("onactivate", apply);
GameEvents.Subscribe("config_result", event => (status.text = event.message));
}