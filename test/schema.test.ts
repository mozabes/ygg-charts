import { expect, it } from 'vitest';
import { common, own, propType, type Prop } from '../scripts/props';
import { chartProps, commonProps } from '../src/schema';

const types = (props: Prop[]) => Object.fromEntries(props.map((p) => [p.name, propType(p)]));

it('src/schema.ts matches the prop types (run `yarn docs` if not)', () => {
  expect(commonProps).toEqual(types(common));
  expect(chartProps).toEqual(Object.fromEntries(Object.entries(own).map(([name, props]) => [name, types(props)])));
}, 60_000);
