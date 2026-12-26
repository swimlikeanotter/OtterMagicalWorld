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

// The Way of the Otter
// Procedural sound engine

let otterAudio = null;

// The carrot's original battle cry, preloaded on the existing audio context.
const KIAI_SOUND = {
    file: 'audio/Carrot-Kiai.mp3',
    weakVolume: 0.36,
    strongVolume: 0.82,
    weakRate: 1.45,
    strongRate: 1.08,
    variation: 0.035
};

let otterKiaiBuffer = null;
let otterKiaiRequested = false;

async function LoadOtterKiai() {
    if (!otterAudio || otterKiaiRequested) return;
    otterKiaiRequested = true;
    try {
        const response = await fetch(KIAI_SOUND.file);
        if (!response.ok) throw new Error('Kiai HTTP '+response.status);
        otterKiaiBuffer = await otterAudio.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
        // A missing optional sound must never interrupt the game.
        console.warn('Carrot battle cry unavailable:',error);
    }
}

function PlayOtterKiai(power, maximumPower = 4) {
    if (!otterAudio || otterAudio.state !== 'running' || !otterKiaiBuffer) return;
    const strength = Math.max(0,Math.min(1,power/Math.max(0.001,maximumPower)));
    const rule = KIAI_SOUND;
    const source = otterAudio.createBufferSource();
    const gain = otterAudio.createGain();
    source.buffer = otterKiaiBuffer;
    // Gentle randomisation prevents identical-sounding consecutive cries.
    source.playbackRate.value = rule.weakRate +
        (rule.strongRate-rule.weakRate)*strength +
        (Math.random()-0.5)*2*rule.variation;
    gain.gain.value = rule.weakVolume+(rule.strongVolume-rule.weakVolume)*strength;
    source.connect(gain);
    gain.connect(otterAudio.destination);
    source.onended = () => {
        source.disconnect();
        gain.disconnect();
    };
    source.start();
}

const DONK_SOUND = {
    duration: 0.18,
    volume: 0.55,
    frequency: 420,
    decay: 28,
    noise: 0.20
};

const GIGGLE_SOUND = {

    frequency: 650,
    volume: 0.18,

    syllables: 4,
    syllableDuration: 0.13,
    gap: 0.035
};

function PlayImpGiggle(scale = 1) {

    if (!otterAudio ||
        otterAudio.state !== 'running') return;

    const rules = GIGGLE_SOUND;
    const sampleRate = otterAudio.sampleRate;

    const period =
        rules.syllableDuration + rules.gap;

    const duration = period * rules.syllables;

    const buffer = otterAudio.createBuffer(
        1,
        Math.ceil(sampleRate * duration),
        sampleRate
    );

    const data = buffer.getChannelData(0);

    const baseFrequency =
        rules.frequency / scale *
        (0.90 + Math.random() * 0.20);

    for (let n = 0; n < rules.syllables; n++) {

        const start = Math.floor(
            n * period * sampleRate
        );

        const samples = Math.floor(
            rules.syllableDuration * sampleRate
        );

        const frequency =
            baseFrequency *
            (1 + 0.15 * Math.sin(n * 1.5));

        let phase = 0;

        for (let i = 0; i < samples; i++) {

            const t = i / sampleRate;

            const progress =
                t / rules.syllableDuration;

            // Rise and fall in pitch.

            const pitch = frequency *
                (1 + 0.30 *
                    Math.sin(Math.PI * progress));

            phase += 2 * Math.PI *
                pitch / sampleRate;

            // Smooth beginning and ending.

            const envelope =
                Math.pow(
                    Math.sin(Math.PI * progress),
                    1.5
                );

            const voice =
                Math.sin(phase) * 0.65 +
                Math.sin(phase * 2) * 0.25 +
                Math.sin(phase * 3) * 0.10;

            data[start + i] =
                voice * envelope *
                (1 - n * 0.10);
        }
    }

    const source = otterAudio.createBufferSource();
    const gain = otterAudio.createGain();

    source.buffer = buffer;
    gain.gain.value = rules.volume;

    source.connect(gain);
    gain.connect(otterAudio.destination);

    source.onended = () => {
        source.disconnect();
        gain.disconnect();
    };

    source.start();
}

function InitOtterAudio() {

    try {

        if (!otterAudio) {

            const AudioContextClass =
                window.AudioContext ||
                window.webkitAudioContext;

            if (!AudioContextClass) return;

            otterAudio = new AudioContextClass();
        }

        if (otterAudio.state === 'suspended') {
            otterAudio.resume().catch(console.warn);
        }
        LoadOtterKiai();

    } catch (error) {
        console.warn("Otter audio unavailable", error);
    }
}

