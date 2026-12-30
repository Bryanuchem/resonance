import { randomSource } from "./random.ts";
import type { Recording } from "./types";

export function clipOffset(
    samples: Float32Array,
    sampleRate: number,
    seconds: number,
    seed: number,
): number {
    const length = Math.ceil(seconds * sampleRate);
    if (!Number.isFinite(length) || sampleRate <= 0 || seconds <= 0 || length > samples.length) {
        throw new Error("This recording is too short. Try a shorter clip.");
    }

    const random = randomSource(seed);
    const maxStart = samples.length - length;
    const step = Math.max(1, Math.floor(sampleRate / 1000));
    const window = Math.min(length, Math.ceil(sampleRate / 3));

    for (let attempt = 0; attempt < 32; attempt++) {
        const start = Math.floor(random() * (maxStart + 1));
        let energy = 0;
        for (let index = start; index < start + window; index += step) {
            energy += samples[index] ** 2;
        }
        if (energy * step / window > 0.00001) return start / sampleRate;
    }
    throw new Error("No audible clip found. Choose another recording.");
}

function synthesize(context: AudioContext, notes: number[]) {
    const rate = 22050;
    const output = context.createBuffer(1, rate * 24, rate);
    const samples = output.getChannelData(0);
    const beat = 0.23 + (notes[0] % 5) * 0.025;
    const tau = Math.PI * 2;
    for (let index = 0; index < samples.length; index++) {
        const time = index / rate;
        const step = Math.floor(time / beat);
        const t = time - step * beat;
        const phase = t * tau * 440 * 2 ** ((notes[step % notes.length] - 69) / 12);
        const envelope = Math.min(1, t * 120, (beat - t) * 55) * Math.exp(-5 * t);
        const lead = Math.sin(phase) + 0.2 * Math.sin(phase * 2);
        const bass = step % 2 ? 0 : Math.sin(phase / 4);
        samples[index] = (0.19 * lead + 0.12 * bass) * envelope;
    }
    return output;
}

export class ClipPlayer {
    private context?: AudioContext;
    private active?: AudioBufferSourceNode;
    private generation = 0;
    private cached?: { recording: Recording; buffer: AudioBuffer };

    stop() {
        this.generation++;
        this.active?.stop();
        this.active?.disconnect();
        this.active = undefined;
    }

    dispose() {
        this.stop();
        this.cached = undefined;
        void this.context?.close();
        this.context = undefined;
    }

    async play(recording: Recording, seconds: number, seed: number, anchorSeconds?: number): Promise<void> {
        this.stop();
        const generation = this.generation;
        const context = this.context ??= new AudioContext();
        try {
            await context.resume();
            let buffer = this.cached?.recording === recording ? this.cached.buffer : undefined;
            if (!buffer && recording.file) {
                buffer = await context.decodeAudioData(await recording.file.arrayBuffer());
            }
            if (!buffer && recording.melody) buffer = synthesize(context, recording.melody);
            if (generation !== this.generation) return;
            if (!buffer) throw new Error("No recording available.");
            const anchor = Math.max(seconds, Math.min(anchorSeconds ?? seconds, buffer.duration));
            const offset = audibleOffset(buffer, anchor, seed);
            this.cached = { recording, buffer };
            const source = context.createBufferSource();
            source.buffer = buffer;
            const volume = context.createGain();
            const start = context.currentTime;
            volume.gain.setValueAtTime(0, start);
            volume.gain.linearRampToValueAtTime(0.8, start + 0.012);
            volume.gain.setValueAtTime(0.8, start + seconds - 0.015);
            volume.gain.linearRampToValueAtTime(0, start + seconds);
            source.connect(volume).connect(context.destination);
            this.active = source;
            source.start(start, offset, seconds);
        } catch (error) {
            if (generation !== this.generation) return;
            if (error instanceof DOMException) {
                throw new Error("Audio unavailable. Try another file or a supported browser.");
            }
            throw error;
        }
    }
}

function audibleOffset(buffer: AudioBuffer, seconds: number, seed: number) {
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        try {
            return clipOffset(buffer.getChannelData(channel), buffer.sampleRate, seconds, seed);
        } catch (error) {
            if (channel + 1 === buffer.numberOfChannels) throw error;
        }
    }
    throw new Error("No audio channels found.");
}
