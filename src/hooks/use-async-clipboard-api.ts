import * as React from "react";

type ClipboardApi = {
  clipboard: Clipboard;
  ClipboardItem: typeof ClipboardItem;
};

// The type definitions expect that the API is always available. Browsers only
// provide it for secure origins, and some do not support it at all.
export const getAsyncClipboardApi = (): ClipboardApi | null => {
  if (
    typeof window === "undefined" ||
    typeof window.navigator.clipboard === "undefined" ||
    typeof window.navigator.clipboard.write === "undefined" ||
    typeof window.ClipboardItem === "undefined"
  ) {
    return null;
  }
  return {
    ClipboardItem: window.ClipboardItem,
    clipboard: navigator.clipboard,
  };
};

/**
 * React hook for feature detecting the AsyncClipboard API which allows copying blobs to the clipboard.
 * learn more here: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/write
 */
export const useAsyncClipboardApi = () => {
  const api = React.useMemo(() => getAsyncClipboardApi(), []);
  return api;
};
