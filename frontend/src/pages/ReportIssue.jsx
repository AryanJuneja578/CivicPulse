import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Brain,
  FilePlus2,
  ImagePlus,
  LocateFixed,
  MapPin,
  UploadCloud,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { analyzeComplaint } from "../services/aiService";
import { createComplaint } from "../services/complaintService";
import { uploadComplaintImage } from "../services/uploadService";
import PriorityScoreCard from "../components/PriorityScoreCard";
import DuplicateAlertBox from "../components/DuplicateAlertBox";

import PhotoDraft from "../components/PhotoDraft";

const categoryOptions = [
  { value: "", label: "Auto Detect by AI" },
  { value: "road", label: "Road" },
  { value: "water", label: "Water" },
  { value: "electricity", label: "Electricity" },
  { value: "drainage", label: "Drainage" },
  { value: "other", label: "Other" },
];

const subcategoryOptions = {
  road: [
    ["road_potholes", "Potholes"],
    ["road_damaged_surface", "Damaged road surface"],
    ["road_footpath", "Broken footpath"],
    ["road_signs_signals", "Road signs or signals"],
    ["road_obstruction", "Road obstruction"],
  ],
  water: [
    ["water_shortage", "Water shortage"],
    ["water_leakage", "Pipeline leakage"],
    ["water_contamination", "Contaminated water"],
    ["water_pressure", "Low water pressure"],
    ["water_supply_disruption", "Water supply disruption"],
  ],
  electricity: [
    ["electricity_outage", "Power outage"],
    ["electricity_streetlight", "Broken streetlight"],
    ["electricity_exposed_wire", "Exposed wire"],
    ["electricity_pole", "Damaged electrical pole"],
    ["electricity_other", "Other electrical issue"],
  ],
  drainage: [
    ["drainage_blocked_drain", "Blocked drain"],
    ["drainage_sewage_overflow", "Sewage overflow"],
    ["drainage_waterlogging", "Waterlogging"],
    ["drainage_open_manhole", "Open manhole"],
    ["drainage_damage", "Damaged drainage system"],
  ],
  other: [
    ["other_general", "General civic issue"],
    ["other_sanitation", "Garbage or sanitation"],
    ["other_pollution", "Pollution"],
    ["other_parks_trees", "Parks or trees"],
    ["other_public_health", "Public health hazard"],
    ["other_traffic_enforcement", "Traffic or parking enforcement"],
    ["other_public_safety", "Public safety issue"],
  ],
};

