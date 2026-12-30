import { localRecordings } from "./library.ts";
import type { Recording } from "./types";

// Audio is decoded locally; no upload, network lookup, remote playback or persistence.
export interface RecordingProvider {
    readonly id: string;
    prepare(files: File[], progress?: (processed: number, total: number) => void, cancelled?:()=>boolean): Promise<{ tracks: Recording[]; skipped: number }>;
}

const maxFileBytes = 100 * 1024 * 1024;
const syncSafe = (bytes: Uint8Array, i: number) =>
    ((bytes[i] & 127) << 21) + ((bytes[i+1] & 127) << 14) + ((bytes[i+2] & 127) << 7) + (bytes[i+3] & 127);

export function id3Metadata(bytes: Uint8Array): Partial<Pick<Recording, "title"|"artist"|"genre"|"year">> {
    const ascii = (part: Uint8Array) => new TextDecoder("latin1").decode(part);
    if (bytes.length < 10 || ascii(bytes.subarray(0,3)) !== "ID3" || ![3,4].includes(bytes[3]) || bytes[5] !== 0) return {};
    const version = bytes[3];
    const end = Math.min(bytes.length, 10 + syncSafe(bytes,6));
    const tags: Record<string,string> = {};
    for (let i=10; i+10<=end;) {
        const code = ascii(bytes.subarray(i,i+4));
        if (!/^[A-Z0-9]{4}$/.test(code)) break;
        const size = version === 4 ? syncSafe(bytes,i+4) : new DataView(bytes.buffer,bytes.byteOffset+i+4,4).getUint32(0);
        const start = i+10; const stop = start+size;
        if (size <= 0 || stop > end) break;
        if (["TIT2","TPE1","TCON","TYER","TDRC"].includes(code) && bytes[i+8]===0 && bytes[i+9]===0) {
            const encoding = ["latin1","utf-16","utf-16be","utf-8"][bytes[start]];
            if (encoding) {
                const raw = new TextDecoder(encoding).decode(bytes.subarray(start+1,stop)).split("\u0000")[0].trim();
                if (raw && raw.length <= 250) tags[code] = raw;
            }
        }
        i=stop;
    }
    const year = /^(\d{4})/.exec(tags.TDRC ?? tags.TYER ?? "")?.[1];
    return { ...(tags.TIT2 ? {title:tags.TIT2} : {}), ...(tags.TPE1 ? {artist:tags.TPE1} : {}),
        ...(tags.TCON && !/^\(\d+\)$/.test(tags.TCON) ? {genre:tags.TCON} : {}),
        ...(year && +year>=1000 ? {year:+year} : {}) };
}

export async function stableFileId(file: File) {
    // Strong content identity, not a file name or OS path. Hash the entire file (bounded by maxFileBytes).
    const bytes = await file.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    return "local-"+Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
}

export class LocalRecordingProvider implements RecordingProvider {
    readonly id = "local-files";
    async prepare(files: File[], progress?: (processed: number,total: number)=>void, cancelled?:()=>boolean) {
        const tracks: Recording[] = [];
        const seen = new Set<string>();
        const context = new AudioContext();
        try {
            for (const [i,file] of files.entries()) {
                if(cancelled?.())break;
                try {
                    const basic = localRecordings([file])[0];
                    if (!basic || file.size>maxFileBytes) continue;
                    const id = await stableFileId(file);
                    if (seen.has(id)) continue;
                    const tag = id3Metadata(new Uint8Array(await file.slice(0,256*1024).arrayBuffer()));
                    const buffer = await context.decodeAudioData(await file.arrayBuffer());
                    if (!Number.isFinite(buffer.duration)||buffer.duration<1) continue;
                    let audible=false;
                    for(let c=0;c<buffer.numberOfChannels && !audible;c++) {
                        const data=buffer.getChannelData(c);
                        for(let j=0;j<data.length;j+=Math.max(1,Math.floor(buffer.sampleRate/500))) {
                            if(Math.abs(data[j])>.006){audible=true;break;}
                        }
                    }
                    if(!audible) continue;
                    seen.add(id);
                    tracks.push({...basic,...tag,id,duration:buffer.duration,source:Object.keys(tag).length?"Local selection · embedded tags":"Local selection · file name"});
                } catch { /* A corrupt or unsupported local file is omitted. */ }
                finally { progress?.(i+1,files.length); }
            }
        } finally { await context.close(); }
        return {tracks,skipped:files.length-tracks.length};
    }
}
