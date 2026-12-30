import { verifiedAlbums } from "./catalogueData.ts";
import { shuffled } from "./random.ts";
import type { Question, Difficulty } from "./types";

// MusicBrainz release groups, core data (CC0). Snapshot 2026-12-12.
// Retain only the release year, not the date of a particular regional edition.
const releases: [string, string, number, string][] = [
    ["Davido", "A Better Time", 2020, "d03a7be0-ea85-486b-b764-b1b119c109c0"],
    ["Davido", "A Good Time", 2019, "8fa1c241-511a-4d74-91e8-991e199b549e"],
    ["Davido", "Timeless", 2023, "b1027da3-26ce-41e1-9aa5-b5cb2e643af3"],
    ["Tems", "If Orange Was a Place", 2021, "a090fd23-6b77-4f83-ad4e-c8abf9097c7f"],
    ["Tems", "For Broken Ears", 2020, "7ec9e17b-3c0d-4a74-a4ef-cf657cf225c1"],
    ["Tems", "Born in the Wild", 2024, "10bb7c0f-b95e-41e2-8fad-68e131deb09d"],
    ["The Weeknd", "Dawn FM", 2022, "3344452a-3da9-4b4f-8954-ae23a86c2ecf"],
    ["The Weeknd", "After Hours", 2020, "78570bea-2a26-467c-a3db-c52723ceb394"],
    ["The Weeknd", "Starboy", 2016, "ceaa5c39-91c7-4c8a-886c-85b11fa8a1f6"],
    ["Rihanna", "Good Girl Gone Bad", 2007, "7e48f018-b774-32e6-a68b-b42db04535c0"],
    ["Rihanna", "ANTI", 2016, "0c482acd-35a2-466b-b833-ef5f2f1297d4"],
    ["Rihanna", "Loud", 2010, "7c6de97d-bf6a-4793-82f5-f142baed33e6"],
    ["Wizkid", "More Love, Less Ego", 2022, "a48f907f-3f59-4310-8874-74b8c58f5e96"],
    ["Wizkid", "Made in Lagos", 2020, "a29e4711-741e-4576-af2d-bf00ab8a5538"],
    ["Wizkid", "Morayo", 2024, "276f9457-a02c-4efd-80e3-b213dfc7490b"],
    ["Burna Boy", "Twice as Tall", 2020, "4f52c1f5-ccc8-4ead-9197-436feac507b0"],
    ["Burna Boy", "Love, Damini", 2022, "1ad23c12-6833-40b7-8e3d-aaf4eaaaceda"],
    ["Burna Boy", "African Giant", 2019, "84444c7d-ef0e-433e-b649-72f71c054eb6"],
    ["Drake", "Take Care", 2011, "47809021-4515-4215-beea-db3f5dfb6267"],
    ["Drake", "Scorpion", 2018, "857db798-5c31-4d5f-991a-6667f41d8899"],
    ["Drake", "Views", 2016, "4aaaa715-df17-43b8-987e-04b54ec4a697"],
];

export const knowledgePacks = ["All music", "Afrobeats & Afropop", "R&B & Pop", "Hip-hop"] as const;
export type KnowledgePack = typeof knowledgePacks[number];
const groups: Record<Exclude<KnowledgePack, "All music">, string[]> = {
    "Afrobeats & Afropop": ["Davido", "Tems", "Wizkid", "Burna Boy", "Olamide", "Tiwa Savage", "Asake", "Rema"],
    "R&B & Pop": ["The Weeknd", "Rihanna", "Usher", "Adele", "Taylor Swift"],
    "Hip-hop": ["Drake", "Kendrick Lamar", "Olamide"],
};
const normalize = (v: string) => v.normalize("NFKC").toLowerCase();
const catalogue = [...releases, ...verifiedAlbums.filter(([artist,title]) => !releases.some(([a,t]) => normalize(a)===normalize(artist) && normalize(t)===normalize(title)))];
export function releaseQuestions(random: () => number, pack: KnowledgePack = "All music", fromYear?: number, toYear?: number, difficulty: Difficulty = "Medium"): Question[] {
    const selected = catalogue.filter(([artist,,year]) => (pack === "All music" || groups[pack].includes(artist))
        && (!fromYear || year >= fromYear) && (!toYear || year <= toYear));
    const artists = [...new Set(catalogue.map(([name]) => name))];
    return selected.map(([artist, title, year, id]) => {
        const others = shuffled(artists.filter((name) => name !== artist), random);
        const alternatives = shuffled(catalogue.filter(([name, other]) => name !== artist && normalize(other) !== normalize(title)), random);
        const nearbyArtists = others.filter(a => selected.some(([name]) => name === a));
        if (difficulty !== "Easy" && nearbyArtists.length >= 3) others.splice(0, others.length, ...nearbyArtists);
        const releaseSource = id.startsWith("Q") ? "Wikidata · album metadata" : "MusicBrainz · release group";
        const question = {
            id,
            source: releaseSource,
            sourceUrl: id.startsWith("Q") ? "https://www.wikidata.org/wiki/" + id : "https://musicbrainz.org/release-group/" + id,
            game: "Music IQ" as const,
            explanation: artist + " released “" + title + "” in " + year + ".",
        };
        const variant = difficulty === "Easy" ? Math.floor(random()*2) : Math.floor(random()*4);

        if (variant === 0) {
            return {
                ...question,
                category: "Artist detective",
                prompt: "Who released “" + title + "” in " + year + "?",
                choices: shuffled([artist, ...others.slice(0, 3)], random),
                answer: artist,
                hint: "The artist’s name begins with " + artist[0] + ".",
            };
        }
        if (variant === 1) {
            const years = shuffled((difficulty === "Easy" ? [-8,-5,-3,3,5,8] : [-3,-2,-1,1,2,3]).filter((delta) => year + delta <= 2026), random);
            return {
                ...question,
                category: "Release year",
                prompt: "When did " + artist + " release “" + title + "”?",
                choices: [year, ...years.slice(0, 3).map((delta) => year + delta)].sort().map(String),
                answer: String(year),
                hint: year % 2 ? "It was an odd year." : "It was an even year.",
            };
        }
        const later = alternatives.filter(([, , date]) => date > year).filter((entry,i,all)=>all.findIndex(other=>normalize(other[1])===normalize(entry[1]))===i);
        if (variant === 2 && later.length >= 3) {
            return {
                ...question,
                category: "Release timeline",
                prompt: "Which of these releases came first?",
                answer: title,
                choices: shuffled([title, ...later.slice(0, 3).map(([, name]) => name)], random),
                hint: "The earliest was released in " + year + ".",
            };
        }
        return {
            ...question,
            category: "Discography",
            prompt: "Which title belongs to " + artist + "’s " + year + " catalogue?",
            choices: shuffled([title, ...alternatives.filter((entry,i,all)=>all.findIndex(other=>normalize(other[1])===normalize(entry[1]))===i).slice(0, 3).map(([, name]) => name)], random),
            answer: title,
            hint: "The title begins with " + title[0] + ".",
        };
    });
}
