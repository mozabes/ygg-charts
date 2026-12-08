import { cpSync } from 'node:fs';
cpSync('src/themes', 'dist/themes', { recursive: true });
