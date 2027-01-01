import { usePersistedState } from "./use-persisted-state";

/** The password the DM used for logging in within this browser. */
export const useDmPassword = () =>
  usePersistedState<string>("dmPassword", {
    encode: (value) => JSON.stringify(value),
    decode: (value) => {
      try {
        if (typeof value === "string") {
          const parsedValue = JSON.parse(value);
          if (typeof parsedValue === "string") {
            return parsedValue;
          }
        }
      } catch {}
      return "";
    },
  });
