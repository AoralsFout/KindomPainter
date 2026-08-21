import { computed, ref } from 'vue';
import { DEFAULT_TERRAIN_SEED } from '@/domain/terrain';
import { createSeededNoise } from '@/terrain/noise';

const seed = ref(DEFAULT_TERRAIN_SEED);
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
