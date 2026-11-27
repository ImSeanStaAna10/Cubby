import { isIP } from "node:net";

export function movieHttpsUrl(value: unknown, base?: URL) {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 2048 ||
    /[\s\\\p{Cc}\p{Cf}]/u.test(value)
  )
    return null;
  if (!base && !/^https:\/\/[^/?#@]+/i.test(value)) return null;
  const url = URL.parse(value, base);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    url.href.length > 2048 ||
    !url.hostname.includes(".") ||
    url.hostname.startsWith("[") ||
    isIP(url.hostname) ||
    url.hostname.endsWith(".") ||
    /\.(local|localhost|internal)$/i.test(url.hostname)
  ) {
    return null;
  }
  return url;
}
