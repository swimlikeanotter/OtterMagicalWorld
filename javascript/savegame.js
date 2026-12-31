/*
 * The Way of the Otter
 *
 * Copyright (c) 2026 SwimLikeAnOtter
 * All rights reserved.
 *
 * Local, versioned save of the journey (not the generated world).
 */

const OTTER_SAVE = {
    key: 'WayOfTheOtter_Save',
    version: 1,
    intervalMs: 30000
};

let savedJourney = null;
let saveWasFound = false;
let lastSaveAttempt = 0;
let lastSaveProgress = '';

function SaveNumberFields(object, fields) {
    return object && typeof object === 'object' &&
        fields.every(key => Number.isFinite(object[key]));
}

// Encounter data is plain numbers, strings, booleans and arrays.
// WebGL models and sound sources are recreated, never serialized.
function ValidSavedMuddler(event) {
    if (event === null) return true;
    return SaveNumberFields(event,
        ['remaining','scatterX','scatterZ','saved','missed','headStart']) &&
        ['arrival','scramble','chase'].includes(event.phase) &&
        event.remaining >= 0 &&
        SaveNumberFields(event.muddler,
            ['x','z','bob','angle','phase','muddlement','stagger']) &&
        typeof event.muddler.squaredUp === 'boolean' &&
        Array.isArray(event.vegetables) && event.vegetables.length <= 1000 &&
        event.vegetables.every(v =>
            SaveNumberFields(v, ['x','z','originX','originZ','homeX','homeZ',
                'scatter','phase','bob','angle','heading','colour']) &&
            Number.isInteger(v.colour) && v.colour >= 0 && v.colour < 5 &&
            typeof v.active === 'boolean');
}

function ValidOtterSave(data) {
    if (!data || data.version !== OTTER_SAVE.version ||
        !SaveNumberFields(data, ['savedAt','karma','discord','harmonyLevel',
            'muddlerClearances','muddlerDelay']) ||
        !SaveNumberFields(data.player, ['x','z','yaw','pitch'])) return false;

    return Number.isSafeInteger(data.karma) && data.karma >= 0 &&
        data.discord >= 0 && data.discord < DISCORD_RULES.maximum &&
        Number.isSafeInteger(data.harmonyLevel) && data.harmonyLevel >= 1 &&
        Number.isSafeInteger(data.muddlerClearances) && data.muddlerClearances >= 0 &&
        data.muddlerDelay >= 0 &&
        Math.abs(data.player.x) <= 1e9 && Math.abs(data.player.z) <= 1e9 &&
        Array.isArray(data.unmuddledImpMasks) &&
        data.unmuddledImpMasks.every(pair =>
            Array.isArray(pair) && pair.length === 2 &&
            typeof pair[0] === 'string' && /^-?\d+,-?\d+$/.test(pair[0]) &&
            Number.isInteger(pair[1]) && pair[1] > 0 && pair[1] <= 31) &&
        (data.collectedPresents === undefined ||
            (Array.isArray(data.collectedPresents) &&
            data.collectedPresents.every(key => typeof key === 'string' && /^-?\d+,-?\d+$/.test(key)))) &&
        ValidSavedMuddler(data.muddlerEvent);
}

function SetOtterSaveStatus(message) {
    const label = document.getElementById('saveStatus');
    if (label) label.textContent = message;
}

function InitOtterSave() {
    const notice = document.getElementById('savedJourneyNotice');
    const resume = document.getElementById('continueJourney');
    const begin = document.getElementById('newJourney');

    try {
        const raw = localStorage.getItem(OTTER_SAVE.key);
        saveWasFound = raw !== null;
        if (saveWasFound) {
            const data = JSON.parse(raw);

            // A malformed or unknown save is retained unless the player
            // explicitly chooses to start again.
            if (!ValidOtterSave(data) || CastleBlocked(data.player.x,data.player.z))
                throw new Error('Incompatible or invalid save');

            savedJourney = data;
            notice.textContent = 'Saved journey: Harmony ' + data.harmonyLevel +
                ' · ' + data.karma.toLocaleString('en-GB') + ' Karma · ' +
                Math.round(data.discord) + ' Discord';
            resume.hidden = false;
        }
    } catch (error) {
        notice.textContent = saveWasFound
            ? 'Your saved journey could not be read. Starting afresh will replace it.'
            : 'Saved progress could not be accessed. You can still play.';
        console.warn('Otter could not read the save:',error);
    }
    if (saveWasFound) begin.textContent = 'New journey';

    // visibilitychange is particularly useful on mobile, where closing
    // the app may not deliver a pagehide event.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) SaveOtterGame();
    });
    window.addEventListener('pagehide', SaveOtterGame);
}

