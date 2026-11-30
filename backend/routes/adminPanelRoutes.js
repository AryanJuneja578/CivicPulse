const express = require("express");

const {
  getAdminComplaints,
  getAdminComplaintDetails,
  updateComplaintByAdmin,
  getAdminDepartments,
} = require("../controllers/adminPanelController");
const {
  getAllUsersForAdmin,
  updateUserByAdmin,
  getDepartmentManagement,
  createDepartmentByAdmin,
  updateDepartmentByAdmin,
  getAdminStats,
} = require("../controllers/superAdminPanelController");

const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { USER_ROLES } = require("../constants/userRoles");

const router = express.Router();

router.get("/test", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Admin panel routes working",
  });
});

router.get(
  "/complaints",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminComplaints
);

router.get(
  "/complaints/:id",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminComplaintDetails
);

router.put(
  "/complaints/:id",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  updateComplaintByAdmin
);

router.get(
  "/departments",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  getAdminDepartments
);

router.get("/stats", protect, authorizeRoles(USER_ROLES.ADMIN), getAdminStats);

router.get(
  "/users",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  getAllUsersForAdmin
);

router.put(
  "/users/:id",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  updateUserByAdmin
);

router.get(
  "/manage-departments",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  getDepartmentManagement
);

router.post(
  "/manage-departments",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  createDepartmentByAdmin
);

router.put(
  "/manage-departments/:id",
  protect,
  authorizeRoles(USER_ROLES.ADMIN),
  updateDepartmentByAdmin
);

module.exports = router;
