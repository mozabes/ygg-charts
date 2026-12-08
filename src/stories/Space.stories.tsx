import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/3D' };
export default meta;

export const SurfacePlot: StoryObj = chartStory('surface-plot');
export const PointCloud: StoryObj = chartStory('point-cloud');
