function channelLuminance(channel: number): number {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
    if (!/^#[\da-f]{6}$/i.test(hex)) throw new TypeError('颜色必须是六位十六进制值');
    const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
    return 0.2126 * channelLuminance(channels[0]!)
        + 0.7152 * channelLuminance(channels[1]!)
        + 0.0722 * channelLuminance(channels[2]!);
}

export function contrastRatio(first: string, second: string): number {
    const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
    return (lighter! + 0.05) / (darker! + 0.05);
}
