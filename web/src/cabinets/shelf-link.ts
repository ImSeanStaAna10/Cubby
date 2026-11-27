type ShelfLink = {
  href: string;
  hostname: string;
  title: string;
};

function readPathTitle({ pathname, hostname }: URL) {
  const lastSegment = pathname.replace(/\/+$/, "").split("/").at(-1);
  if (!lastSegment) return hostname;

  try {
    const title = decodeURIComponent(lastSegment)
      .replace(/\.html?$/i, "")
      .replace(/[-_]+/g, " ")
      .trim();
    if (!/^[\p{L}\p{M}\p{N} ]+$/u.test(title) || !/\p{L}/u.test(title)) {
      return hostname;
    }

    return title.replace(/^\p{L}/u, (letter) => letter.toUpperCase());
  } catch {
    return hostname;
  }
}

export function readShelfLink(name: string): ShelfLink | null {
  const scheme = /^https?:\/\//i.exec(name);
  if (!scheme || /[\s\\\p{Cc}\p{Cf}]/u.test(name)) return null;

  const authority = name.slice(scheme[0].length).split(/[/?#]/, 1)[0];
  if (!authority || authority.includes("@")) return null;

  try {
    const url = new URL(name);
    return {
      href: url.href,
      hostname: url.hostname,
      title: readPathTitle(url),
    };
  } catch {
    return null;
  }
}
