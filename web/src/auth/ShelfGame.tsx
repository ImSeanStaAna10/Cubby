import { ArrowRight, Bookmark, FileText, Image, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import cubby from "../assets/cubby-logo.png";
import "./shelf-game.css";

const shelves = [
  { type: "photos", label: "Photos", Icon: Image },
  { type: "links", label: "Links", Icon: Bookmark },
  { type: "notes", label: "Notes", Icon: FileText },
] as const;
type Shelf = (typeof shelves)[number];

const finds = [
  { title: "A link to a cabin guide", shelf: "links" },
  { title: "A photo of the garden", shelf: "photos" },
  { title: "A handwritten packing list", shelf: "notes" },
  { title: "A snapshot of Cubby", shelf: "photos" },
] as const satisfies ReadonlyArray<{ title: string; shelf: Shelf["type"] }>;

function findAt(position: number) {
  return finds[position % finds.length] ?? finds[0];
}

export function ShelfGame() {
  const [attempt, setAttempt] = useState(0);
  const [sorted, setSorted] = useState(0);
  const [feedback, setFeedback] = useState("");
  const firstShelf = useRef<HTMLButtonElement>(null);
  const replay = useRef<HTMLButtonElement>(null);
  const complete = sorted === finds.length;
  const current = findAt(attempt + sorted);

  useEffect(() => {
    if (complete) replay.current?.focus();
    else if (attempt > 0 && sorted === 0) firstShelf.current?.focus();
  }, [attempt, complete, sorted]);

  function choose(shelf: Shelf) {
    if (shelf.type !== current.shelf) {
      setFeedback("Try another shelf. What kind of item is it?");
      return;
    }

    const next = findAt(attempt + sorted + 1);
    setFeedback(
      sorted + 1 === finds.length
        ? "You found a home for every item."
        : `Nice! Next up is ${next.title.toLowerCase()}.`,
    );
    setSorted(sorted + 1);
  }

  function playAgain() {
    setAttempt(attempt + 1);
    setSorted(0);
    setFeedback("");
  }

  return (
    <section
      className="shelf-game"
      id="shelf-game"
      aria-labelledby="shelf-game-title"
      tabIndex={-1}
    >
      <header className="shelf-game-header">
        <div>
          <h2 id="shelf-game-title">Sort Cubby’s shelf</h2>
          <p>Pick a shelf for each thing Cubby found.</p>
        </div>
        <span className="shelf-game-count">
          {sorted} / {finds.length} sorted
        </span>
      </header>
      <div className="shelf-game-board">
        {complete ? (
          <div className="shelf-game-finish">
            <img src={cubby} alt="" width={52} height={52} loading="lazy" />
            <strong>Shelf sorted!</strong>
            <div className="shelf-game-actions">
              <Link
                className="auth-primary"
                to="/signup"
                state={{ focusAccount: true }}
              >
                Create your own cabinet{" "}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <button
                className="shelf-game-again"
                type="button"
                ref={replay}
                onClick={playAgain}
              >
                <RotateCcw size={16} aria-hidden="true" /> Play again
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="shelf-game-find" key={current.title}>
              {current.title}
            </p>
            <div
              className="shelf-game-choices"
              role="group"
              aria-label="Choose a shelf"
            >
              {shelves.map((shelf, index) => (
                <button
                  className="shelf-game-shelf"
                  key={shelf.type}
                  ref={index === 0 ? firstShelf : undefined}
                  type="button"
                  data-shelf={shelf.type}
                  onClick={() => choose(shelf)}
                >
                  <shelf.Icon size={21} aria-hidden="true" />
                  {shelf.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <p className="shelf-game-feedback" role="status">
        {feedback}
      </p>
    </section>
  );
}
