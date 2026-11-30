const limits = require("../middleware/rateLimitMiddleware");
const express = require("express");

const {
  sendForgotPasswordOTP,
  resetPasswordWithOTP,
  sendComplaintTrackingOTP,
  verifyComplaintTrackingOTP,
} = require("../controllers/otpController");

const router = express.Router();

router.get("/test", (req, res) => {
  res.status(200).json({
    success: true,
    message: "OTP routes working",
  });
});

router.post("/forgot-password", limits.sendLimit, sendForgotPasswordOTP);
router.post("/reset-password", limits.verifyLimit, resetPasswordWithOTP);

router.post("/track-complaint/send", limits.sendLimit, sendComplaintTrackingOTP);
router.post("/track-complaint/verify", limits.verifyLimit, verifyComplaintTrackingOTP);

module.exports = router;