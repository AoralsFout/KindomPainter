import type { VirtualCountry } from '@/types/editor';

// 虚构国家名称部件
const NAME_STEMS = ['诺登', '瓦萨', '萨林', '卡斯特', '菲奥', '艾尔', '奥兰', '雷加', '德雷', '希尔', '兰格', '贝里', '维恩', '库拉', '梅尔'];
const NAME_SUFFIXES = ['兰', '西亚', '利亚', '联邦', '帝国', '王国', '公国', '同盟'];
const CAPITAL_SUFFIXES = ['城', '堡', '都', '港'];
const TERRAINS = ['山地高原', '沿海平原', '针叶林带', '荒漠丘陵', '温带草原', '群岛海域', '内陆盆地', '冻原苔地'];
// 国家代表色调色板:避开地形色,选鲜艳可区分的颜色
const COLORS = ['#d9604a', '#e89b3c', '#4a9e6f', '#4a7fe0', '#8a5fd6', '#c2558a', '#3faeae', '#a3723f'];

let seq = 0;

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const rand = (min: number, max: number): number => Math.floor(min + Math.random() * (max - min + 1));
const score = (): number => rand(35, 98);

// 生成一个虚拟国家,作为"选中对象"面板的占位数据
export function makeVirtualCountry(): VirtualCountry {
    seq += 1;
    const stem = pick(NAME_STEMS);
    const name = `${stem}${pick(NAME_SUFFIXES)}`;
    const capital = `${stem}${pick(CAPITAL_SUFFIXES)}`;
    return {
        id: `vc-${seq}`,
        name,
        capital,
        color: pick(COLORS),
        population: rand(200, 12000),
        area: rand(5, 900),
        cities: rand(3, 60),
        terrain: pick(TERRAINS),
        stability: score(),
        economy: score(),
        military: score(),
    };
}
