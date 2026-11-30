const { randomUUID } = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs/promises");
const cloudinary = require("../config/cloudinary");

const localDirectory = path.join(__dirname, "../uploads/evidence");
const useLocalEvidence = process.env.NODE_ENV !== "production" && process.env.EVIDENCE_STORAGE === "local";

async function uploadEvidence(file, folder) {
  if (!useLocalEvidence) {
    const image = "data:" + file.mimetype + ";base64," + file.buffer.toString("base64");
    return cloudinary.uploader.upload(image, { folder, resource_type: "image" });
  }
  const bytes = file.buffer;
  let extension;
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) extension = "png";
  if (bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) extension = "jpg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") extension = "webp";
  if (!extension) throw new Error("Invalid image data.");
  const filename = randomUUID() + "." + extension;
  await fs.mkdir(localDirectory, { recursive: true });
  await fs.writeFile(path.join(localDirectory, filename), bytes, { flag: "wx" });
  return { secure_url: "/api/local-evidence/" + filename, public_id: filename };
}

module.exports = { uploadEvidence, localDirectory, useLocalEvidence };
