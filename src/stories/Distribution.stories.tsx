import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Distribution' };
export default meta;

export const Histogram: StoryObj = chartStory('histogram');
export const DensityPlot: StoryObj = chartStory('density-plot');
export const BoxPlot: StoryObj = chartStory('box-plot');
export const ViolinPlot: StoryObj = chartStory('violin-plot');
export const Beeswarm: StoryObj = chartStory('beeswarm');
