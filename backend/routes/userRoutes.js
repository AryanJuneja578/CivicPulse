const express = require("express");
const {
  getAllUsers,
  getUserById,
  updateUserRole,
  deactivateUser,
  activateUser,
} = require("../controllers/userController");
const { protect } = require("../middleware/authMiddleware");
const { adminOnly } = require("../middleware/adminMiddleware");

const router = express.Router();

router.get("/", protect, adminOnly, getAllUsers);
router.get("/:id", protect, adminOnly, getUserById);

router.put("/:id/role", protect, adminOnly, updateUserRole);
router.put("/:id/deactivate", protect, adminOnly, deactivateUser);
router.put("/:id/activate", protect, adminOnly, activateUser);

module.exports = router;
