import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Trends' };
export default meta;

export const LineChart: StoryObj = chartStory('line-chart');
export const AreaChart: StoryObj = chartStory('area-chart');
export const Streamgraph: StoryObj = chartStory('streamgraph');
export const LayerChart: StoryObj = chartStory('layer-chart');
export const Sparkline: StoryObj = chartStory('sparkline');
export const HorizonChart: StoryObj = chartStory('horizon-chart');
