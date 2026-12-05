import cottage from "../assets/cubby-cottage.webp";
import cottageMobile from "../assets/cubby-cottage-mobile.webp";
import cottageNight from "../assets/cubby-cottage-night.webp";
import cottageNightMobile from "../assets/cubby-cottage-night-mobile.webp";
import { useTheme } from "../theme/theme-context";

const cottageArt = {
  light: { desktop: cottage, mobile: cottageMobile },
  dark: { desktop: cottageNight, mobile: cottageNightMobile },
};

export function CottageArtwork({
  className,
  sizes,
  loading = "eager",
}: {
  className: string;
  sizes: string;
  loading?: "eager" | "lazy";
}) {
  const { theme } = useTheme();
  const { desktop, mobile } = cottageArt[theme];

  return (
    <img
      className={className}
      src={desktop}
      srcSet={mobile + " 640w, " + desktop + " 1080w"}
      sizes={sizes}
      alt=""
      width={1080}
      height={720}
      loading={loading}
      decoding="async"
      fetchPriority={loading === "eager" ? "high" : undefined}
    />
  );
}
