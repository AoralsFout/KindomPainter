import { computed, ref } from 'vue';
import { createSeededNoise } from '@/terrain/noise';

const seed = ref('1145141919810');
const noise = computed(() => createSeededNoise(seed.value));

export function useTerrainSeed() {
    const randomizeSeed = () => {
        seed.value = String(Math.floor(Math.random() * 1_000_000_000));
    };

    return {
        seed,
        noise,
        randomizeSeed,
    };
}
