import createVerovioModule from 'verovio/wasm';
import {VerovioToolkit} from 'verovio/esm';

let toolkitPromise;

export function getVerovioToolkit() {
  if (!toolkitPromise) {
    toolkitPromise = createVerovioModule().then((module) => new VerovioToolkit(module));
  }

  return toolkitPromise;
}
