const { complaintScope } = require("../services/access");
const {
  getSummaryStats,
  getCategoryWiseStats,
  getStatusWiseStats,
  getUrgencyWiseStats,
  getDepartmentWiseStats,
  getAreaWiseStats,
  getRecentComplaints,
  getPriorityScoreStats,
} = require("../services/analyticsService");

const getAnalyticsSummary = async (req, res, next) => {
  try {
    const summary = await getSummaryStats(complaintScope(req.user));

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    next(error);
  }
};

const getDashboardAnalytics = async (req, res, next) => {
  try {
    const [
      summary,
      categoryWise,
      statusWise,
      urgencyWise,
      departmentWise,
      areaWise,
      priorityScoreStats,
      recentComplaints,
    ] = await Promise.all([
      getSummaryStats(complaintScope(req.user)),
      getCategoryWiseStats(complaintScope(req.user)),
      getStatusWiseStats(complaintScope(req.user)),
      getUrgencyWiseStats(complaintScope(req.user)),
      getDepartmentWiseStats(complaintScope(req.user)),
      getAreaWiseStats(complaintScope(req.user)),
      getPriorityScoreStats(complaintScope(req.user)),
      getRecentComplaints(8, complaintScope(req.user)),
    ]);

    return res.status(200).json({
      success: true,
      dashboard: {
        summary,
        categoryWise,
        statusWise,
        urgencyWise,
        departmentWise,
        areaWise,
        priorityScoreStats,
        recentComplaints,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getCategoryAnalytics = async (req, res, next) => {
  try {
    const data = await getCategoryWiseStats(complaintScope(req.user));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getStatusAnalytics = async (req, res, next) => {
  try {
    const data = await getStatusWiseStats(complaintScope(req.user));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getUrgencyAnalytics = async (req, res, next) => {
  try {
    const data = await getUrgencyWiseStats(complaintScope(req.user));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getDepartmentAnalytics = async (req, res, next) => {
  try {
    const data = await getDepartmentWiseStats(complaintScope(req.user));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getAreaAnalytics = async (req, res, next) => {
  try {
    const data = await getAreaWiseStats(complaintScope(req.user));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getRecentComplaintAnalytics = async (req, res, next) => {
  try {
    const limit = req.query.limit || 10;
    const complaints = await getRecentComplaints(limit, complaintScope(req.user));

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAnalyticsSummary,
  getDashboardAnalytics,
  getCategoryAnalytics,
  getStatusAnalytics,
  getUrgencyAnalytics,
  getDepartmentAnalytics,
  getAreaAnalytics,
  getRecentComplaintAnalytics,
};