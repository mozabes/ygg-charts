import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Parts' };
export default meta;

export const DonutChart: StoryObj = chartStory('donut-chart');
export const Treemap: StoryObj = chartStory('treemap');
export const Sunburst: StoryObj = chartStory('sunburst');
export const RoseChart: StoryObj = chartStory('rose-chart');
