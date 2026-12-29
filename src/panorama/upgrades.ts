const localId = Game.GetLocalPlayerID();
const team = Players.GetTeam(localId);
const root = $.GetContextPanel();

const label = (parent: Panel, text: string) => {
    const panel = $.CreatePanel("Label", parent, "");
    panel.text = text;
    return panel;
};

const icon = (parent: Panel, name: string) => {
    let panel: Panel;
    if (name.startsWith("item_")) {
        const image = $.CreatePanel("DOTAItemImage", parent, "");
        image.itemname = name;
        panel = image;
    } else {
        const image = $.CreatePanel("DOTAAbilityImage", parent, "");
        image.abilityname = name;
        panel = image;
    }
    panel.AddClass("Icon");

    panel.SetPanelEvent("onmouseover", () =>
        $.DispatchEvent("DOTAShowAbilityTooltipForEntityIndex", panel, name,
            Players.GetPlayerHeroEntityIndex(localId)));
    panel.SetPanelEvent("onmouseout", () => $.DispatchEvent("DOTAHideAbilityTooltip", panel));
}

const title = (u: { ability: string; key: string }) =>
    `${$.Localize("#DOTA_Tooltip_ability_" + u.ability)}: ${u.key.replace(/_/g, " ")}`;

function setText(id: string, text: string) {
    (root.FindChildTraverse(id) as LabelPanel).text = text;
}

function showCurrency(currency: number, limit: number) {
    setText("Currency", `Team points: ${currency} / ${limit}`);
}

let lastCharges = 0;
function showUpgrades(data: NetworkedData<PlayerUpgrades>) {
    const toggle = root.FindChildTraverse("Toggle")!;
    toggle.SetHasClass("Pending", data.charges > 0);
    (toggle.GetChild(0) as LabelPanel).text = data.charges > 0 ? `Upgrades (${data.charges})` : "Upgrades";
    if (data.charges > lastCharges) Game.EmitSound("ui.npe_objective_given");
    lastCharges = data.charges;

    setText("Charges", `Upgrades available: ${data.charges}`);

    const config = CustomNetTables.GetTableValue("game_config", "main");
    const rarities = Object.values(config?.rarities ?? {});

    const offer = root.FindChildTraverse("Offer")!;
    offer.RemoveAndDeleteChildren();
    Object.values(data.offer ?? {})
        .map((upgrade, index) => ({ upgrade, index }))
        .sort((a, b) => b.upgrade.tier - a.upgrade.tier)
        .forEach(({ upgrade, index }) => {
            const row = $.CreatePanel("Panel", offer, "");
            row.AddClass("Row");
            const tierName = rarities[upgrade.tier - 1]?.name ?? "Ancient";
            row.AddClass(tierName);
            const num = (v?: number) => (v === undefined ? "?" : String(Number(v.toFixed(2))));
            icon(row, upgrade.ability);
            const box = $.CreatePanel("Panel", row, "");
            box.AddClass("Box");
            label(box, num(upgrade.current)).AddClass("Current");

            const results = $.CreatePanel("Panel", box, "");
            results.AddClass("Results");
            label(results, num(upgrade.plus)).AddClass("Up");
            label(results, num(upgrade.minus)).AddClass("Down");
            label(row, `${title(upgrade)}`);
            for (const direction of [1, -1]) {
                const button = $.CreatePanel("Button", row, "");
                button.AddClass(direction > 0 ? "Plus" : "Minus");
                label(button, direction > 0 ? "+" : "−");
                button.enabled = Boolean(direction > 0 ? upgrade.up : upgrade.down);
                button.SetPanelEvent("onactivate", () =>
                    GameEvents.SendCustomGameEventToServer("upgrade_pick", { index, direction }));
            }
        });

    const picks = root.FindChildTraverse("Picks")!;
    picks.RemoveAndDeleteChildren();
    for (const { ability, key, percent, current } of Object.values(data.summary ?? {})) {
        var fmtstr: string = `${title({ ability, key })} ${percent > 0 ? "+" : ""}${percent}%`
        if (current) {
            fmtstr += ` (${current.toFixed(2)})`
        }
        label(picks, fmtstr);
    }
}

function refreshCurrency() {
    const data = CustomNetTables.GetTableValue("team_currency", String(Players.GetTeam(localId)));
    if (data) showCurrency(data.currency, data.limit);
}

function refreshUpgrades() {
    const data = CustomNetTables.GetTableValue("upgrades", String(localId));
    if (data) showUpgrades(data);
    refreshCurrency();
}

const body = root.FindChildTraverse("Body")!;
root.FindChildTraverse("Toggle")!.SetPanelEvent("onactivate", () => body.ToggleClass("Hidden"));

const shop = root.FindChildTraverse("Shop")!;

function buildShop() {
    const config = CustomNetTables.GetTableValue("game_config", "main");
    if (!config) return;
    shop.RemoveAndDeleteChildren();
    for (const multiplier of Object.values(config.buy.multipliers)) {
        const button = $.CreatePanel("Button", shop, "");
        label(button, `${config.buy.gold * multiplier}g ➡ ${config.buy.currency * multiplier}p`);
        button.SetPanelEvent("onactivate", () =>
            GameEvents.SendCustomGameEventToServer("currency_buy", { multiplier }));
    }
    refreshUpgrades();
}

CustomNetTables.SubscribeNetTableListener("team_currency", refreshCurrency);
CustomNetTables.SubscribeNetTableListener("upgrades", refreshUpgrades);
CustomNetTables.SubscribeNetTableListener("game_config", buildShop);
buildShop();
refreshUpgrades();