import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Parts' };
export default meta;

export const DonutChart: StoryObj = chartStory('donut-chart');
export const Treemap: StoryObj = chartStory('treemap');
export const Sunburst: StoryObj = chartStory('sunburst');
export const RoseChart: StoryObj = chartStory('rose-chart');
export const IcicleChart: StoryObj = chartStory('icicle-chart');
export const MarimekkoChart: StoryObj = chartStory('marimekko-chart');
export const WaffleChart: StoryObj = chartStory('waffle-chart');
export const CirclePacking: StoryObj = chartStory('circle-packing');
