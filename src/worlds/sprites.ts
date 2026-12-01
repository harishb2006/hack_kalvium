/** Original 12×12 pixel sprites for Pixel Quest. Each char is a palette key; '.' is transparent. */
export type Sprite = { rows: string[]; palette: Record<string, string> };

const OUTLINE = '#10101c';

export const HERO: Sprite = {
  palette: { K: OUTLINE, H: '#9aa5b1', S: '#f2c48d', E: OUTLINE, B: '#3b6fe0', b: '#264da8', Y: '#ffcc33', L: '#5b3a1e' },
  rows: [
    '...KKKKK....',
    '..KHHHHHK...',
    '..KHSSSHK...',
    '..KSESESK..Y',
    '...KSSSK...Y',
    '..KBBBBBK..Y',
    '.KBBbBBbBK.Y',
    '.KSBBBBBSKKL',
    '..KBBBBBK...',
    '..KbK.KbK...',
    '..KLK.KLK...',
    '..KKK.KKK...',
  ],
};

export const SLIME: Sprite = {
  palette: { K: OUTLINE, G: '#4ade80', g: '#22a85a', W: '#e9fff1', E: OUTLINE },
  rows: [
    '............',
    '............',
    '.....KK.....',
    '....KGGK....',
    '...KGGWGK...',
    '..KGGGGWGK..',
    '.KGGEGGEGGK.',
    '.KGGEGGEGGK.',
    'KGGGGGGGGGGK',
    'KgGGGKKGGGgK',
    'KggggggggggK',
    '.KKKKKKKKKK.',
  ],
};

export const GOLEM: Sprite = {
  palette: { K: OUTLINE, R: '#8b93a1', r: '#5f6672', M: '#62c370', E: '#ffcc33' },
  rows: [
    '...KKKKKK...',
    '..KRRRRRRK..',
    '..KRERRERK..',
    '..KRRRRRRK..',
    'KKKrRRRRrKKK',
    'KRRKRRMRKRRK',
    'KRRKRRRRKRRK',
    'KrrKRMRRKrrK',
    '.KKKRRRRKKK.',
    '...KRrrRK...',
    '..KRRKKRRK..',
    '..KKK..KKK..',
  ],
};

export const DRAGON: Sprite = {
  palette: { K: OUTLINE, D: '#ef4444', d: '#a51d2d', Y: '#ffcc33', W: '#fff4e0', F: '#ff8a1f' },
  rows: [
    '.KK......KK.',
    'KdDK....KDdK',
    'KDDDKKKKDDDK',
    '.KDDDDDDDDK.',
    '..KDYDDYDK..',
    '..KDDDDDDKFF',
    '.KDDWDWDDDFY',
    'KdDDDDDDDKFF',
    'KddDDDDDDK..',
    '.KdDDDDDdK..',
    '..KDK..KDK..',
    '..KKK..KKK..',
  ],
};

export type Monster = { name: string; sprite: Sprite };

/** Problem rating → the monster that guards it. */
export function monsterFor(rating: number | null): Monster {
  if (rating !== null && rating > 1900) return { name: 'Elder Dragon', sprite: DRAGON };
  if (rating !== null && rating > 1200) return { name: 'Stone Golem', sprite: GOLEM };
  return { name: 'Slime', sprite: SLIME };
}

export function drawSprite(canvas: HTMLCanvasElement, sprite: Sprite, scale: number): void {
  const size = sprite.rows.length;
  canvas.width = size * scale;
  canvas.height = size * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  sprite.rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = sprite.palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    });
  });
}
