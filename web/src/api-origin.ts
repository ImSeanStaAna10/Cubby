/** Set for hosted builds. Local development reaches the API through Vite's proxy. */
const apiOrigin = import.meta.env.VITE_API_ORIGIN?.trim();

export const apiUrl = apiOrigin ? new URL("/api", apiOrigin).href : "/api";

/**
 * Starts the hosted API early, while the page loads or a visitor signs in. This
 * uses fetch because the sign-in page does not need Axios yet.
 */
export function wakeApi() {
  if (!apiOrigin) return;
  // The request that needs the API reports its own failure.
  void fetch(`${apiUrl}/health`).catch(() => {});
}
