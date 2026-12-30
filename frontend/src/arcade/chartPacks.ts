import { historicalRanks } from "./chartData.ts";
import { shuffled } from "./random.ts";
import type { Question, Difficulty } from "./types";

export interface ChartEntry {
    id: string;
    title: string;
    artist: string;
    value: number;
}
export interface ChartPack {
    id: string;
    name: string;
    metric: "positions" | "community listens" | "plays";
    from: string;
    to: string;
    retrieved: string;
    sourceUrl: string;
    coverage?: string;
    rows: ChartEntry[];
}

const isoDate = (input: unknown): input is string => typeof input === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(input) && Number.isFinite(Date.parse(input))
    && new Date(input).toISOString().slice(0, 10) === input;

export function validatePack(value: unknown): ChartPack {
    if (!value || typeof value !== "object") throw new Error("Choose a chart snapshot.");
    const pack = value as ChartPack;
    const text = (s: unknown) => typeof s === "string" && s.trim().length > 0 && s.length <= 250;
    let sourceValid = false;
    try { const url = new URL(pack.sourceUrl); sourceValid=url.protocol==="https:" && !!url.hostname && !url.username && !url.password; } catch { /* invalid source */ }
    if (!text(pack.id) || !text(pack.name) || !["positions", "community listens", "plays"].includes(pack.metric)
        || !isoDate(pack.from) || !isoDate(pack.to) || !isoDate(pack.retrieved)
        || pack.to < pack.from || pack.retrieved < pack.to
        || !sourceValid || (pack.coverage !== undefined && !text(pack.coverage))
        || !Array.isArray(pack.rows) || pack.rows.length < 4 || pack.rows.length > 500) {
        throw new Error("Provide an identified source, metric, observation dates and 4–500 rows.");
    }
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const row of pack.rows) {
        if (!row || !text(row.id) || !text(row.title) || !text(row.artist)
            || !Number.isSafeInteger(row.value) || row.value < (pack.metric === "positions" ? 1 : 0)) {
            throw new Error("Every row must have a unique identity, artist, title and valid observed value.");
        }
        const name = (row.artist + " / " + row.title).normalize("NFKC").toLowerCase().trim();
        if (ids.has(row.id) || names.has(name)) throw new Error("Duplicate recording identity in chart.");
        ids.add(row.id); names.add(name);
    }
    return pack;
}

const base = { game: "Chart Wars" as const };
const num = (n: number) => n.toLocaleString("en-US");

export function questionsForPack(pack: ChartPack, random: () => number, difficulty: Difficulty = "Medium"): Question[] {
    const { rows, metric } = validatePack(pack);
    const rank = metric === "positions";
    const higher = (a: number, b: number) => rank ? a < b : a > b;
    const label = (r: ChartEntry) => r.artist + " — " + r.title;
    const evidence=(entries:ChartEntry[])=>({metric,rows:entries.map(r=>({label:label(r),value:r.value}))});
    const source = pack.name + " · " + (pack.coverage ?? (pack.from + " to " + pack.to)) + " · snapshot " + pack.retrieved;
    const result: Question[] = [];
    const uniqueValues = [...new Set(rows.map((r) => r.value))];
    for (const row of rows) {
        const otherRows = shuffled(rows.filter((r) => r.id !== row.id && r.value !== row.value), random);
        const rivals = otherRows.filter(r => Math.abs(r.value - row.value) >= (rank ? 2 : Math.max(1, Math.max(row.value, r.value) * 0.08)));
        const other = rivals[0];
        const id = pack.id + ":" + row.id;
        const choices = uniqueValues.filter(v => v !== row.value).sort((a,b) => Math.abs(a-row.value)-Math.abs(b-row.value));
        const nearby = difficulty === "Easy" ? choices.slice(-12) : choices.slice(0, 10);
        const valueLabel = (v: number) => rank ? "#" + v : num(v);
        if (other) result.push({
            ...base, id: id + ":compare", category: "Higher or lower", source, sourceUrl: pack.sourceUrl,
            prompt: "Which " + (rank ? "ranked higher" : "had more " + metric) + " in this snapshot?",
            choices: shuffled([label(row), label(other)], random),
            answer: label(higher(row.value, other.value) ? row : other),
            chartEvidence:evidence([row,other]),
            explanation: label(row) + ": " + valueLabel(row.value) + "; " + label(other) + ": " + valueLabel(other.value) + ".",
            hint: rank ? "A smaller position number is better." : "Compare the recorded counts for this period.",
        });
        if (rank && nearby.length >= 3) result.push({
            ...base, id: id + ":value", category: "Chart detective", source, sourceUrl: pack.sourceUrl,
            prompt: "What position did " + label(row) + " record?",
            choices: shuffled([row.value, ...shuffled(nearby, random).slice(0, 3)], random).map(valueLabel),
            answer: valueLabel(row.value), chartEvidence:evidence([row]), explanation: "The recorded value was " + valueLabel(row.value) + ".",
            hint: "This is a chart position, not a stream total.",
        });
        if (!rank) {
            const scale = 10 ** Math.max(0,Math.floor(Math.log10(Math.max(row.value,1)))-1);
            const step = scale * (difficulty === "Easy" ? 5 : difficulty === "Hard" || difficulty === "Expert" || difficulty === "Chaos" ? 1 : 2);
            const band = Math.floor(row.value/step);
            const low = Math.max(0,band-1);
            const bandLabel = (b:number)=>num(b*step)+"–"+num((b+1)*step-1);
            const bands = [low,low+1,low+2,low+3];
            result.push({...base,id:id+":count",category:"Guess the count",source,sourceUrl:pack.sourceUrl,
                prompt:"Which range contains the "+metric+" for "+label(row)+" in this snapshot?",
                choices:shuffled(bands.map(bandLabel),random),answer:bandLabel(band),chartEvidence:evidence([row]),
                explanation:"The recorded count was "+num(row.value)+".",
                hint:"The count is approximately "+String(row.value).length+" digits long.",
            });
        }
        const third = other && rivals.find(r => r.id !== other.id && r.value !== other.value);
        if (other && third) {
            const trio = [row, other, third].sort((a,b) => higher(a.value,b.value) ? -1 : 1);
            result.push({...base, id: id + ":rank", source, sourceUrl: pack.sourceUrl, category: "Rank them",
                prompt: "Which of these three finished second by " + metric + "?",
                choices: shuffled(trio.map(label), random), answer: label(trio[1]), chartEvidence:evidence(trio),
                explanation: trio.map(r => label(r) + " (" + valueLabel(r.value) + ")").join(" → "),
                hint: "The leading value among these three was " + valueLabel(trio[0].value) + ".",
            });
        }
    }
    return result;
}

