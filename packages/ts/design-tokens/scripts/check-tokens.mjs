import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/generated/tokens.css', import.meta.url), 'utf8');
const required = ['background', 'foreground', 'card', 'popover', 'primary', 'secondary', 'accent', 'muted', 'destructive', 'border', 'input', 'ring', 'sidebar-background', 'badge-success-background'];
const missing = required.filter((name) => !css.includes(`--${name}:`));
if (missing.length) throw new Error(`Missing semantic tokens: ${missing.join(', ')}`);
if (!css.includes('.dark {')) throw new Error('Missing dark theme');
if (css.includes('--studio-')) throw new Error('Unreviewed studio token found');
console.log(`✓ ${required.length} semantic token groups and dark theme verified`);
