import type { Theme, Tokens, WorldId } from '../themes/presets';

const SANS = '-apple-system, "Segoe UI", system-ui, Roboto, "Helvetica Neue", sans-serif';
const MONO = '"JetBrains Mono", "Cascadia Code", Menlo, Consolas, ui-monospace, monospace';

const base: Tokens = {
  bg: '#ffffff', surface: '#f2f3f5', text: '#262626', muted: '#595959', accent: '#0a66d8',
  border: '#e3e4e8', codeBg: '#f5f6f7', font: SANS, monoFont: MONO,
  size: '15px', line: 1.6, width: '100ch', radius: '10px', space: '8px',
};

/** Codeforces worlds. Ids are stable: they are saved in per-site prefs. */
export const WORLD_PRESETS: Theme[] = [
  { id: 'world-leetcode', name: 'LeetCode', world: 'leetcode', tokens: base },
  {
    id: 'world-pixel',
    name: 'Pixel Quest',
    world: 'pixel',
    tokens: {
      ...base,
      bg: '#14182e', surface: '#1f2547', text: '#f4f0e1', muted: '#b4b0cf', accent: '#ffcc33',
      border: '#4a54a8', codeBg: '#0d1022', font: MONO, size: '15px', line: 1.75, width: '84ch', radius: '0px',
    },
  },
  {
    id: 'world-arcade',
    name: 'Arcade 3D',
    world: 'arcade',
    tokens: {
      ...base,
      bg: '#0b0221', surface: '#1a0b3d', text: '#f3e9ff', muted: '#c3b2e3', accent: '#2ef2ff',
      border: '#ff2bd6', codeBg: '#12052b', size: '16px', line: 1.7, width: '84ch', radius: '14px',
    },
  },
];

export function getWorldPreset(id: string): Theme | undefined {
  return WORLD_PRESETS.find((t) => t.id === id);
}

export const WORLD_IDS: WorldId[] = ['leetcode', 'pixel', 'arcade'];
