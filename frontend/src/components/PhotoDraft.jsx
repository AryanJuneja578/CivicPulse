import { useEffect, useState } from "react";
import api from "../services/api";

export default function PhotoDraft({ file, onApply, hasDetails }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const payload = new FormData();
    payload.append("image", file);
    api.post("/ai/photo-draft", payload, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult(data.options);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [file, attempt]);

  if (dismissed) return null;
  const manualAction = (
    <button type="button" className="photo-draft-manual" onClick={() => setDismissed(true)}>
      Enter details myself
    </button>
  );
  return (
    <section className="full-field photo-draft" aria-label="Photo suggestions" aria-live="polite">
      {error ? (
        <>
          <p>{error}</p>
          <button type="button" className="secondary-btn" onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}>Retry photo analysis</button>
        </>
      ) : result === null ? (
        <p>Checking the photo for visible issues… You can also fill in the form below.</p>
      ) : result.length === 0 ? (
        <p>What issue are you reporting? The photo is unclear. Add a title and description below.</p>
      ) : (
        <>
          <h3>{result.length === 1 ? "Suggested issue" : "Which issue are you reporting?"}</h3>
          {result.map((draft) => (
            <div className="photo-draft-option" key={draft.subcategory}>
              <div className="photo-draft-heading">
                <strong>{draft.title}</strong>
                <span>{draft.category}</span>
              </div>
              <p>{draft.description}</p>
              <div className="photo-draft-actions">
                <button type="button" className="primary-btn" onClick={() => {
                  onApply(draft);
                  setDismissed(true);
                }}>{hasDetails ? "Replace details with draft" : "Use this draft"}</button>
                {result.length === 1 && manualAction}
              </div>
            </div>
          ))}
          {result.length > 1 && manualAction}
        </>
      )}
    </section>
  );
}
