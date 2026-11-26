import { Archive } from "lucide-react";
import { Link } from "react-router-dom";

export function BrandLink({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="app-brand" aria-label="Cubby home">
      <span className="brand-icon" aria-hidden="true">
        <Archive size={23} strokeWidth={2.3} />
      </span>
      Cubby
    </Link>
  );
}