function PrepareOtterJourney(resume) {
    if (resume) {
        if (!savedJourney) return false;
        RestoreOtterGame(savedJourney);
    } else if (saveWasFound) {
        if (!window.confirm('Start a new journey and replace your previous progress?'))
            return false;
    }
    return true;
}

function RestoreOtterGame(data) {
    // InitWoodlandImp has already established the introductory family
    // from the ORIGINAL spawn location. Do not move its seed on reload.
    for (const imp of woodlandImps) ReleaseImpBuffers(imp);
    woodlandImps.length = 0;
    impChunks.clear();
    unmuddledImpMasks.clear();

    x_location = -data.player.x;
    z_location = -data.player.z;
    camera_angle = (data.player.yaw % 360 + 360) % 360;
    y_camera_angle = Math.max(CARROT.cameraMinPitch,
        Math.min(CARROT.cameraMaxPitch, data.player.pitch));
    karma = data.karma;
    discord = data.discord;
    visualDiscord = discord / DISCORD_RULES.maximum;
    harmonyLevel = data.harmonyLevel;
    RestorePresentCollection(data.collectedPresents || []);
    for (const [key, mask] of data.unmuddledImpMasks)
        unmuddledImpMasks.set(key,mask);

    muddlerClearances = data.muddlerClearances;
    muddlerDelay = data.muddlerDelay;
    if (data.muddlerEvent) {
        // Restore the same actors and time remaining, not a new event.
        muddlerModels = BuildMuddlerModels();
        muddlerEvent = data.muddlerEvent;
    }

    // Ordinary imps regenerate from their original seeds and saved masks.
    // Sword swings, knockdowns and partial ordinary imp hits are transient.
    UpdateImpChunks();
    UpdateCameraChunk();
    UpdateStats();
}

// Only significant changes force a save sooner than the normal interval.
// Karma changes include imp liberations and vegetable/Muddlebeet rewards.
function OtterSaveProgress() {
    return [karma, harmonyLevel, unmuddledImpMasks.size,
        muddlerClearances, muddlerEvent?.phase, muddlerEvent?.missed,
        collectedPresents.size].join('|');
}

function SaveOtterGame() {
    if (!adventureStarted || gameOver || discord >= DISCORD_RULES.maximum)
        return false;

    lastSaveAttempt = performance.now();
    lastSaveProgress = OtterSaveProgress();

    const data = {
        version: OTTER_SAVE.version,
        savedAt: Date.now(),
        player: { x: -x_location, z: -z_location,
            yaw: camera_angle, pitch: y_camera_angle },
        karma, discord, harmonyLevel,
        unmuddledImpMasks: Array.from(unmuddledImpMasks.entries()),
        collectedPresents: Array.from(collectedPresents),
        muddlerClearances, muddlerDelay, muddlerEvent
    };

    try {
        localStorage.setItem(OTTER_SAVE.key, JSON.stringify(data));
        SetOtterSaveStatus('Journey saved');
        return true;
    } catch (error) {
        SetOtterSaveStatus('Unable to save locally');
        console.warn('Otter could not save the journey:',error);
        return false;
    }
}

function UpdateOtterSave() {
    if (!adventureStarted || gameOver) return;
    if (performance.now() - lastSaveAttempt >= OTTER_SAVE.intervalMs ||
        OtterSaveProgress() !== lastSaveProgress)
        SaveOtterGame();
}

// Losing the game must not leave an older, resumable save behind.
function EndOtterSave() {
    try {
        localStorage.removeItem(OTTER_SAVE.key);
        savedJourney = null;
        saveWasFound = false;
    } catch (error) {
        const notice = document.getElementById('gameOverSaveNotice');
        if (notice) notice.textContent = 'The previous save could not be cleared.';
        console.warn('Otter could not clear the finished journey:',error);
    }
}
