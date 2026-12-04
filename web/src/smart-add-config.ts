export const smartAddEnabled =
  import.meta.env.VITE_SMART_ADD_ENABLED === "true" ||
  (import.meta.env.VITE_SMART_ADD_ENABLED !== "false" &&
    (import.meta.env.DEV || import.meta.env.MODE === "test"));
