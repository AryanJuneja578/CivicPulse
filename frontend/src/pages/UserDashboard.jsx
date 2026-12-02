import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FilePlus2, ShieldCheck } from "lucide-react";
import useAuth from "../hooks/useAuth";
import DashboardStats from "../components/DashboardStats";
import StatusBadge from "../components/StatusBadge";
import { getMyComplaints } from "../services/complaintService";

function LatestComplaint() {
  const [result, setResult] = useState({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    getMyComplaints({ signal: controller.signal }).then(
      ({ complaints }) => {
        if (!controller.signal.aborted) {
          setResult({ status: "ready", complaint: complaints[0] });
        }
      },
      () => {
        if (!controller.signal.aborted) setResult({ status: "error" });
      }
    );
    return () => controller.abort();
  }, []);

  const { complaint, status } = result;
  const updated = complaint?.updatedAt || complaint?.createdAt;
  return (
    <section className="dashboard-card latest-complaint" aria-live="polite">
      <h2>Your latest complaint</h2>
      {status === "loading" && <p>Loading your latest complaint…</p>}
      {status === "error" && <p>Your latest complaint couldn’t be loaded. <Link to="/my-complaints">Open my complaints</Link></p>}
      {status === "ready" && !complaint && <p>After you report an issue, its status and updates will appear here.</p>}
      {complaint && (
        <>
          <span className="complaint-id">{complaint.complaintId}</span>
          <h3><Link to={`/complaints/${complaint._id}`}>{complaint.title}</Link></h3>
          <div className="latest-complaint-meta">
            <StatusBadge status={complaint.status} />
            {updated && (
              <p>Last updated <time dateTime={updated}>
                {new Date(updated).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </time></p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

const UserDashboard = () => {
  const { user } = useAuth();

  const stats = [
    { label: "Trust Score", value: user?.trustScore ?? 50, icon: <ShieldCheck /> },
    { label: "Total Reports", value: user?.totalReports || 0, icon: <FilePlus2 /> },
  ];

  return (
    <main className="dashboard-page citizen-dashboard">
      <section className="dashboard-header">
        <div>
          <span>Citizen Dashboard</span>
          <h1>Hello, {user?.name}</h1>
          <p>Report, track, and verify civic issues from one dashboard.</p>
        </div>

        <Link to="/report-issue" className="primary-btn">
          Report New Issue
        </Link>
      </section>

      <section className="dashboard-grid">
        <LatestComplaint key={user?._id} />
        <div className="dashboard-card">
          <h2>Quick Actions</h2>
          <div className="quick-actions">
            <Link to="/my-complaints">My complaints</Link>
            <Link to="/track-complaint">Track complaint</Link>
            <Link to="/map">View public heatmap</Link>
          </div>
        </div>

      </section>
      <DashboardStats stats={stats} />
    </main>
  );
};

export default UserDashboard;
