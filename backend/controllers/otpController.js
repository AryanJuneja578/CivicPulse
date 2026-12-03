const { createHmac } = require("node:crypto");
const { JWT_SECRET } = require("../config/env");
const verifier = (email, purpose, complaintId, otp) => createHmac("sha256", JWT_SECRET)
  .update(JSON.stringify(["otp", email, purpose, complaintId, otp])).digest("hex");
const User = require("../models/User");
const OTP = require("../models/OTP");
const Complaint = require("../models/Complaint");
const StatusTimeline = require("../models/StatusTimeline");
const generateOTP = require("../utils/generateOTP");
const sendOTPEmail = require("../utils/sendOTP");

const sendEmailInBackground = async ({
  otpRecordId,
  email,
  otp,
  purpose,
  complaintId,
}) => {
  try {
    await sendOTPEmail({
      to: email,
      otp,
      purpose,
      complaintId,
    });

    await OTP.findByIdAndUpdate(otpRecordId, {
      emailSent: true,
      emailError: "",
    });

    console.log(`✅ OTP email sent successfully to ${email}`);
  } catch (error) {
    await OTP.findByIdAndUpdate(otpRecordId, {
      emailSent: false,
      emailError: error.message || "Email sending failed.",
    });

    console.error("❌ OTP email sending failed:", error.message);
  }
};

const createOTPRecord = async ({
  email,
  phone = "",
  purpose,
  complaintId = "",
}) => {
  const cleanEmail = email.toLowerCase().trim();
  const cleanComplaintId = complaintId ? complaintId.trim() : "";
  const otp = generateOTP();

  const id = createHmac("sha256", JWT_SECRET).update(JSON.stringify([cleanEmail, purpose, cleanComplaintId])).digest("hex").slice(0, 24);
  const otpRecord = await OTP.findOneAndUpdate({ _id: id }, { $set: {
    email: cleanEmail, phone, isUsed: false,
    otp: verifier(cleanEmail, purpose, cleanComplaintId, otp),
    purpose,
    complaintId: cleanComplaintId,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    emailSent: false,
    emailError: "Email sending started...",
  } }, { upsert: true, new: true });

  // ✅ Main Render fix: response wait korbe na, email background-e jabe
  setImmediate(() => {
    sendEmailInBackground({
      otpRecordId: otpRecord._id,
      email: cleanEmail,
      otp,
      purpose,
      complaintId: cleanComplaintId,
    });
  });

  return otpRecord;
};

const verifyOTPRecord = async ({ email, otp, purpose, complaintId = "" }) => {
  if (typeof email !== "string" || typeof complaintId !== "string" ||
      typeof otp !== "string" || !/^\d{6}$/.test(otp)) return null;
  const cleanEmail = email.toLowerCase().trim();
  const cleanComplaintId = complaintId ? complaintId.trim() : "";

  return OTP.findOneAndUpdate({
    email: cleanEmail, purpose, complaintId: cleanComplaintId,
    otp: verifier(cleanEmail, purpose, cleanComplaintId, otp),
    isUsed: false, expiresAt: { $gt: new Date() },
  }, { $set: { isUsed: true } }, { new: true });
};

const isEmailDeliveryAvailable = () =>
  typeof sendOTPEmail.isEmailConfigured === "function"
    ? sendOTPEmail.isEmailConfigured()
    : true;

const EMAIL_UNAVAILABLE_MESSAGE =
  "Email service is not configured in this deployment.";

// POST /api/otp/forgot-password
const sendForgotPasswordOTP = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      res.status(400);
      throw new Error("Email is required.");
    }

    if (!isEmailDeliveryAvailable()) {
      console.warn("Forgot password OTP requested while email service is not configured.");
      return res.status(503).json({
        success: false,
        code: "EMAIL_NOT_CONFIGURED",
        message: EMAIL_UNAVAILABLE_MESSAGE,
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail });

    if (user) await createOTPRecord({ email: user.email, purpose: "FORGOT_PASSWORD" });
    return res.status(200).json({
      success: true, message: "If an account exists, a code will be emailed.", emailQueued: true,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/otp/reset-password
const resetPasswordWithOTP = async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (typeof email !== "string" || !email.trim() || !otp || typeof newPassword !== "string" || !newPassword) {
      res.status(400);
      throw new Error("Email, OTP and new password are required.");
    }

    if (newPassword.length < 6) {
      res.status(400);
      throw new Error("Password must be at least 6 characters.");
    }

    const record = await verifyOTPRecord({
      email,
      otp,
      purpose: "FORGOT_PASSWORD",
    });

    if (!record) {
      res.status(400);
      throw new Error("Invalid or expired OTP.");
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    }).select("+password");

    if (!user) {
      res.status(404);
      throw new Error("User not found.");
    }

    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. You can login now.",
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/otp/track-complaint/send
const sendComplaintTrackingOTP = async (req, res, next) => {
  try {
    const { complaintId, email } = req.body;

    if (typeof complaintId !== "string" || !complaintId.trim() || typeof email !== "string" || !email.trim()) {
      res.status(400);
      throw new Error("Complaint ID and email are required.");
    }

    if (!isEmailDeliveryAvailable()) {
      console.warn("Complaint tracking OTP requested while email service is not configured.");
      return res.status(503).json({
        success: false,
        code: "EMAIL_NOT_CONFIGURED",
        message: EMAIL_UNAVAILABLE_MESSAGE,
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanComplaintId = complaintId.trim();

    const complaint = await Complaint.findOne({
      complaintId: cleanComplaintId,
    }).populate("reportedBy", "name email phone");

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    if (complaint.reportedBy?.email !== cleanEmail) {
      res.status(403);
      throw new Error("This email is not linked with this complaint.");
    }

    const otpRecord = await createOTPRecord({
      email: cleanEmail,
      purpose: "COMPLAINT_TRACKING",
      complaintId: complaint.complaintId,
    });

    return res.status(200).json({
      success: true,
      message:
        "Tracking OTP generated. Please check your Gmail inbox or spam folder.",
      emailQueued: true,
      otpId: otpRecord._id,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/otp/track-complaint/verify
const verifyComplaintTrackingOTP = async (req, res, next) => {
  try {
    const { complaintId, email, otp } = req.body;

    if (typeof complaintId !== "string" || !complaintId.trim() || typeof email !== "string" || !email.trim() || !otp) {
      res.status(400);
      throw new Error("Complaint ID, email and OTP are required.");
    }

    const cleanComplaintId = complaintId.trim();

    const record = await verifyOTPRecord({
      email,
      otp,
      purpose: "COMPLAINT_TRACKING",
      complaintId: cleanComplaintId,
    });

    if (!record) {
      res.status(400);
      throw new Error("Invalid or expired OTP.");
    }

    const complaint = await Complaint.findOne({
      complaintId: cleanComplaintId,
    })
      .populate("reportedBy", "name email phone")
      .populate("assignedDepartmentId", "name officerName email phone");

    if (!complaint) {
      res.status(404);
      throw new Error("Complaint not found.");
    }

    const timeline = await StatusTimeline.find({
      complaint: complaint._id,
    }).sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      message: "Complaint tracking verified.",
      complaint,
      timeline,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendForgotPasswordOTP,
  resetPasswordWithOTP,
  sendComplaintTrackingOTP,
  verifyComplaintTrackingOTP,
};
