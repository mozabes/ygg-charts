import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Comparison' };
export default meta;

export const BarChart: StoryObj = chartStory('bar-chart');
export const LollipopChart: StoryObj = chartStory('lollipop-chart');
export const DumbbellChart: StoryObj = chartStory('dumbbell-chart');
export const SlopeChart: StoryObj = chartStory('slope-chart');
export const Waterfall: StoryObj = chartStory('waterfall');
export const BumpChart: StoryObj = chartStory('bump-chart');
export const DivergingBar: StoryObj = chartStory('diverging-bar');
