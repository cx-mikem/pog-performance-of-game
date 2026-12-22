// jsdom has no canvas. The overlay draws without its charts then; real charts are in the browser suite.
HTMLCanvasElement.prototype.getContext = () => null;
