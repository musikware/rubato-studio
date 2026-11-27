import createVerovioModule from "verovio";

let toolkitPromise;

export function getVerovioToolkit() {
  if (!toolkitPromise) {
    toolkitPromise = createVerovioModule().then((module) => {
      return new module.toolkit();
    });
  }

  return toolkitPromise;
}
