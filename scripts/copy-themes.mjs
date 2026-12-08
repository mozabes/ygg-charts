import { cpSync } from 'node:fs';

cpSync('src/charts.css', 'dist/charts.css');
cpSync('src/themes', 'dist/themes', { recursive: true });
