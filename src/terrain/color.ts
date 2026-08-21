export type Rgb = readonly [red: number, green: number, blue: number];

type ColorStop = readonly [position: number, color: Rgb];

const WATER_STOPS: readonly ColorStop[] = [
    [0, [8, 40, 85]],
    [0.5, [20, 78, 122]],
    [0.9, [38, 124, 166]],
];

const LAND_STOPS: readonly ColorStop[] = [
    [0, [230, 220, 170]],
    [0.15, [120, 176, 96]],
    [0.35, [168, 168, 108]],
    [0.6, [140, 134, 112]],
    [0.85, [198, 198, 202]],
    [1, [248, 250, 252]],
];

export function elevationToRgb(height: number, seaLevel: number): Rgb {
    const sea = Math.min(0.999, Math.max(0.001, seaLevel));
    const clampedHeight = Math.max(0, Math.min(1, height));

    if (clampedHeight <= sea) {
        return sampleColor(WATER_STOPS, clampedHeight / sea);
    }

    return sampleColor(LAND_STOPS, (clampedHeight - sea) / (1 - sea));
}

function sampleColor(stops: readonly ColorStop[], position: number): Rgb {
    for (let index = 1; index < stops.length; index++) {
        const next = stops[index]!;
        if (position <= next[0]) {
            const previous = stops[index - 1]!;
            const amount = (position - previous[0]) / (next[0] - previous[0]);
            return interpolate(previous[1], next[1], amount);
        }
    }

    return stops[stops.length - 1]![1];
}

function interpolate(from: Rgb, to: Rgb, amount: number): Rgb {
    return [
        Math.round(from[0] + (to[0] - from[0]) * amount),
        Math.round(from[1] + (to[1] - from[1]) * amount),
        Math.round(from[2] + (to[2] - from[2]) * amount),
    ];
}
