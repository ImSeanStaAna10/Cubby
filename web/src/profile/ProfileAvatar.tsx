import { useState } from "react";
import "./profile-avatar.css";

function Portrait({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? null : (
    <img src={url} alt="" onError={() => setFailed(true)} />
  );
}

export function ProfileAvatar({
  displayName,
  email,
  url,
}: {
  displayName: string | null;
  email: string;
  url: string | null;
}) {
  const words = (displayName ?? email.split("@")[0] ?? "")
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  const first = words[0] ?? "";
  const last = words.at(-1) ?? "";
  const initials =
    words.length > 1
      ? ([...first][0] ?? "") + ([...last][0] ?? "")
      : [...first].slice(0, 2).join("");

  return (
    <span className="profile-avatar" aria-hidden="true">
      {initials.toLocaleUpperCase() || "C"}
      {url && <Portrait key={url} url={url} />}
    </span>
  );
}
