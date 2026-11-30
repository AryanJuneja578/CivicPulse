import { useEffect, useState } from "react";
import api from "../services/api";

export default function Notifications() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get("/notifications", { signal: controller.signal })
      .then(({ data }) => setEvents(data.notifications))
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);
  return <main className="dashboard-page">
    <h1>Complaint updates</h1>
    {error ? <p role="alert">{error}</p> : !events ? <p>Loading updates…</p> :
      !events.length ? <p>No complaint updates yet.</p> :
      <ul>{events.map(event => <li key={event._id}>
        <strong>{event.complaintId} · {event.title}</strong>
        <p>{event.message !== event.title && event.message}</p><time>{new Date(event.createdAt).toLocaleString()}</time>
      </li>)}</ul>}
  </main>;
}
