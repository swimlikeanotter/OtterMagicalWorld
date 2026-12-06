/*
 * Copyright (c) 2026 SwimLikeAnOtter
 * SPDX-License-Identifier: 0BSD
 *
 * Free to use, copy, modify and distribute for any purpose,
 * including commercial use. No attribution required.
 *
 * This software is provided "AS IS", without warranty of
 * any kind. The author accepts no liability arising from
 * its use.
 *
 * Please use it responsibly and don't be naughty!
 *
 * See LICENSE for the full licence text.
 *
 */

// The Way of the Otter
// Procedural sound engine

let otterAudio = null;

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
