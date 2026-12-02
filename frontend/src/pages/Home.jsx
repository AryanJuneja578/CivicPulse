import { Link } from "react-router-dom";
import {
  AlertTriangle,
  FilePlus2,
  BarChart3,
  Brain,
  CheckCircle2,
  MapPinned,
  Route,
  SearchCheck,
  ShieldCheck,
} from "lucide-react";
import useAuth from "../hooks/useAuth";
import { getDashboardPathByRole, USER_ROLES } from "../utils/rolePermissions";

const Home = () => {
  const { isAuthenticated, user } = useAuth();
  const isStaff = isAuthenticated && user.role !== USER_ROLES.CITIZEN;
  return (
    <main>
      <section className="home-hero">
        <div className="hero-content">
          <h1>
            Report a local issue. <span>Track its progress.</span>
          </h1>

          <p>
            From a broken streetlight to a blocked drain, tell us what needs
            attention and where. Follow your complaint through to resolution.
          </p>

          <div className="hero-actions">
            <Link to={isStaff ? getDashboardPathByRole(user.role) : "/report-issue"} className="primary-btn">
              {isStaff ? "Open dashboard" : <><FilePlus2 size={18} /> Report an issue</>}
            </Link>
            <Link to="/track-complaint" className="secondary-btn">
              <SearchCheck size={18} /> Track a complaint
            </Link>
          </div>

        </div>

        <div className="hero-panel">
          <div className="panel-top">
            <p>Example complaint · Electrical hazard</p>
          </div>

          <div className="ai-score-card">
            <div>
              <small>AI Priority Score</small>
              <h2>92/100</h2>
            </div>
            <span>Critical</span>
          </div>

          <div className="mini-timeline">
            <div>
              <CheckCircle2 size={18} />
              Complaint submitted
            </div>
            <div>
              <Brain size={18} />
              AI classified as Electrical Hazard
            </div>
            <div>
              <Route size={18} />
              Routed to Streetlight & Electricity
            </div>
            <div>
              <AlertTriangle size={18} />
              Escalation timer active
            </div>
          </div>
        </div>
      </section>

      <section className="features-section">
        <div className="section-heading">
          <span>Why CivicPulse?</span>
          <h2>Not just a complaint portal</h2>
          <p>
            It understands, prioritizes, routes, verifies, and escalates civic
            complaints intelligently.
          </p>
        </div>

        <div className="features-grid">
          <div className="feature-card">
            <Brain />
            <h3>AI Priority Engine</h3>
            <p>Automatically detects urgency and gives a smart priority score.</p>
          </div>

          <div className="feature-card">
            <ShieldCheck />
            <h3>Duplicate Detection</h3>
            <p>Similar nearby reports are flagged for administrative review.</p>
          </div>

          <div className="feature-card">
            <MapPinned />
            <h3>Public Heatmap</h3>
            <p>Shows area-wise civic issue hotspots using map markers.</p>
          </div>

          <div className="feature-card">
            <BarChart3 />
            <h3>Role Dashboards</h3>
            <p>Citizen, department, and admin dashboards.</p>
          </div>
        </div>
      </section>
    </main>
  );
};

export default Home;
