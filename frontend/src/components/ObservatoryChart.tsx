import { useEffect, useRef, useState } from "react";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { init, use, type EChartsCoreOption } from "echarts/core";

use([BarChart, LineChart, PieChart, AriaComponent, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

interface ChartProps {
    className: string;
    option: EChartsCoreOption;
}

export function ObservatoryChart({ className, option }: ChartProps) {
    const surface = useRef<HTMLDivElement>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const element = surface.current;
        if (!element) return;

        let chart: ReturnType<typeof init> | undefined;
        const dispose = () => {
            observer.disconnect();
            chart?.dispose();
            chart = undefined;
        };
        const reportFailure = (error: unknown) => {
            console.error("Observatory chart failed", error);
            setFailed(true);
            dispose();
        };
        const observer = new ResizeObserver(() => {
            try {
                chart?.resize();
            } catch (error) {
                reportFailure(error);
            }
        });

        try {
            chart = init(element, undefined, { renderer: "svg" });
            chart.setOption(option);
            observer.observe(element);
            setFailed(false);
        } catch (error) {
            reportFailure(error);
        }
        return dispose;
    }, [option]);

    return (
        <>
            <div className={className} ref={surface} style={failed ? { height: 0 } : undefined} />
            {failed && <p role="status">Chart unavailable. The underlying figures are still available.</p>}
        </>
    );
}
