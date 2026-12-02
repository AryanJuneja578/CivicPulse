const About = () => {
  return (
    <main className="simple-page">
      <section className="simple-card">
        <span>CivicPulse</span>
        <h1>About the Project</h1>
        <p>
          CivicPulse is an intelligent civic issue prioritization and resolution
          tracking platform. It helps citizens submit civic issues with photo,
          location, and description. The system uses machine learning to classify
          problems and rules to calculate priority scores. It also detects duplicates, routes complaints,
          and tracks resolution.
        </p>

        <div className="feature-list">
          <p>Smart City + Civic Tech + Social Impact</p>
          <p>MERN Stack Software Project</p>
          <p>Priority Scoring + Duplicate Detection</p>
          <p>Public Heatmap + Role Dashboards</p>
        </div>
      </section>
    </main>
  );
};

export default About;
