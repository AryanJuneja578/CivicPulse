const Complaint = require("../models/Complaint");
const env = require("../config/env");
const { calculateDistanceInMeters } = require("./locationDistance");
const { normalizeTaxonomySelection } = require("../constants/categoryTaxonomy");

const STOP_WORDS = new Set([
  "the", "and", "for", "near", "with", "this", "that", "are", "from", "there",
  "issue", "problem", "complaint", "please", "very", "has", "have", "not",
]);

const normalizeText = (text = "") => text.toString().toLowerCase().trim();

const getTokens = (text = "") =>
  normalizeText(text)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));

const termFrequency = (tokens) => {
  const counts = new Map();
  tokens.forEach((token) => counts.set(token, (counts.get(token) || 0) + 1));
  const divisor = Math.max(tokens.length, 1);
  return new Map([...counts.entries()].map(([token, count]) => [token, count / divisor]));
};

const calculateTextSimilarity = (text1 = "", text2 = "") => {
  const tokens1 = getTokens(text1);
  const tokens2 = getTokens(text2);

  if (tokens1.length === 0 || tokens2.length === 0) {
    return { similarityScore: 0, similarity: 0, matchedWords: [] };
  }

  const tf1 = termFrequency(tokens1);
  const tf2 = termFrequency(tokens2);
  const vocabulary = new Set([...tf1.keys(), ...tf2.keys()]);
  const vector1 = [];
  const vector2 = [];

  vocabulary.forEach((term) => {
    const documentFrequency = (tf1.has(term) ? 1 : 0) + (tf2.has(term) ? 1 : 0);
    const idf = Math.log((2 + 1) / (documentFrequency + 1)) + 1;
    vector1.push((tf1.get(term) || 0) * idf);
    vector2.push((tf2.get(term) || 0) * idf);
  });

  const dot = vector1.reduce((sum, value, index) => sum + value * vector2[index], 0);
  const magnitude1 = Math.sqrt(vector1.reduce((sum, value) => sum + value ** 2, 0));
  const magnitude2 = Math.sqrt(vector2.reduce((sum, value) => sum + value ** 2, 0));
  const similarity = magnitude1 && magnitude2 ? dot / (magnitude1 * magnitude2) : 0;
  const matchedWords = [...tf1.keys()].filter((term) => tf2.has(term));

  return {
    similarityScore: Math.round(similarity * 100),
    similarity,
    matchedWords,
  };
};

const hasCoordinates = (location) => location &&
  Number.isFinite(location.lat) && Math.abs(location.lat) <= 90 &&
  Number.isFinite(location.lng) && Math.abs(location.lng) <= 180;

const checkDuplicateComplaint = async ({
  title,
  description,
  category,
  topLevelCategory = "",
  subcategory = "",
  location,
  currentComplaintId = null,
}) => {
  if (!category && !topLevelCategory) {
    return {
      isDuplicate: false,
      matches: [],
      originalComplaint: null,
      similarityScore: 0,
      distanceInMeters: null,
      duplicateConfidence: 0,
      matchedKeywords: [],
      reason: "Category missing; duplicate review skipped.",
    };
  }

  const taxonomy = normalizeTaxonomySelection({ category: topLevelCategory || category, subcategory: subcategory || "" });

  const createdAfter = new Date(
    Date.now() - env.DUPLICATE_TIME_WINDOW_DAYS * 24 * 60 * 60 * 1000
  );
  const query = {
    $or: [
      {
        topLevelCategory: taxonomy.topLevelCategory,
      },
      {
        topLevelCategory: { $exists: false },
        category: taxonomy.legacyCategory,
      },
    ],
    createdAt: { $gte: createdAfter },
    status: { $nin: ["Resolved", "Citizen Verified", "Closed", "Rejected"] },
  };

  if (currentComplaintId) {
    query._id = { $ne: currentComplaintId };
  }

  const possibleComplaints = await Complaint.find(query).sort({ createdAt: -1 });
  const matches = [];

  for (const complaint of possibleComplaints) {
    if (!hasCoordinates(location) || !hasCoordinates(complaint.location)) continue;
    const textResult = calculateTextSimilarity(
      `${title} ${description}`,
      `${complaint.title} ${complaint.description}`
    );

    if (textResult.similarity < env.DUPLICATE_MIN_TEXT_SIMILARITY) {
      continue;
    }

    let distance = null;
    let geographicEvidence = 0;
    if (hasCoordinates(location) && hasCoordinates(complaint.location)) {
      distance = calculateDistanceInMeters(
        Number(location.lat),
        Number(location.lng),
        Number(complaint.location.lat),
        Number(complaint.location.lng)
      );
      if (distance !== null && distance > env.DUPLICATE_RADIUS_METERS) {
        continue;
      }
      geographicEvidence = distance === null
        ? 0
        : Math.max(0, 1 - distance / env.DUPLICATE_RADIUS_METERS);
    }

    const duplicateConfidence = Math.min(
      1,
      textResult.similarity * (distance === null ? 1 : 0.8) + geographicEvidence * 0.2
    );

    matches.push({
      complaint,
      complaintId: complaint.complaintId,
      similarityScore: textResult.similarityScore,
      distanceInMeters: distance,
      duplicateConfidence: Number(duplicateConfidence.toFixed(4)),
      matchedKeywords: textResult.matchedWords,
    });
  }

  matches.sort((left, right) => right.duplicateConfidence - left.duplicateConfidence);
  const limitedMatches = matches.slice(0, env.DUPLICATE_MAX_MATCHES);
  const bestMatch = limitedMatches[0];

  if (!bestMatch) {
    return {
      isDuplicate: false,
      matches: [],
      originalComplaint: null,
      similarityScore: 0,
      distanceInMeters: null,
      duplicateConfidence: 0,
      matchedKeywords: [],
      reason: "No potential duplicate found in the configured time and distance window.",
    };
  }

  return {
    isDuplicate: true,
    matches: limitedMatches,
    originalComplaint: bestMatch.complaint,
    similarityScore: bestMatch.similarityScore,
    distanceInMeters: bestMatch.distanceInMeters,
    duplicateConfidence: bestMatch.duplicateConfidence,
    matchedKeywords: bestMatch.matchedKeywords,
    reason: `Potential duplicate based primarily on TF-IDF cosine similarity (${bestMatch.similarityScore}/100) within the configured review window. Administrative review is required.`,
  };
};

module.exports = {
  checkDuplicateComplaint,
  calculateTextSimilarity,
};
