import type { Target } from "../api/capsuleInsights";
import { usePanelWidth } from "../hooks/usePanelWidth";
import { formatListeningTime } from "../utils/capsuleDate";

export const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface HeatmapProps {
    values: number[][];
    maximum: number;
    onOpen: (target: Target) => void;
}

export function ListeningHeatmap({ values, maximum, onOpen }: HeatmapProps) {
    const { ref, width } = usePanelWidth();
    const columns = width >= 840 ? 24 : width >= 480 ? 12 : 6;

    return (
        <div ref={ref} className="lab-heatmap">
            {Array.from({ length: 24 / columns }, (_, block) => {
                const start = block * columns;
                const hours = Array.from({ length: columns }, (_, index) => start + index);
                return (
                    <table key={start} className="lab-heat" aria-label={`Listening from ${start}:00`}>
                        <thead>
                            <tr>
                                <th scope="col">Hour</th>
                                {hours.map(hour => (
                                    <th scope="col" key={hour}>{String(hour).padStart(2, "0")}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {values.map((row, day) => (
                                <tr key={day}>
                                    <th scope="row">{days[day]}</th>
                                    {hours.map(hour => {
                                        const duration = formatListeningTime(row[hour]);
                                        const opacity = 0.08 + 0.84 * row[hour] / maximum;
                                        return (
                                            <td key={hour}>
                                                <button
                                                    type="button"
                                                    title={duration}
                                                    aria-label={`${days[day]} ${hour}:00, ${duration}`}
                                                    style={{ background: `rgba(255,180,145,${opacity})` }}
                                                    onClick={() => onOpen({ artist: "", weekday: day, hour })}
                                                />
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                );
            })}
        </div>
    );
}
