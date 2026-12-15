/** Writes src/schema.ts, which `checkSpec` uses to check props. Runs before anything that imports the library. */
import { writeFileSync } from 'node:fs';
import { common, own, propType, type Prop } from './props';

const types = (props: Prop[]) => `{ ${props.map((p) => `${p.name}: ${JSON.stringify(propType(p)).replace(/"/g, "'")}`).join(', ')} }`;

writeFileSync(
  'src/schema.ts',
  `/** Written by \`yarn docs\` from the prop types. Don't edit. */
import type { PropType } from './fields';

export const commonProps: Record<string, PropType> = ${types(common)};

export const chartProps: Record<string, Record<string, PropType>> = {
${Object.entries(own).map(([name, props]) => `  ${name}: ${types(props)},`).join('\n')}
};
`,
);
console.log(`schema: ${Object.keys(own).length} charts`);
