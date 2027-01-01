// polyfill for browsers that do not support OffscreenCanvas
if (!window.OffscreenCanvas) {
  class OffscreenCanvasPolyfill {
    constructor(width: number, height: number) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      return Object.assign(canvas, {
        convertToBlob: () =>
          new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((blob) =>
              blob ? resolve(blob) : reject(new Error("Could not create blob."))
            );
          }),
      });
    }
  }

  window.OffscreenCanvas =
    OffscreenCanvasPolyfill as unknown as typeof OffscreenCanvas;
}

export {};
