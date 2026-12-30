/*
 * The Way of the Otter
 *
 * Copyright (c) 2026 SwimLikeAnOtter
 * All rights reserved.
 *
 * The Castle of Harmony: exchange Karma for a new Harmony level.
 */

// All progression numbers are deliberately easy to balance.
const HARMONY = {
    levelUpCost: 1000,
    impMuddlementPerLevel: 0.20, // Add 20% of the original muddlement per level.
    graceAfterAdvance: 4,        // A moment of peace as the world resets.
    exchangeCooldown: 1.0       // Prevent accidental double-taps.
};

let harmonyLevel = 1;
let lastHarmonyExchange = -Infinity;

function ImpMuddlementMultiplier() {
    return 0.5 + (harmonyLevel - 1) * HARMONY.impMuddlementPerLevel;
}

function NearHarmonyCastle() {
    return Math.hypot(-x_location - DARK_CASTLE.x,
                      -z_location - DARK_CASTLE.z) <= DARK_CASTLE.arrivalDistance;
}

function HarmonyExchangeAvailable() {
    return adventureStarted && !gameOver && discord < DISCORD_RULES.maximum &&
        NearHarmonyCastle() && !muddlerEvent &&
        karma >= HARMONY.levelUpCost &&
        (performance.now() - lastHarmonyExchange) >= HARMONY.exchangeCooldown * 1000;
}

function AdvanceHarmonyLevel() {
    // A purchase is always explicit and rechecked against live game state.
    if (!HarmonyExchangeAvailable()) return false;

    karma -= HARMONY.levelUpCost;
    harmonyLevel++;
    lastHarmonyExchange = performance.now();

    // Never carry a pending sword cut or its old contacts into the new world.
    otterChargeInput = null;
    StopOtterCharge();

    ResetImpWorldForHarmony();
    muddlerClearances = 0;
    muddlerDelay = Math.max(muddlerDelay, MUDDLER.clearanceDelay);

    // Discard celebrations attached to the old imp population.
    for (const message of rewardMessages) message.el.remove();
    rewardMessages.length = 0;
    for (const wave of shockwaves) wave.el.remove();
    shockwaves.length = 0;
    if (areaMessage) areaMessage.el.remove();
    const el = CreateComicBurst('comicArea harmonyBanner',
        'HARMONY LEVEL ' + harmonyLevel + '!',
        'The imps have returned stronger!');
    el.setAttribute('role', 'status');
    areaMessage = {el, start:performance.now()};

    // Discord is deliberately unchanged: monks remain essential.
    UpdateStats();
    UpdateCastleHUD();
    return true;
}

function UpdateCastleHUD() {
    const panel = document.getElementById('castlePanel');
    if (!panel) return;
    panel.hidden = !adventureStarted || gameOver || !NearHarmonyCastle() || !!muddlerEvent;
    if (panel.hidden) return;

    const cost = HARMONY.levelUpCost;
    const shortfall = Math.max(0, cost - karma);
    const button = document.getElementById('castleAdvance');
    const amount = document.getElementById('castleKarma');
    const label = document.getElementById('castleLevel');
    const details = document.getElementById('castleDetails');
    const next = harmonyLevel + 1;
    const heading = 'Harmony ' + harmonyLevel + ' → ' + next;
    if (label.textContent !== heading) label.textContent = heading;
    const balance = 'Karma: ' + karma.toLocaleString('en-GB') +
        ' / ' + cost.toLocaleString('en-GB');
    if (amount.textContent !== balance) amount.textContent = balance;
    const caption = shortfall ? 'Earn ' + shortfall.toLocaleString('en-GB') + ' more Karma.' :
        'All imps return muddled and stronger.';
    if (details.textContent !== caption) details.textContent = caption;
    const action = 'Advance for ' + cost.toLocaleString('en-GB') + ' Karma';
    if (button.textContent !== action) button.textContent = action;
    button.disabled = !HarmonyExchangeAvailable();
}