// Exact dated chart observations, not inferred peaks or global streaming totals.
export function historicalChartQuestions(random: () => number, fromYear?: number, toYear?: number): Question[] {
    const rows = historicalRanks.filter(r => (!fromYear || +r.date.slice(0,4)>=fromYear) && (!toYear || +r.date.slice(0,4)<=toYear));
    const result: Question[] = [];
    for (const row of rows) {
        const source = "Billboard Hot 100 · dated rank · " + row.date + " · via Wikidata";
        const rank = row.rank;
        const options = shuffled([...new Set([rank, Math.max(1,rank-3), rank+3, rank+7, Math.max(1,rank-7), rank+11])].filter(n=>n<=100),random).slice(0,4);
        if (!options.includes(rank)) options[0]=rank;
        if (options.length>=3) result.push({...base,id: row.id+":"+row.date,category:"Chart detective",source,sourceUrl:"https://www.wikidata.org/wiki/"+row.id,
            prompt: "Where was “"+row.title+"” on the US Billboard Hot 100 dated "+row.date+"?",
            choices: options.map(n=>"#"+n),answer:"#"+rank,chartEvidence:{metric:"positions",rows:[{label:row.title+" · "+row.date,value:rank}]},explanation:"The documented position was #"+rank+".",
            hint: rank<=10 ? "It was in the top ten." : rank<=40 ? "It was in the top forty." : "It was outside the top forty.",
        });
        const pair = shuffled(rows.filter(r=>r.id!==row.id&&r.rank!==row.rank),random)[0];
        if(pair) {
            const labels=[row.title+" · "+row.date,pair.title+" · "+pair.date];
            result.push({...base,id:row.id+":"+row.date+":higher",category:"Chart battle",
                source:"Billboard Hot 100 · documented positions on different dates · via Wikidata",
                sourceUrl:"https://www.wikidata.org/wiki/"+row.id,
                prompt:"Which track held the higher chart position on its stated date?",
                choices:shuffled(labels,random),answer:row.rank<pair.rank?labels[0]:labels[1],
                explanation:labels[0]+" was #"+row.rank+"; "+labels[1]+" was #"+pair.rank+".",
                chartEvidence:{metric:"positions",rows:[{label:labels[0],value:row.rank,sourceUrl:"https://www.wikidata.org/wiki/"+row.id},{label:labels[1],value:pair.rank,sourceUrl:"https://www.wikidata.org/wiki/"+pair.id}]},
                hint:"Number one is the highest chart position.",
            });
        }
        const next = rows.find(r => r.id === row.id && Date.parse(r.date)-Date.parse(row.date)===7*86400000);
        if (next && next.rank !== rank) result.push({...base,id:row.id+":"+row.date+":movement",category:"Chart movement",
            prompt:"Did “"+row.title+"” climb or fall from "+row.date+" to "+next.date+"?",
            choices:shuffled(["Climbed","Fell"],random),answer:next.rank<rank?"Climbed":"Fell",chartEvidence:{metric:"positions",rows:[{label:row.date,value:rank},{label:next.date,value:next.rank}]},
            explanation:"It moved from #"+rank+" to #"+next.rank+".",
            source:"Billboard Hot 100 · "+row.date+" to "+next.date+" · via Wikidata",sourceUrl:"https://www.wikidata.org/wiki/"+row.id,
            hint:"One is the highest possible rank.",
        });
    }
    return result;
}
