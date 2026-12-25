/*
 * The Way of the Otter
 *
 * Copyright (c) 2026 SwimLikeAnOtter
 * All rights reserved.
 *
 * No reproduction, modification or redistribution
 * without prior written permission, except as
 * permitted by applicable law.
 */

/*
 * The Way Of The Otter
 * Encounter music — separate from procedural sound effects.
 */

const IMP_MUSIC = {
    file: 'audio/Imp-Funk.mp3',
    volume: 0.40,
    distance: 300,
    linger: 1.2,
    fadeIn: 0.25,
    fadeOut: 0.65
};

const IMP_MUSIC_STATES = new Set([
    'noticing', 'approaching', 'preparing', 'rushWaiting',
    'charging', 'rebounding', 'retreating'
]);

let impMusicBuffer = null;
let impMusicLoading = false;
let impMusicSource = null;
let impMusicGain = null;
let impMusicHold = 0;
let impMusicQuietTime = 0;
let impMusicActive = false;

// Load and decode once, using the same AudioContext as the effects.
// Call from BeginAdventure after InitOtterAudio unlocks audio.
async function InitImpMusic() {
    if (!otterAudio || impMusicBuffer || impMusicLoading) return;
    impMusicLoading = true;
    try {
        const response = await fetch(IMP_MUSIC.file);
        if (!response.ok) throw new Error('Music HTTP ' + response.status);
        const bytes = await response.arrayBuffer();
        impMusicBuffer = await otterAudio.decodeAudioData(bytes);
    } catch (error) {
        console.warn('Imp music unavailable:', error);
    } finally {
        impMusicLoading = false;
    }
}

function ImpEncounterActive() {
    if (!adventureStarted || gameOver || impGraceRemaining > 0) return false;
    const px = -x_location;
    const pz = -z_location;
    return woodlandImps.some(imp =>
        imp.muddlement > 0 &&
        IMP_MUSIC_STATES.has(imp.state) &&
        Math.hypot(imp.x - px, imp.z - pz) < IMP_MUSIC.distance
    );
}

function StopImpMusic() {
    if (!impMusicSource) return;
    impMusicSource.stop();
    impMusicSource.disconnect();
    impMusicGain.disconnect();
    impMusicSource = null;
    impMusicGain = null;
    impMusicActive = false;
    impMusicQuietTime = 0;
}

// Call once per frame, even during the game-over animation.
function UpdateImpMusic(dt) {
    if (!otterAudio) return;

    impMusicHold = ImpEncounterActive()
        ? IMP_MUSIC.linger
        : Math.max(0, impMusicHold - dt);

    const active = adventureStarted && !gameOver && impMusicHold > 0;

    if (active && !impMusicSource && impMusicBuffer &&
        otterAudio.state === 'running') {

        impMusicSource = otterAudio.createBufferSource();
        impMusicGain = otterAudio.createGain();
        impMusicSource.buffer = impMusicBuffer;
        impMusicSource.loop = true;
        impMusicGain.gain.value = 0;
        impMusicSource.connect(impMusicGain);
        impMusicGain.connect(otterAudio.destination);
        impMusicSource.start();
    }

    if (!impMusicSource) return;

    if (active !== impMusicActive) {
        const now = otterAudio.currentTime;
        const gain = impMusicGain.gain;
        gain.cancelScheduledValues(now);
        gain.setTargetAtTime(
            active ? IMP_MUSIC.volume : 0,
            now,
            Math.max(0.01, (active ? IMP_MUSIC.fadeIn : IMP_MUSIC.fadeOut) / 4)
        );
        impMusicActive = active;
    }

    if (active) {
        impMusicQuietTime = 0;
    } else {
        impMusicQuietTime += dt;
        if (impMusicQuietTime >= IMP_MUSIC.fadeOut + 0.15) {
            StopImpMusic();
        }
    }
}
