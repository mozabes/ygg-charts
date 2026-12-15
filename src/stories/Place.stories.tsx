import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Place' };
export default meta;

export const MapChart: StoryObj = chartStory('map-chart');
