import { Resolver } from "node:dns/promises";
import { request } from "node:https";
import ipaddr from "ipaddr.js";
import { parse } from "parse5";
import { RequestError } from "../../middleware/errors.js";
import { movieHttpsUrl } from "./movie-url.js";

const maxBytes = 512 * 1024;
const requestTimeout = 5000;
let activePreviews = 0;

async function publicAddress(url: URL, signal: AbortSignal) {
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  const cancel = () => resolver.cancel();
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const addresses = await resolver.resolve4(url.hostname);
    if (
      addresses.some((address) => ipaddr.parse(address).range() !== "unicast")
    ) {
      return undefined;
    }
    return addresses[0];
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

async function readPage(url: URL, signal: AbortSignal) {
  const address = await publicAddress(url, signal);
  if (!address) return null;
  return new Promise<{ html: string } | { redirect: string } | null>(
    (resolve, reject) => {
      // Connect to the checked address and verify TLS for the original hostname.
      const outgoing = request(
        url,
        {
          agent: false,
          family: 4,
          lookup: (_hostname, _options, callback) => callback(null, address, 4),
          signal,
          headers: {
            Accept: "text/html",
            "User-Agent": "Cubby-Movie-Preview/1.0",
          },
        },
        (response) => {
          const status = response.statusCode ?? 0;
          if (
            [301, 302, 303, 307, 308].includes(status) &&
            response.headers.location
          ) {
            resolve({ redirect: response.headers.location });
            response.destroy();
            return;
          }
          if (
            status !== 200 ||
            !/^text\/html(?:;|$)/i.test(response.headers["content-type"] ?? "")
          ) {
            resolve(null);
            response.destroy();
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("error", reject);
          response.on("aborted", () => resolve(null));
          response.on("data", (chunk: Buffer) => {
            chunks.push(chunk.subarray(0, maxBytes - size));
            size += chunk.byteLength;
            if (size >= maxBytes) {
              resolve({ html: Buffer.concat(chunks).toString("utf8") });
              response.destroy();
            }
          });
          response.on("end", () =>
            resolve({ html: Buffer.concat(chunks).toString("utf8") }),
          );
        },
      );
      outgoing.on("error", reject);
      outgoing.end();
    },
  );
}

export function posterFromHtml(html: string, page: URL) {
  const document = parse(html);
  const root = document.childNodes.find((node) => node.nodeName === "html");
  if (!root || !("childNodes" in root)) return null;
  const head = root.childNodes.find((node) => node.nodeName === "head");
  if (!head || !("childNodes" in head)) return null;
  const tags = [
    "og:image:secure_url",
    "og:image",
    "twitter:image",
    "twitter:image:src",
  ];
  for (const tag of tags) {
    for (const node of head.childNodes) {
      if (node.nodeName !== "meta" || !("attrs" in node)) continue;
      const label = node.attrs.find(
        ({ name }) => name === "property" || name === "name",
      );
      if (label?.value.toLowerCase() !== tag) continue;
      const content = node.attrs.find(({ name }) => name === "content")?.value;
      const poster = movieHttpsUrl(content?.trim(), page);
      if (poster) return poster.href;
    }
  }
  return null;
}

export async function findMoviePoster(source: URL) {
  if (activePreviews >= 4) {
    throw new RequestError(503, "Poster lookup is busy. Try again shortly.");
  }
  activePreviews++;
  const signal = AbortSignal.timeout(requestTimeout);
  try {
    let url = source;
    for (let redirects = 0; redirects <= 2; redirects++) {
      const page = await readPage(url, signal);
      if (!page) return null;
      if ("html" in page) {
        const poster = posterFromHtml(page.html, url);
        return poster && (await publicAddress(new URL(poster), signal))
          ? poster
          : null;
      }
      const next = movieHttpsUrl(page.redirect, url);
      if (!next) return null;
      url = next;
    }
    return null;
  } catch {
    return null;
  } finally {
    activePreviews--;
  }
}
