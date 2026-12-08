<script>
  import { barChart } from '../../src/svelte';
  let data = $state.raw([{ x: 'a', y: 1 }]);
  export function grow() {
    data = [...data, { x: 'b', y: 2 }];
  }
</script>

<div use:barChart={{ label: 'Svelte bars', data, table: 'visible', animate: false }}></div>
