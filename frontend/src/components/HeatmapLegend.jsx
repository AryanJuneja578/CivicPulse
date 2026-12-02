const HeatmapLegend = () => {
  return (
    <div className="heatmap-legend">
      <h3>Heatmap density</h3>

      <div className="legend-row">
        <span className="legend-dot red-dot"></span>
        <div>
          <strong>High concentration</strong>
          <p>Higher-priority reports contribute more heat.</p>
        </div>
      </div>

      <div className="legend-row">
        <span className="legend-dot yellow-dot"></span>
        <div>
          <strong>Medium concentration</strong>
        </div>
      </div>

      <div className="legend-row">
        <span className="legend-dot green-dot"></span>
        <div>
          <strong>Low concentration</strong>
        </div>
      </div>
    </div>
  );
};

export default HeatmapLegend;
