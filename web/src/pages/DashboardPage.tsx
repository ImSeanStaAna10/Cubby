import { Archive, Bookmark, Clock3 } from "lucide-react";

import cabinetMascot from "../assets/cubby-cabinet.webp";
import { PageHeader } from "../components/PageHeader";

export function DashboardPage() {
  return (
    <div className="space-y-7 sm:space-y-9">
      <PageHeader
        title="Dashboard"
        description="A little place for everything you want to keep."
      />

      <section className="cabinet-panel" aria-labelledby="cabinet-heading">
        <div className="cabinet-copy">
          <div className="section-label">
            <Archive aria-hidden="true" size={19} />
            <h2 id="cabinet-heading">Your cabinets</h2>
          </div>
          <p className="cabinet-empty-title">No cabinets yet</p>
          <p className="cabinet-description">
            Cabinets give your photos, bookmarks, and notes a home.
          </p>
        </div>
        <div className="mascot-frame">
          <img src={cabinetMascot} alt="" width={384} height={384} />
        </div>
      </section>

      <section className="content-panel" aria-labelledby="recent-heading">
        <div className="panel-heading">
          <span className="section-icon" aria-hidden="true">
            <Clock3 size={21} />
          </span>
          <h2 id="recent-heading">Recent entries</h2>
        </div>
        <div className="recent-empty">
          <Bookmark aria-hidden="true" size={19} />
          <p>Your saved items will appear here.</p>
        </div>
      </section>
    </div>
  );
}
