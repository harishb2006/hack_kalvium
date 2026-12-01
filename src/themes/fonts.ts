/** Font choices offered by the Theme Studio. Values must pass the font validator in ai/schema.ts. */
export type FontChoice = { label: string; value: string };

export const FONT_CHOICES: FontChoice[] = [
  { label: 'System sans', value: 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif' },
  { label: 'Humanist', value: '"Segoe UI", Candara, "Trebuchet MS", sans-serif' },
  { label: 'Readable (Atkinson)', value: '"Atkinson Hyperlegible", Verdana, sans-serif' },
  { label: 'Book serif', value: 'Charter, "Iowan Old Style", Georgia, Cambria, serif' },
  { label: 'Classic serif', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Monospace (coder)', value: '"JetBrains Mono", "Cascadia Code", ui-monospace, Consolas, monospace' },
];

export const MONO_CHOICES: FontChoice[] = [
  { label: 'JetBrains / Cascadia', value: '"JetBrains Mono", "Cascadia Code", ui-monospace, Consolas, monospace' },
  { label: 'Fira Code', value: '"Fira Code", "Cascadia Code", ui-monospace, monospace' },
  { label: 'Source Code Pro', value: '"Source Code Pro", Consolas, ui-monospace, monospace' },
  { label: 'Menlo / Consolas', value: 'Menlo, Monaco, Consolas, "Courier New", monospace' },
];
