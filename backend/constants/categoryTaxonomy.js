const TOP_LEVEL_CATEGORIES = {
  ROAD: "road",
  WATER: "water",
  ELECTRICITY: "electricity",
  DRAINAGE: "drainage",
  OTHER: "other",
};

const ALL_TOP_LEVEL_CATEGORIES = Object.values(TOP_LEVEL_CATEGORIES);

const SUBCATEGORIES_BY_TOP_LEVEL = {
  [TOP_LEVEL_CATEGORIES.ROAD]: [
    "road_potholes",
    "road_damaged_surface",
    "road_footpath",
    "road_signs_signals",
    "road_obstruction",
  ],
  [TOP_LEVEL_CATEGORIES.WATER]: [
    "water_shortage",
    "water_leakage",
    "water_contamination",
    "water_pressure",
    "water_supply_disruption",
  ],
  [TOP_LEVEL_CATEGORIES.ELECTRICITY]: [
    "electricity_outage",
    "electricity_streetlight",
    "electricity_exposed_wire",
    "electricity_pole",
    "electricity_other",
  ],
  [TOP_LEVEL_CATEGORIES.DRAINAGE]: [
    "drainage_blocked_drain",
    "drainage_sewage_overflow",
    "drainage_waterlogging",
    "drainage_open_manhole",
    "drainage_damage",
  ],
  [TOP_LEVEL_CATEGORIES.OTHER]: [
    "other_sanitation",
    "other_pollution",
    "other_parks_trees",
    "other_public_health",
    "other_traffic_enforcement",
    "other_public_safety",
    "other_general",
  ],
};

const ALL_SUBCATEGORIES = Object.values(SUBCATEGORIES_BY_TOP_LEVEL).flat();

const DEFAULT_SUBCATEGORY_BY_TOP_LEVEL = {
  [TOP_LEVEL_CATEGORIES.ROAD]: "road_damaged_surface",
  [TOP_LEVEL_CATEGORIES.WATER]: "water_supply_disruption",
  [TOP_LEVEL_CATEGORIES.ELECTRICITY]: "electricity_other",
  [TOP_LEVEL_CATEGORIES.DRAINAGE]: "drainage_damage",
  [TOP_LEVEL_CATEGORIES.OTHER]: "other_general",
};

const LEGACY_TO_TAXONOMY = {
  road: { topLevelCategory: "road", subcategory: "road_damaged_surface" },
  water: { topLevelCategory: "water", subcategory: "water_supply_disruption" },
  electricity: { topLevelCategory: "electricity", subcategory: "electricity_other" },
  drainage: { topLevelCategory: "drainage", subcategory: "drainage_damage" },
  sanitation: { topLevelCategory: "other", subcategory: "other_sanitation" },
  safety: { topLevelCategory: "other", subcategory: "other_public_safety" },
  environment: { topLevelCategory: "other", subcategory: "other_pollution" },
  traffic: { topLevelCategory: "other", subcategory: "other_traffic_enforcement" },
  health: { topLevelCategory: "other", subcategory: "other_public_health" },
  other: { topLevelCategory: "other", subcategory: "other_general" },
};

const SUBCATEGORY_TO_LEGACY = {
  road_potholes: "road",
  road_damaged_surface: "road",
  road_footpath: "road",
  road_signs_signals: "traffic",
  road_obstruction: "traffic",
  water_shortage: "water",
  water_leakage: "water",
  water_contamination: "water",
  water_pressure: "water",
  water_supply_disruption: "water",
  electricity_outage: "electricity",
  electricity_streetlight: "electricity",
  electricity_exposed_wire: "electricity",
  electricity_pole: "electricity",
  electricity_other: "electricity",
  drainage_blocked_drain: "drainage",
  drainage_sewage_overflow: "drainage",
  drainage_waterlogging: "drainage",
  drainage_open_manhole: "drainage",
  drainage_damage: "drainage",
  other_sanitation: "sanitation",
  other_pollution: "environment",
  other_parks_trees: "environment",
  other_public_health: "health",
  other_traffic_enforcement: "traffic",
  other_public_safety: "safety",
  other_general: "other",
};

const getTaxonomyFromLegacyCategory = (category) =>
  LEGACY_TO_TAXONOMY[category] || LEGACY_TO_TAXONOMY.other;

const getLegacyCategoryFromTaxonomy = (topLevelCategory, subcategory) =>
  SUBCATEGORY_TO_LEGACY[subcategory] || topLevelCategory || "other";

const normalizeTaxonomySelection = ({ category = "", subcategory = "" }) => {
  const legacyTaxonomy = LEGACY_TO_TAXONOMY[category];
  const topLevelCategory = ALL_TOP_LEVEL_CATEGORIES.includes(category)
    ? category
    : legacyTaxonomy?.topLevelCategory || TOP_LEVEL_CATEGORIES.OTHER;
  const validSubcategories = SUBCATEGORIES_BY_TOP_LEVEL[topLevelCategory];
  const normalizedSubcategory = validSubcategories.includes(subcategory)
    ? subcategory
    : legacyTaxonomy?.subcategory || DEFAULT_SUBCATEGORY_BY_TOP_LEVEL[topLevelCategory];

  return {
    topLevelCategory,
    subcategory: normalizedSubcategory,
    legacyCategory: getLegacyCategoryFromTaxonomy(
      topLevelCategory,
      normalizedSubcategory
    ),
  };
};

module.exports = {
  TOP_LEVEL_CATEGORIES,
  ALL_TOP_LEVEL_CATEGORIES,
  SUBCATEGORIES_BY_TOP_LEVEL,
  ALL_SUBCATEGORIES,
  LEGACY_TO_TAXONOMY,
  SUBCATEGORY_TO_LEGACY,
  DEFAULT_SUBCATEGORY_BY_TOP_LEVEL,
  getTaxonomyFromLegacyCategory,
  getLegacyCategoryFromTaxonomy,
  normalizeTaxonomySelection,
};
