const mongoose = require("mongoose");
const { ALL_COMPLAINT_CATEGORIES } = require("../constants/complaintCategories");
const { ALL_COMPLAINT_STATUS, COMPLAINT_STATUS } = require("../constants/complaintStatus");
const { ALL_URGENCY_LEVELS, URGENCY_LEVELS } = require("../constants/urgencyLevels");
const {
  ALL_TOP_LEVEL_CATEGORIES,
  ALL_SUBCATEGORIES,
} = require("../constants/categoryTaxonomy");

const duplicateMatchSchema = new mongoose.Schema(
  {
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      required: true,
    },
    complaintId: { type: String, required: true },
    similarityScore: { type: Number, min: 0, max: 100, required: true },
    distanceInMeters: { type: Number, default: null },
    duplicateConfidence: { type: Number, min: 0, max: 1, required: true },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    complaintId: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },

    submissionKey: { type: String, select: false },
    submissionHash: { type: String, select: false },
    intakePending: Boolean,
    categorySource: String,
    priorityDeptSource: String,
    priorityDeptConfidence: Number,
    triageJob: { type: String, enum: ["pending", "complete", "fallback", "overridden"] },
    nextTriageAt: Date,
    triageEventPending: Boolean,
    triageAttempts: { type: Number, default: 0 },
    title: {
      type: String,
      required: [true, "Complaint title is required"],
      trim: true,
      minlength: [5, "Title must be at least 5 characters"],
      maxlength: [120, "Title cannot exceed 120 characters"],
    },

    description: {
      type: String,
      required: [true, "Complaint description is required"],
      trim: true,
      minlength: [10, "Description must be at least 10 characters"],
      maxlength: [1500, "Description cannot exceed 1500 characters"],
    },

    category: {
      type: String,
      enum: ALL_COMPLAINT_CATEGORIES,
      default: "other",
    },

    topLevelCategory: {
      type: String,
      enum: ALL_TOP_LEVEL_CATEGORIES,
      default: "other",
    },

    subcategory: {
      type: String,
      enum: ALL_SUBCATEGORIES,
      default: "other_general",
    },

    taxonomyVersion: {
      type: String,
      default: "v2-five-category-hierarchical",
    },

    userSelectedCategory: {
      type: String,
      enum: [...ALL_COMPLAINT_CATEGORIES, null],
      default: null,
    },

    predictedCategory: {
      type: String,
      enum: ALL_COMPLAINT_CATEGORIES,
      default: "other",
    },

    predictedTopLevelCategory: {
      type: String,
      enum: ALL_TOP_LEVEL_CATEGORIES,
      default: "other",
    },

    categoryConfidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0,
    },

    modelVersion: {
      type: String,
      default: "unavailable",
    },

    triageStatus: {
      type: String,
      enum: [
        "auto_accepted",
        "needs_verification",
        "manual_review",
        "user_selected",
        "service_unavailable",
      ],
      default: "manual_review",
    },

    urgency: {
      type: String,
      enum: ALL_URGENCY_LEVELS,
      default: URGENCY_LEVELS.MEDIUM,
    },

    aiScore: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },

    aiReason: {
      type: String,
      default: "AI analysis will be added in upcoming phase.",
    },

    department: {
      type: String,
      default: "General Civic Department",
    },

    imageUrl: {
      type: String,
      default: "",
    },

    beforeImage: {
      type: String,
      default: "",
    },

    afterImage: {
      type: String,
      default: "",
    },

    location: {
      address: {
        type: String,
        required: [true, "Address is required"],
        trim: true,
      },
      city: {
        type: String,
        default: "",
        trim: true,
      },
      state: {
        type: String,
        default: "",
        trim: true,
      },
      lat: {
        type: Number,
        default: null,
      },
      lng: {
        type: Number,
        default: null,
      },
    },

    status: {
      type: String,
      enum: ALL_COMPLAINT_STATUS,
      default: COMPLAINT_STATUS.SUBMITTED,
    },

    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedDepartmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },

    duplicateOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      default: null,
    },

    duplicateMatches: {
      type: [duplicateMatchSchema], select: false,
      default: [],
    },

    mergedReportsCount: {
      type: Number,
      default: 0,
    },

    trustWeight: {
      type: Number,
      default: 1,
    },

    escalationLevel: {
      type: Number,
      default: 0,
    },

    escalationDeadline: {
      type: Date,
      default: null,
    },

    adminRemark: {
      type: String,
      default: "",
    },

    departmentRemark: {
      type: String,
      default: "",
    },

    resolvedAt: Date,
    escalatedAt: Date,
    isEscalated: { type: Boolean, default: false },
    citizenRating: { type: Number, min: 1, max: 5 },

    resolutionNote: {
      type: String,
      default: "",
    },

    citizenFeedbackGiven: {
      type: Boolean,
      default: false,
    },

    citizenVerified: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

complaintSchema.index({ reportedBy: 1, submissionKey: 1 }, {
  unique: true, partialFilterExpression: { submissionKey: { $type: "string" } },
});
complaintSchema.index({ triageJob: 1, nextTriageAt: 1 });
const Complaint = mongoose.model("Complaint", complaintSchema);

module.exports = Complaint;