function PlayDonkSound(leverage = 0.7, scale = 1) {

    if (!otterAudio ||
        otterAudio.state !== 'running') return;

    const sampleRate = otterAudio.sampleRate;

    const samples = Math.floor(
        sampleRate * DONK_SOUND.duration
    );

    const buffer = otterAudio.createBuffer(
        1, samples, sampleRate
    );

    const data = buffer.getChannelData(0);

    const frequency =
        DONK_SOUND.frequency / scale *
        (0.95 + Math.random() * 0.10);

    const strength = 0.5 + leverage * 0.5;

    for (let i = 0; i < samples; i++) {

        const t = i / sampleRate;

        // Three wooden resonances.

        const fundamental =
            Math.sin(2 * Math.PI * frequency * t);

        const overtone1 =
            Math.sin(2 * Math.PI * frequency * 2.13 * t);

        const overtone2 =
            Math.sin(2 * Math.PI * frequency * 3.76 * t);

        // Rapidly diminishing resonance.

        const envelope =
            Math.exp(-t * DONK_SOUND.decay);

        // Short initial impact noise.

        const noise =
            (Math.random() * 2 - 1) *
            Math.exp(-t * 160) *
            DONK_SOUND.noise;

        data[i] = strength * (
            envelope * (
                fundamental * 0.55 +
                overtone1 * 0.30 +
                overtone2 * 0.15
            ) + noise
        );
    }

    const source = otterAudio.createBufferSource();
    const gain = otterAudio.createGain();

    source.buffer = buffer;
    gain.gain.value = DONK_SOUND.volume;

    source.connect(gain);
    gain.connect(otterAudio.destination);

    source.onended = () => {
        source.disconnect();
        gain.disconnect();
    };

    source.start();
}

// A surprised, two-part imp call, generated entirely in Web Audio.
const IMP_NOTICE_SOUND = { volume: 0.22, cooldown: 0.16, frequency: 360 };
let lastImpNotice = -Infinity;

function PlayImpNotice(scale = 1) {
    if (!otterAudio || otterAudio.state !== 'running') return;
    const rules = IMP_NOTICE_SOUND;
    const now = otterAudio.currentTime;
    // Avoid a deafening chorus when a whole family notices us together.
    if (now - lastImpNotice < rules.cooldown) return;
    lastImpNotice = now;
    const sr = otterAudio.sampleRate;
    const duration = 0.40;
    const buffer = otterAudio.createBuffer(1, Math.ceil(sr * duration), sr);
    const data = buffer.getChannelData(0);
    const base = rules.frequency / scale * (0.9 + Math.random() * 0.2);
    let phase = 0;
    for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const second = t >= 0.24;
        if (t >= 0.21 && !second) continue;
        const p = Math.min(1, second ? (t - 0.24) / 0.16 : t / 0.21);
        const pitch = base * (second ? 1.65 - 0.45 * p : 0.8 + 0.85 * p);
        phase += 2 * Math.PI * pitch / sr;
        const envelope = Math.pow(Math.sin(Math.PI * p), 1.3);
        data[i] = envelope * (0.65 * Math.sin(phase) +
            0.25 * Math.sin(2 * phase) + 0.10 * Math.sin(3 * phase));
    }
    const source = otterAudio.createBufferSource();
    const gain = otterAudio.createGain();
    source.buffer = buffer;
    gain.gain.value = rules.volume;
    source.connect(gain);
    gain.connect(otterAudio.destination);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
}

const IMP_COLLISION_SOUND = {
    volume: 0.45,
    duration: 0.25,
    frequency: 95,
    decay: 18
};

function PlayImpCollision(scale = 1) {

    if (!otterAudio ||
        otterAudio.state !== 'running') return;

    const rules = IMP_COLLISION_SOUND;
    const sampleRate = otterAudio.sampleRate;

    const samples = Math.floor(
        sampleRate * rules.duration
    );

    const buffer = otterAudio.createBuffer(
        1, samples, sampleRate
    );

    const data = buffer.getChannelData(0);

    const frequency = rules.frequency / scale;

    for (let i = 0; i < samples; i++) {

        const t = i / sampleRate;

        const envelope =
            Math.exp(-t * rules.decay);

        const bass = Math.sin(
            2 * Math.PI * frequency * t
        );

        const overtone = Math.sin(
            2 * Math.PI * frequency * 2.1 * t
        );

        const noise =
            (Math.random() * 2 - 1) *
            Math.exp(-t * 90);

        data[i] = envelope * (
            bass * 0.65 +
            overtone * 0.15 +
            noise * 0.20
        );
    }

    const source = otterAudio.createBufferSource();
    const gain = otterAudio.createGain();

    source.buffer = buffer;
    gain.gain.value = rules.volume;

    source.connect(gain);
    gain.connect(otterAudio.destination);

    source.onended = () => {
        source.disconnect();
        gain.disconnect();
    };

    source.start();
}

// A quiet descending tone when harmony is lost.
function PlayDiscordEnd() {
    if (!otterAudio || otterAudio.state !== 'running') return;
    const now=otterAudio.currentTime;
    const osc=otterAudio.createOscillator(), gain=otterAudio.createGain();
    osc.type='sine'; osc.frequency.setValueAtTime(180,now);
    osc.frequency.exponentialRampToValueAtTime(55,now+1.8);
    gain.gain.setValueAtTime(0.001,now);
    gain.gain.exponentialRampToValueAtTime(0.18,now+0.12);
    gain.gain.exponentialRampToValueAtTime(0.001,now+1.8);
    osc.connect(gain); gain.connect(otterAudio.destination);
    osc.start(now); osc.stop(now+1.85);
}
