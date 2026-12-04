export const smartAddEnabled =
  import.meta.env.VITE_SMART_ADD_ENABLED === "true" ||
  (import.meta.env.VITE_SMART_ADD_ENABLED !== "false" &&
    (import.meta.env.DEV || import.meta.env.MODE === "test"));

const useCloudflare = import.meta.env.VITE_SMART_ADD_PROVIDER === "cloudflare";

export const smartAddRequestTimeout = useCloudflare ? 110_000 : 25_000;
export const smartAddChatNotice = useCloudflare
  ? "Cloudflare AI processes the message and image you send. Review Cubby’s suggestions before saving."
  : "Google Gemini processes your message and image. Use samples without personal or confidential information.";
export const smartAddImageNotice = useCloudflare
  ? "Analyze sends this image to Cloudflare AI for optional suggestions."
  : "Analyze sends this image to Google Gemini for optional suggestions. Use sample images without personal or confidential information.";
