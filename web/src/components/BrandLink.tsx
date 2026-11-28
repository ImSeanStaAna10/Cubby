import { Link } from "react-router-dom";
import cubbyLogo from "../assets/cubby-logo.png";

export function BrandLink({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="app-brand" aria-label="Cubby home">
      <img
        className="brand-icon"
        src={cubbyLogo}
        alt=""
        width={96}
        height={96}
      />
      Cubby
    </Link>
  );
}
