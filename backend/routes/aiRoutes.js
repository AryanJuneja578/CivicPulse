const express = require("express");
const { analyzeComplaint } = require("../controllers/aiController");
const { protect } = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");
const { suggestFromPhoto } = require("../services/photoDraft");

const router = express.Router();

router.get("/test", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AI routes working",
  });
});

router.post("/analyze-complaint", protect, analyzeComplaint);

router.post("/photo-draft", protect, upload.single("image"), async (req, res) => {
  if (!req.file?.size) return res.status(400).json({ message: "Choose a photo first." });
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timeout = setTimeout(cancel, 30000);
  res.once("close", cancel);
  try {
    const options = await suggestFromPhoto(req.file.buffer, req.file.mimetype, controller.signal);
    if (!res.destroyed) res.json({ options });
  } catch {
    if (!res.destroyed) res.status(503).json({ message: "Photo suggestions are unavailable. Retry or enter the details yourself." });
  } finally {
    clearTimeout(timeout);
    res.off("close", cancel);
  }
});

module.exports = router;
