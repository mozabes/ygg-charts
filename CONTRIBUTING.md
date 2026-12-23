# Contributing

Thanks for your interest in `ygg-charts`!

This is a personal project that I build for myself, on my own timeline. Issues and pull requests are welcome, but I may take a while to answer, or say no.

## Issues

For a chart that draws wrong, the most useful report is the chart, its props and a little of the data, plus your browser and whether it was drawing with WebGPU or the Canvas 2D fallback.

## Pull requests

1. **Open an issue first** for anything large.
2. **One thing per pull request.**
3. **No runtime dependencies.** The core imports nothing, and each framework stays in its own wrapper.
4. **Draw it both ways.** A chart has to work with WebGPU and on the Canvas 2D fallback.
5. **Keep it readable without the picture.** A new chart needs its summary sentence, data table and keyboard readout.
6. **Add a test and a story.**

## Checks

CI runs these:

```bash
yarn typecheck
yarn lint
yarn test
```

The first test run needs `yarn playwright install chromium`. Part of `yarn typecheck` needs [ygg-ui](https://github.com/mozabes/ygg-ui) built at `../ygg-ui`.