const ReportIssue = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category: "",
    subcategory: "",
    imageUrl: "",
    address: "",
    city: "",
    state: "",
    lat: "",
    lng: "",
  });

  const [selectedImage, setSelectedImage] = useState(null);
  const [previewImage, setPreviewImage] = useState("");
  const [photoRevision, setPhotoRevision] = useState(0);
  useEffect(() => () => { if (previewImage) URL.revokeObjectURL(previewImage); }, [previewImage]);
  const [analysis, setAnalysis] = useState(null);
  const attempt = useRef(null);
  const [duplicate, setDuplicate] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);

  const handleChange = (event) => {
    if (event.target.name === "category") {
      const nextCategory = event.target.value;
      setFormData((prev) => ({
        ...prev,
        category: nextCategory,
        subcategory: subcategoryOptions[nextCategory]?.[0]?.[0] || "",
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [event.target.name]: event.target.value,
    }));
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];

    event.target.value = "";
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      toast.error("Only JPG, PNG, and WEBP images are allowed");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be less than 5MB");
      return;
    }

    setPhotoRevision((value) => value + 1);
    setSelectedImage(file);
    setPreviewImage(URL.createObjectURL(file));

    setFormData((prev) => ({
      ...prev,
      imageUrl: "",
    }));
  };

  const removeImage = () => {
    setSelectedImage(null);
    setPreviewImage("");
    setFormData((prev) => ({
      ...prev,
      imageUrl: "",
    }));
  };

  const validateBasic = () => {
    if (!formData.title.trim()) {
      toast.error("Title is required");
      return false;
    }

    if (formData.title.trim().length < 5) {
      toast.error("Title must be at least 5 characters");
      return false;
    }

    if (!formData.description.trim()) {
      toast.error("Description is required");
      return false;
    }

    if (formData.description.trim().length < 10) {
      toast.error("Description must be at least 10 characters");
      return false;
    }

    if (!formData.address.trim()) {
      toast.error("Address is required");
      return false;
    }

    return true;
  };

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by this browser.");
      return;
    }

    setLocationLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFormData((prev) => ({
          ...prev,
          lat: position.coords.latitude.toFixed(6),
          lng: position.coords.longitude.toFixed(6),
        }));
        toast.success("Location captured successfully");
        setLocationLoading(false);
      },
      () => {
        toast.error("Unable to get location. Please enter manually.");
        setLocationLoading(false);
      }
    );
  };

  const handleAnalyze = async () => {
    if (!validateBasic()) return;

    setAnalyzing(true);
    setAnalysis(null);

    try {
      const data = await analyzeComplaint({
        title: formData.title,
        description: formData.description,
        category: formData.category,
        subcategory: formData.subcategory,
      });

      setAnalysis(data.analysis);
      toast.success("Priority score ready");
    } catch (error) {
      toast.error(error.message || "Could not preview priority score");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateBasic()) return;

    setSubmitting(true);
    setDuplicate(null);

    try {
      let finalImageUrl = formData.imageUrl;

      const signature = JSON.stringify(formData);
      if (attempt.current?.signature !== signature || attempt.current?.file !== selectedImage) {
        attempt.current = { signature, file: selectedImage, key: crypto.randomUUID() };
      }
      if (attempt.current.imageUrl) finalImageUrl = attempt.current.imageUrl;
      if (selectedImage && !attempt.current.imageUrl) {
        toast.loading("Uploading image...", { id: "image-upload" });
        const uploadData = await uploadComplaintImage(selectedImage);
        finalImageUrl = uploadData.imageUrl;
        attempt.current.imageUrl = finalImageUrl;
        toast.success("Image uploaded", { id: "image-upload" });
      }

      const payload = {
        title: formData.title,
        description: formData.description,
        category: formData.category,
        subcategory: formData.subcategory,
        imageUrl: finalImageUrl,
        location: {
          address: formData.address,
          city: formData.city,
          state: formData.state,
          lat: formData.lat ? Number(formData.lat) : null,
          lng: formData.lng ? Number(formData.lng) : null,
        },
      };

      const data = await createComplaint(payload, attempt.current.key);

      setAnalysis({
        category: data.complaint.topLevelCategory || data.complaint.category,
        subcategory: data.complaint.subcategory || "",
        urgency: data.complaint.urgency,
        aiScore: data.complaint.aiScore,
        department: data.complaint.department,
        aiReason: data.complaint.aiReason,
      });

      setDuplicate(data.duplicate);

      toast.success("Complaint submitted successfully");

      navigate(`/complaints/${data.complaint._id}`);
    } catch (error) {
      toast.error(error.message || "Complaint submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="complaint-page">
      <section className="complaint-header">
        <div>
          <span>Citizen Complaint</span>
          <h1>Report a Civic Issue</h1>
          <p>
            Submit issue details with location. CivicPulse will analyze
            category, priority, urgency, and department routing.
          </p>
        </div>
      </section>

      <div className="complaint-layout">
        <section className="complaint-form-card">
          <form onSubmit={handleSubmit} className="complaint-form">
            <div className="image-upload-section">
              <label>
                Upload Issue Image (sent to Google Gemini for suggestions)
                <div className="file-upload-box">
                  <UploadCloud size={20} />
                  <span>
                    {selectedImage ? selectedImage.name : "Choose image from device"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    onChange={handleImageChange}
                  />
                </div>
              </label>

              <label>
                Or Paste Image URL
                <div className="input-with-icon">
                  <ImagePlus size={18} />
                  <input
                    type="url"
                    name="imageUrl"
                    placeholder="Paste image URL"
                    value={formData.imageUrl}
                    onChange={handleChange}
                    disabled={Boolean(selectedImage)}
                  />
                </div>
              </label>
            </div>

            {(previewImage || formData.imageUrl) && (
              <div className="image-preview-box full-field">
                <button type="button" onClick={removeImage}>
                  <X size={18} />
                </button>
                <img
                  src={previewImage || formData.imageUrl}
                  alt="Complaint preview"
                />
              </div>
            )}

            {selectedImage && (
              <PhotoDraft key={photoRevision} file={selectedImage}
                hasDetails={Boolean(formData.title || formData.description || formData.category)}
                onApply={(draft) => {
                  setFormData((prev) => ({ ...prev, ...draft }));
                  setAnalysis(null);
                  toast.success("Draft added. Review the details below.");
                }}
              />
            )}
            <label className="full-field">
              Issue Title
              <input
                type="text"
                name="title"
                placeholder="Example: Open electric wire near school"
                value={formData.title}
                onChange={handleChange}
                required
              />
            </label>

            <label className="full-field">
              Description
              <textarea
                name="description"
                placeholder="Describe the issue clearly..."
                value={formData.description}
                onChange={handleChange}
                required
              />
            </label>

            <label>
              Category
              <select
                name="category"
                value={formData.category}
                onChange={handleChange}
              >
                {categoryOptions.map((item) => (
                  <option value={item.value} key={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Subcategory
              <select
                name="subcategory"
                value={formData.subcategory}
                onChange={handleChange}
                disabled={!formData.category}
              >
                <option value="">
                  {formData.category ? "Select a subcategory" : "Choose a category first"}
                </option>
                {(subcategoryOptions[formData.category] || []).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="full-field">
              Address
              <div className="input-with-icon">
                <MapPin size={18} />
                <input
                  type="text"
                  name="address"
                  placeholder="Enter exact issue location"
                  value={formData.address}
                  onChange={handleChange}
                  required
                />
              </div>
            </label>

            <label>
              City
              <input
                type="text"
                name="city"
                value={formData.city}
                onChange={handleChange}
              />
            </label>

            <label>
              State
              <input
                type="text"
                name="state"
                value={formData.state}
                onChange={handleChange}
              />
            </label>

            <label>
              Latitude
              <input
                type="number"
                step="any"
                name="lat" min="-90" max="90" required
                placeholder="Auto/manual latitude"
                value={formData.lat}
                onChange={handleChange}
              />
            </label>

            <label>
              Longitude
              <input
                type="number"
                step="any"
                name="lng" min="-180" max="180" required
                placeholder="Auto/manual longitude"
                value={formData.lng}
                onChange={handleChange}
              />
            </label>

            <button
              type="button"
              className="secondary-action-btn full-field"
              onClick={handleGetLocation}
              disabled={locationLoading}
            >
              <LocateFixed size={18} />
              {locationLoading ? "Getting location..." : "Use My Current Location"}
            </button>

            <div className="form-actions full-field">
              <button
                type="button"
                className="secondary-btn"
                onClick={handleAnalyze}
                disabled={analyzing}
              >
                <Brain size={18} />
                {analyzing ? "Analyzing..." : "Preview Priority Score"}
              </button>

              <button className="primary-btn" disabled={submitting}>
                <FilePlus2 size={18} />
                {submitting ? "Submitting..." : "Submit Complaint"}
              </button>
            </div>
          </form>
        </section>

        <aside className="complaint-side">
          {analysis ? (
            <PriorityScoreCard analysis={analysis} />
          ) : (
            <div className="ai-placeholder">
              <Brain size={42} />
              <h3>Priority Score Preview</h3>
              <p>
                Fill complaint details and click “Preview Priority Score” to see
                the category, urgency, department, and reasons for the score.
              </p>
            </div>
          )}

          <DuplicateAlertBox duplicate={duplicate} />

          <div className="info-note">
            <AlertTriangle size={18} />
            <p>
              You can upload an issue photo from your device or paste an image
              URL. Uploaded images are stored using Cloudinary.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
};

export default ReportIssue;
