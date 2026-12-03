const { createHash, randomBytes } = require("node:crypto");
const { Types } = require("mongoose");
const { categoryDepartmentMap, getDepartmentByCategory } = require("../../utils/departmentMapper");
const { SUBCATEGORIES_BY_TOP_LEVEL, SUBCATEGORY_TO_LEGACY } = require("../../constants/categoryTaxonomy");
const { COMPLAINT_STATUS: S } = require("../../constants/complaintStatus");
const { getTrustScoreAfterFeedback, getTrustBadge } = require("../../utils/trustScoreCalculator");

const SEED = "civicpulse-viva-v1";
const MAIN = "harpreet.kaur@example.com";
const DAY = 86400000;

const CITIZEN_SEEDS = [
  // Punjabi (~30 across citizens + staff)
  ["Harpreet Kaur", "harpreet.kaur@example.com", "Patiala"],
  ["Gurpreet Singh Gill", "gurpreet.gill89@example.com", "Patiala"],
  ["Rohan Deshmukh", "rohan.deshmukh94@example.com", "Fazilka"],
  ["Meera Nair", "meera_nair@example.com", "Bathinda"],
  ["Aditya Verma", "aditya_verma@example.com", "Patiala"],
  ["Simran Sandhu", "simransandhu07@example.com", "Patiala"],
  ["Faisal Ahmed", "faisal.a@example.com", "Patiala"],
  ["Lakshmi Iyer", "lakshmi.iyer@example.com", "Jalandhar"],
  ["Navjot Brar", "navjot.brar92@example.com", "Patiala"],
  ["Ananya Chatterjee", "ananya_chatterjee@example.com", "Patiala"],
  ["Jasleen Kaur", "jasleen.k@example.com", "Patiala"],
  ["Maninder Singh Sekhon", "manindersekhon88@example.com", "Patiala"],
  ["Amandeep Bajwa", "amandeep_bajwa@example.com", "Ludhiana"],
  ["Prabhjot Cheema", "prabhjot.cheema@example.com", "Patiala"],
  ["Sukhwinder Grewal", "sukhwindergrewal91@example.com", "Ludhiana"],
  ["Kiranpreet Randhawa", "kiran.randhawa@example.com", "Amritsar"],
  ["Balwinder Dhillon", "b.dhillon@example.com", "Patiala"],
  ["Harsimran Sidhu", "harsimran_sidhu04@example.com", "Patiala"],
  ["Parminder Sohi", "parminder.sohi@example.com", "Patiala"],
  ["Rupinder Kaur Mann", "rupinder.mann95@example.com", "Patiala"],
  ["Tejinder Singh Bains", "tejinderbains@example.com", "Jalandhar"],
  ["Ravneet Aulakh", "ravneet.aulakh@example.com", "Amritsar"],
  ["Gagandeep Virk", "gagan_virk86@example.com", "Patiala"],
  ["Sandeep Kaur Chahal", "sandeep.chahal@example.com", "Patiala"],
  ["Jaskaran Hundal", "jaskaran.h@example.com", "Mohali"],
  ["Nimrat Deol", "nimratdeol97@example.com", "Ludhiana"],
  ["Kuldeep Singh Kang", "kuldeep_kang@example.com", "Patiala"],
  ["Jashanpreet Thind", "jashan.thind@example.com", "Sangrur"],
  ["Mehakpreet Sodhi", "mehak.sodhi02@example.com", "Patiala"],
  ["Rajinder Singh Johal", "rajinder.johal83@example.com", "Bathinda"],
  // Hindi-belt
  ["Vikramaditya Tiwari", "vikram.tiwari@example.com", "Patiala"],
  ["Priyanka Mishra", "priyanka_mishra93@example.com", "Patiala"],
  ["Saurabh Srivastava", "saurabh.s@example.com", "Mohali"],
  ["Neha Agarwal", "nehaagarwal96@example.com", "Patiala"],
  ["Deepak Chauhan", "deepak.chauhan@example.com", "Patiala"],
  ["Shalini Dubey", "shalini_dubey@example.com", "Ludhiana"],
  ["Ankit Yadav", "ankityadav91@example.com", "Patiala"],
  ["Pooja Saxena", "pooja.saxena98@example.com", "Patiala"],
  ["Nitin Tripathi", "nitin.t@example.com", "Jalandhar"],
  ["Kavita Rajput", "kavita_rajput87@example.com", "Pathankot"],
  ["Mayank Gupta", "mayank.gupta@example.com", "Patiala"],
  ["Swati Pandey", "swatipandey05@example.com", "Patiala"],
  ["Harshvardhan Rathore", "harsh.rathore90@example.com", "Patiala"],
  ["Ritu Sharma", "ritu_sharma@example.com", "Patiala"],
  ["Gaurav Bansal", "gaurav.bansal84@example.com", "Bathinda"],
  // Gujarati
  ["Jignesh Patel", "jignesh.patel@example.com", "Patiala"],
  ["Kajal Mehta", "kajal_mehta95@example.com", "Ludhiana"],
  ["Dhruv Desai", "dhruvdesai@example.com", "Fazilka"],
  ["Bhumi Parekh", "bhumi.p@example.com", "Patiala"],
  ["Hardik Trivedi", "hardik.trivedi89@example.com", "Mohali"],
  ["Nidhi Shah", "nidhi_shah08@example.com", "Patiala"],
  ["Krunal Solanki", "krunal.solanki@example.com", "Patiala"],
  // Bengali
  ["Subhankar Mukherjee", "subhankar.m@example.com", "Patiala"],
  ["Sohini Banerjee", "sohini_banerjee@example.com", "Bathinda"],
  ["Arindam Ghosh", "arindamghosh85@example.com", "Patiala"],
  ["Rituparna Sen", "rituparna.sen@example.com", "Ludhiana"],
  ["Debashish Bose", "debashish_bose92@example.com", "Patiala"],
  ["Moumita Dasgupta", "moumita.d@example.com", "Patiala"],
  ["Kaushik Chakraborty", "kaushik.c88@example.com", "Amritsar"],
  // Tamil
  ["Karthik Subramanian", "karthik.subramanian@example.com", "Jalandhar"],
  ["Divya Sundaram", "divya_sundaram94@example.com", "Fazilka"],
  ["Vigneshwaran Natarajan", "vignesh.n@example.com", "Patiala"],
  ["Priyadharshini Balaji", "priya.balaji97@example.com", "Patiala"],
  ["Senthil Murugan", "senthilmurugan82@example.com", "Jalandhar"],
  ["Keerthana Krishnamurthy", "keerthana_k@example.com", "Patiala"],
  // Malayalam
  ["Arun Menon", "arun.menon@example.com", "Bathinda"],
  ["Reshma Pillai", "reshma_pillai91@example.com", "Patiala"],
  ["Nikhil Varghese", "nikhilvarghese@example.com", "Patiala"],
  ["Anjali Kurian", "anjali.k@example.com", "Mohali"],
  ["Sreejith Panicker", "sreejith.panicker86@example.com", "Patiala"],
  // Telugu
  ["Sai Kiran Reddy", "saikiran.reddy93@example.com", "Jalandhar"],
  ["Sravani Naidu", "sravani_naidu@example.com", "Patiala"],
  ["Venkatesh Rao", "venkateshrao81@example.com", "Patiala"],
  ["Harika Chowdary", "harika.c@example.com", "Ludhiana"],
  ["Praveen Kumar Raju", "praveen.raju90@example.com", "Patiala"],
  // Marathi
  ["Sneha Kulkarni", "sneha.kulkarni@example.com", "Patiala"],
  ["Omkar Joshi", "omkar_joshi96@example.com", "Patiala"],
  ["Pallavi Sawant", "pallavisawant03@example.com", "Patiala"],
  ["Amol Gokhale", "amol.g@example.com", "Amritsar"],
  ["Mrunal Patwardhan", "mrunal.patwardhan88@example.com", "Patiala"],
  // Kashmiri
  ["Tariq Dar", "tariq.dar@example.com", "Patiala"],
  ["Zoya Lone", "zoya_lone98@example.com", "Amritsar"],
  ["Bilal Bhat", "bilalbhat87@example.com", "Jalandhar"],
  ["Sana Wani", "sana.wani@example.com", "Patiala"],
  // Kannada / Odia / Other
  ["Raghavendra Hegde", "raghav.hegde85@example.com", "Fazilka"],
  ["Aishwarya Shetty", "aishwarya_shetty95@example.com", "Bathinda"],
  ["Soumya Mohanty", "soumya.mohanty@example.com", "Hoshiarpur"],
  ["Salman Ansari", "salman.ansari91@example.com", "Fazilka"],
];

const OFFICER_SEEDS = [
  ["road", "Charanjit Singh Mahal", "charanjit.mahal@example.com"],
  ["sanitation", "Sunita Deshpande", "sunita.deshpande@example.com"],
  ["drainage", "Mahendra Solanki", "mahendra_solanki@example.com"],
  ["electricity", "Rameshwar Iyer", "rameshwar.iyer@example.com"],
  ["water", "Paramjit Kaur Boparai", "paramjit.boparai@example.com"],
  ["safety", "Ranjit Kumar Sinha", "ranjit.sinha@example.com"],
  ["environment", "Meenakshi Venkataraman", "meenakshi.v@example.com"],
  ["traffic", "Prakash Kulkarni", "prakash.kulkarni@example.com"],
  ["health", "Farida Begum Khan", "farida.khan@example.com"],
  ["other", "Devendra Pratap Singh", "devendra.pratap@example.com"],
];

const ADMIN_SEEDS = [
  ["Manpreet Singh Bedi", "manpreet.bedi@example.com"],
  ["Vandana Krishnan", "vandana.krishnan@example.com"],
];

const CITY_BOUNDS = {
  Patiala: { state: "Punjab", district: "Patiala", latMin: 30.30, latMax: 30.37, lngMin: 76.35, lngMax: 76.43 },
  Ludhiana: { state: "Punjab", district: "Ludhiana", latMin: 30.85, latMax: 30.97, lngMin: 75.78, lngMax: 75.92 },
  Amritsar: { state: "Punjab", district: "Amritsar", latMin: 31.59, latMax: 31.68, lngMin: 74.82, lngMax: 74.93 },
  Jalandhar: { state: "Punjab", district: "Jalandhar", latMin: 31.28, latMax: 31.37, lngMin: 75.52, lngMax: 75.63 },
  Mohali: { state: "Punjab", district: "Sahibzada Ajit Singh Nagar", latMin: 30.66, latMax: 30.74, lngMin: 76.67, lngMax: 76.77 },
  Bathinda: { state: "Punjab", district: "Bathinda", latMin: 30.17, latMax: 30.25, lngMin: 74.90, lngMax: 74.99 },
  Hoshiarpur: { state: "Punjab", district: "Hoshiarpur", latMin: 31.485, latMax: 31.545, lngMin: 75.88, lngMax: 75.94 },
  Pathankot: { state: "Punjab", district: "Pathankot", latMin: 32.235, latMax: 32.295, lngMin: 75.615, lngMax: 75.675 },
  Sangrur: { state: "Punjab", district: "Sangrur", latMin: 30.22, latMax: 30.27, lngMin: 75.815, lngMax: 75.87 },
  Fazilka: { state: "Punjab", district: "Fazilka", latMin: 30.375, latMax: 30.43, lngMin: 74.00, lngMax: 74.055 },
};

// 100 multi-city complaints: Patiala 45 (4 hotspots: 9+9+9+8 = 35, scattered = 10),
// Ludhiana 12, Amritsar 9, Jalandhar 10, Mohali 6, Bathinda 8, other Punjab 10.
const COMPLAINT_SPECS = [
  // Patiala Hotspot A: Fountain Chowk / Adalat Bazaar (center 30.3388, 76.3865) — 9 garbage & drainage
  { sub: "drainage_open_manhole", title: "Open manhole near Fountain Chowk", desc: "An uncovered manhole beside the Fountain Chowk footpath poses a serious risk to pedestrians and two-wheelers.", urg: "Critical", score: 91, city: "Patiala", loc: "Fountain Chowk", pin: "147001", lat: 30.3388, lng: 76.3865 },
  { sub: "drainage_blocked_drain", title: "Blocked roadside drain at Adalat Bazaar", desc: "Plastic wrappers and silt have choked the roadside storm drain outside the Adalat Bazaar cloth shops.", urg: "High", score: 78, city: "Patiala", loc: "Adalat Bazaar", pin: "147001", lat: 30.3381, lng: 76.3878 },
  { sub: "other_sanitation", title: "Overflowing garbage bin near Fountain Chowk", desc: "Municipal bins near the Fountain Chowk corner have not been cleared for three days and waste is spilling onto the carriageway.", urg: "High", score: 74, city: "Patiala", loc: "Fountain Chowk", pin: "147001", lat: 30.3396, lng: 76.3854 },
  { sub: "drainage_sewage_overflow", title: "Sewage overflow outside Adalat Bazaar lane", desc: "Foul sewage water is backing up from an inspection chamber into the narrow lane off Adalat Bazaar.", urg: "High", score: 83, city: "Patiala", loc: "Adalat Bazaar", pin: "147001", lat: 30.3376, lng: 76.3869 },
  { sub: "other_sanitation", title: "Uncollected market waste behind Adalat Bazaar", desc: "Vegetable and packaging waste piled behind the Adalat Bazaar corner is attracting stray animals.", urg: "Medium", score: 56, city: "Patiala", loc: "Adalat Bazaar", pin: "147001", lat: 30.3392, lng: 76.3881 },
  { sub: "drainage_waterlogging", title: "Standing wastewater at Fountain Chowk crossing", desc: "Drain backflow leaves stagnant water across the pedestrian crossing on the Mall Road approach.", urg: "Medium", score: 62, city: "Patiala", loc: "Fountain Chowk", pin: "147001", lat: 30.3384, lng: 76.3852 },
  { sub: "other_sanitation", title: "Garbage dump beside Adalat Bazaar temple gate", desc: "Household waste bags dumped beside the boundary wall have created a foul-smelling heap.", urg: "Medium", score: 54, city: "Patiala", loc: "Adalat Bazaar", pin: "147001", lat: 30.3401, lng: 76.3871 },
  { sub: "drainage_damage", title: "Collapsed drain grille near Fountain Chowk", desc: "A rusted iron storm grille has caved in along the edge of the Fountain Chowk turning.", urg: "High", score: 76, city: "Patiala", loc: "Fountain Chowk", pin: "147001", lat: 30.3395, lng: 76.3862 },
  { sub: "drainage_blocked_drain", title: "Choked storm drain outside Adalat Bazaar market", desc: "Silt and polythene have blocked the roadside drain outside Adalat Bazaar, causing water to stagnate.", urg: "Medium", score: 60, city: "Patiala", loc: "Adalat Bazaar", pin: "147001", lat: 30.3383, lng: 76.3875 },

  // Patiala Hotspot B: Sanauri Adda (center 30.3268, 76.4015) — 9 potholes & road damage
  { sub: "road_potholes", title: "Deep pothole at Sanauri Adda bus turning", desc: "A deep crater on the main turning forces buses and auto-rickshaws to swerve into oncoming traffic.", urg: "High", score: 79, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3268, lng: 76.4015 },
  { sub: "road_damaged_surface", title: "Broken asphalt stretch near Sanauri Adda gate", desc: "Nearly 40 metres of top-coat asphalt has broken into loose stones along the Sanauri Adda approach.", urg: "High", score: 73, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3259, lng: 76.4024 },
  { sub: "road_potholes", title: "Cluster of potholes outside Sanauri Adda market", desc: "Three adjacent potholes outside the wholesale stalls fill with muddy water and stall two-wheelers.", urg: "Critical", score: 88, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3277, lng: 76.4006 },
  { sub: "road_footpath", title: "Sunken footpath paving slabs at Sanauri Adda", desc: "Broken concrete slabs along the pedestrian walkway make it unsafe for elderly commuters.", urg: "Medium", score: 58, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3263, lng: 76.4004 },
  { sub: "road_damaged_surface", title: "Loose gravel patch on Sanauri Adda link road", desc: "Unfinished patch work has left loose gravel across the bend, causing bikes to skid.", urg: "Medium", score: 61, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3275, lng: 76.4026 },
  { sub: "road_potholes", title: "Crater beside Sanauri Adda petrol pump", desc: "A sharp-edged pothole near the petrol pump exit has damaged several vehicle tyres this week.", urg: "High", score: 75, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3256, lng: 76.4011 },
  { sub: "road_obstruction", title: "Caved-in road shoulder near Sanauri Adda bridge", desc: "Part of the road shoulder has subsided, narrowing the carriageway during peak morning hours.", urg: "High", score: 77, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3281, lng: 76.4018 },
  { sub: "road_potholes", title: "Deep pothole near Sanauri Adda main turning", desc: "Large pothole on the Sanauri Adda turning slows traffic and splashes muddy water onto pedestrians.", urg: "Medium", score: 64, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3270, lng: 76.4019 },
  { sub: "road_damaged_surface", title: "Rutted bitumen surface at Sanauri Adda chowk", desc: "Heavy trucks have created deep ruts in the road surface across the Sanauri Adda junction.", urg: "Low", score: 38, city: "Patiala", loc: "Sanauri Adda", pin: "147001", lat: 30.3261, lng: 76.4029 },

  // Patiala Hotspot C: Tripuri (center 30.3518, 76.3735) — 9 streetlight failures & electrical
  { sub: "electricity_streetlight", title: "Four streetlights dark in Tripuri Main Market", desc: "Four consecutive LED streetlights along Tripuri Main Market have been out since last week.", urg: "High", score: 72, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3518, lng: 76.3735 },
  { sub: "electricity_streetlight", title: "Unlit lane behind Tripuri Gurudwara Sahib", desc: "The street lamps in the residential lane behind Tripuri Gurudwara are not turning on after dusk.", urg: "Medium", score: 59, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3526, lng: 76.3724 },
  { sub: "electricity_exposed_wire", title: "Exposed live cable on pole in Tripuri Block B", desc: "Damaged insulation on a low feeder wire beside the corner pole sparks during damp evenings.", urg: "Critical", score: 93, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3509, lng: 76.3746 },
  { sub: "electricity_pole", title: "Leaning streetlight pole near Tripuri school", desc: "A concrete lighting pole has tilted toward the street after soil erosion around its base.", urg: "High", score: 80, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3529, lng: 76.3742 },
  { sub: "electricity_streetlight", title: "Dark stretch from Tripuri Chowk to park gate", desc: "Evening walkers face total darkness along a 150-metre stretch because three lamps failed.", urg: "Medium", score: 57, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3506, lng: 76.3729 },
  { sub: "electricity_outage", title: "Repeated phase outage in Tripuri Town", desc: "Streetlights and nearby houses in Tripuri experience nightly phase drops after 9 PM.", urg: "High", score: 71, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3522, lng: 76.3751 },
  { sub: "electricity_streetlight", title: "Flickering LED lamps along Tripuri link street", desc: "Two high-mast fixtures keep flickering through the night outside the residential row.", urg: "Low", score: 35, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3512, lng: 76.3719 },
  { sub: "electricity_streetlight", title: "Streetlight outage at Tripuri Main Market corner", desc: "Three streetlights at the Tripuri Main Market corner remain dark throughout the evening.", urg: "Medium", score: 61, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3515, lng: 76.3739 },
  { sub: "electricity_other", title: "Open feeder pillar box in Tripuri Sector 1", desc: "The metal door of the roadside streetlight control box is missing, leaving switches exposed.", urg: "High", score: 81, city: "Patiala", loc: "Tripuri", pin: "147004", lat: 30.3531, lng: 76.3731 },

  // Patiala Hotspot D: Urban Estate Phase 2 (center 30.3442, 76.4165) — 8 water supply issues
  { sub: "water_leakage", title: "Burst water pipeline in Urban Estate Phase 2", desc: "Clean supply water is gushing out of a cracked main pipe joint near the Phase 2 park lane.", urg: "High", score: 79, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3442, lng: 76.4165 },
  { sub: "water_pressure", title: "Low water pressure in Urban Estate Phase 2", desc: "Morning water pressure has dropped too low to reach first-floor storage tanks in Block B.", urg: "Medium", score: 56, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3451, lng: 76.4154 },
  { sub: "water_contamination", title: "Muddy tap water in Urban Estate Phase 2", desc: "Residents are receiving turbid brown water during the first twenty minutes of morning supply.", urg: "High", score: 84, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3433, lng: 76.4176 },
  { sub: "water_shortage", title: "Irregular supply timings in Urban Estate Phase 2", desc: "Water supply in Block C has been cut to barely 25 minutes a day without prior notice.", urg: "Medium", score: 63, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3448, lng: 76.4180 },
  { sub: "water_supply_disruption", title: "No evening water near Urban Estate Phase 2 market", desc: "Shops and flats behind the Phase 2 market have had no evening water flow for four days.", urg: "High", score: 75, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3429, lng: 76.4158 },
  { sub: "water_leakage", title: "Leaking water pipe near Urban Estate Phase 2 park", desc: "Continuous leakage from a burst joint near Urban Estate Phase 2 park is wasting clean water.", urg: "Medium", score: 60, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3439, lng: 76.4169 },
  { sub: "water_pressure", title: "Weak morning tap flow in Urban Estate Phase 2", desc: "End-of-line houses near the outer ring road receive only a slow trickle every morning.", urg: "Low", score: 36, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3456, lng: 76.4161 },
  { sub: "water_contamination", title: "Foul odour in drinking water at Phase 2 Block A", desc: "Tap water carries a musty sewage smell after yesterday's pipeline repair work.", urg: "High", score: 86, city: "Patiala", loc: "Urban Estate Phase 2", pin: "147002", lat: 30.3436, lng: 76.4149 },

  // Patiala Scattered — 10 complaints across Leela Bhawan, Bhupindra Road, Model Town
  { sub: "other_traffic_enforcement", title: "Double-parked cars blocking Leela Bhawan lane", desc: "Shoppers parking in two rows outside Leela Bhawan complex block ambulances and local buses.", urg: "High", score: 71, city: "Patiala", loc: "Leela Bhawan", pin: "147001", lat: 30.3358, lng: 76.3822 },
  { sub: "road_signs_signals", title: "Dead traffic signal at Leela Bhawan chowk", desc: "The pedestrian and turn indicator phases at Leela Bhawan junction have been blank since Tuesday.", urg: "High", score: 80, city: "Patiala", loc: "Leela Bhawan", pin: "147001", lat: 30.3367, lng: 76.3836 },
  { sub: "other_parks_trees", title: "Low tree branches over Bhupindra Road footpath", desc: "Untrimmed branches hang at eye level along Bhupindra Road near the college boundary wall.", urg: "Low", score: 32, city: "Patiala", loc: "Bhupindra Road", pin: "147001", lat: 30.3332, lng: 76.3775 },
  { sub: "other_public_safety", title: "Broken culvert railing on Bhupindra Road", desc: "A two-metre section of iron guardrail beside the Bhupindra Road bridge has come loose.", urg: "High", score: 77, city: "Patiala", loc: "Bhupindra Road", pin: "147001", lat: 30.3324, lng: 76.3792 },
  { sub: "other_public_health", title: "Mosquito breeding pool in Model Town Patiala", desc: "Stagnant water collected in an empty corner plot in Model Town has visible larvae.", urg: "High", score: 74, city: "Patiala", loc: "Model Town", pin: "147001", lat: 30.3472, lng: 76.3948 },
  { sub: "other_general", title: "Damaged ward noticeboard in Model Town park", desc: "The municipal helpline and ward contact board near Model Town park gate has rusted and peeled.", urg: "Low", score: 25, city: "Patiala", loc: "Model Town", pin: "147001", lat: 30.3485, lng: 76.3962 },
  { sub: "other_parks_trees", title: "Fallen branch blocking jogging track in Model Town", desc: "A heavy branch snapped during winds and has been lying across the neighbourhood park path.", urg: "Low", score: 34, city: "Patiala", loc: "Model Town", pin: "147001", lat: 30.3461, lng: 76.3931 },
  { sub: "other_traffic_enforcement", title: "School gate congestion on Bhupindra Road", desc: "Unregulated auto-rickshaw parking covers both lanes outside the school gate at 2 PM.", urg: "Medium", score: 65, city: "Patiala", loc: "Bhupindra Road", pin: "147001", lat: 30.3340, lng: 76.3760 },
  { sub: "other_public_safety", title: "Unlit blind curve near Leela Bhawan underpass", desc: "Missing cat-eye reflectors and a dark corner lamp create collision risks at night.", urg: "High", score: 73, city: "Patiala", loc: "Leela Bhawan", pin: "147001", lat: 30.3350, lng: 76.3808 },
  { sub: "other_public_health", title: "Open waste burning behind Model Town market", desc: "Dry leaves and plastic scrap are burned every evening behind the Model Town booth market.", urg: "Medium", score: 58, city: "Patiala", loc: "Model Town", pin: "147001", lat: 30.3479, lng: 76.3924 },

  // Ludhiana — 12 complaints (lat 30.85..30.97, lng 75.78..75.92)
  { sub: "road_potholes", title: "Deep potholes on Model Town Extension road", desc: "Broken stretches near the Model Town market roundabout slow morning traffic to a crawl.", urg: "High", score: 76, city: "Ludhiana", loc: "Model Town", pin: "141002", lat: 30.8862, lng: 75.8421 },
  { sub: "other_sanitation", title: "Overflowing garbage point in Sarabha Nagar", desc: "Secondary collection bins near Sarabha Nagar main market have remained uncleared for two days.", urg: "Medium", score: 58, city: "Ludhiana", loc: "Sarabha Nagar", pin: "141001", lat: 30.8924, lng: 75.8216 },
  { sub: "other_sanitation", title: "Uncleaned garbage dump at Sarabha Nagar market", desc: "Spilled garbage around the Sarabha Nagar market bins is blocking the pedestrian pavement.", urg: "Medium", score: 55, city: "Ludhiana", loc: "Sarabha Nagar", pin: "141001", lat: 30.8929, lng: 75.8221 },
  { sub: "drainage_blocked_drain", title: "Choked roadside gully in Civil Lines Ludhiana", desc: "Water pools outside the Civil Lines dispensary after even brief rain due to blocked inlets.", urg: "Medium", score: 62, city: "Ludhiana", loc: "Civil Lines", pin: "141001", lat: 30.9145, lng: 75.8412 },
  { sub: "other_traffic_enforcement", title: "Encroached parking lane in Ghumar Mandi", desc: "Double-parked cars along Ghumar Mandi bazaar leave barely one narrow lane for emergency vehicles.", urg: "High", score: 74, city: "Ludhiana", loc: "Ghumar Mandi", pin: "141001", lat: 30.9038, lng: 75.8376 },
  { sub: "electricity_streetlight", title: "Dark streetlights near Sarabha Nagar Kipps market", desc: "Six pole lights along the inner market road have been dead for five nights.", urg: "Medium", score: 59, city: "Ludhiana", loc: "Sarabha Nagar", pin: "141001", lat: 30.8908, lng: 75.8195 },
  { sub: "water_leakage", title: "Water main seepage near Model Town Ludhiana", desc: "Clean drinking water is leaking steadily through a cracked road joint near Block D.", urg: "High", score: 73, city: "Ludhiana", loc: "Model Town", pin: "141002", lat: 30.8841, lng: 75.8465 },
  { sub: "drainage_sewage_overflow", title: "Sewage backflow in Ghumar Mandi side lane", desc: "Overflowing sewer manhole covers are flooding the residential lane off Ghumar Mandi.", urg: "Critical", score: 89, city: "Ludhiana", loc: "Ghumar Mandi", pin: "141001", lat: 30.9052, lng: 75.8391 },
  { sub: "road_footpath", title: "Damaged kerb stones along Civil Lines avenue", desc: "Cracked pavement tiles force pedestrians to walk on the busy main carriageway.", urg: "Low", score: 36, city: "Ludhiana", loc: "Civil Lines", pin: "141001", lat: 30.9162, lng: 75.8448 },
  { sub: "electricity_exposed_wire", title: "Low-hanging power cable in Civil Lines Ludhiana", desc: "A snapped service cable hangs near the bus stop railing in Civil Lines.", urg: "Critical", score: 92, city: "Ludhiana", loc: "Civil Lines", pin: "141001", lat: 30.9128, lng: 75.8384 },
  { sub: "other_parks_trees", title: "Unkempt hedges blocking sightline in Model Town", desc: "Tall overgrown shrubs at the corner park obscure oncoming traffic at the T-junction.", urg: "Low", score: 31, city: "Ludhiana", loc: "Model Town", pin: "141002", lat: 30.8884, lng: 75.8398 },
  { sub: "water_contamination", title: "Discoloured morning water in Ghumar Mandi", desc: "Residents noticed brown sediment in tap water following overnight pipe work.", urg: "High", score: 81, city: "Ludhiana", loc: "Ghumar Mandi", pin: "141001", lat: 30.9021, lng: 75.8352 },

  // Amritsar — 9 complaints (lat 31.59..31.68, lng 74.82..74.93)
  { sub: "road_potholes", title: "Worn asphalt surface on Lawrence Road", desc: "Several deep potholes near the Lawrence Road crossing slow down evening commuters.", urg: "High", score: 75, city: "Amritsar", loc: "Lawrence Road", pin: "143001", lat: 31.6412, lng: 74.8764 },
  { sub: "other_sanitation", title: "Delayed garbage pickup in Ranjit Avenue Block B", desc: "Door-to-door waste collection carts have skipped Block B lanes for three mornings.", urg: "Medium", score: 54, city: "Amritsar", loc: "Ranjit Avenue", pin: "143001", lat: 31.6554, lng: 74.8632 },
  { sub: "drainage_blocked_drain", title: "Clogged storm channel near Hall Bazaar gate", desc: "Shop runoff and litter have blocked the drain channel outside Hall Bazaar.", urg: "Medium", score: 61, city: "Amritsar", loc: "Hall Bazaar", pin: "143006", lat: 31.6248, lng: 74.8758 },
  { sub: "electricity_streetlight", title: "Dark approach road in Ranjit Avenue District Centre", desc: "Multiple street lamps along the District Centre parking loop are out of order.", urg: "Medium", score: 57, city: "Amritsar", loc: "Ranjit Avenue", pin: "143001", lat: 31.6572, lng: 74.8665 },
  { sub: "water_pressure", title: "Weak water supply in Hall Bazaar inner lanes", desc: "Upper-floor homes in Hall Bazaar receive very low water pressure during morning hours.", urg: "Medium", score: 53, city: "Amritsar", loc: "Hall Bazaar", pin: "143006", lat: 31.6235, lng: 74.8741 },
  { sub: "other_traffic_enforcement", title: "Unregulated e-rickshaw stand at Hall Bazaar", desc: "E-rickshaws parked across both lanes block movement toward the heritage walkway.", urg: "High", score: 72, city: "Amritsar", loc: "Hall Bazaar", pin: "143006", lat: 31.6261, lng: 74.8772 },
  { sub: "other_public_safety", title: "Broken pedestrian bollard on Lawrence Road", desc: "Uprooted metal bollards leave protruding bolts along the Lawrence Road walkway.", urg: "High", score: 74, city: "Amritsar", loc: "Lawrence Road", pin: "143001", lat: 31.6429, lng: 74.8781 },
  { sub: "water_leakage", title: "Pipeline leak beside Ranjit Avenue park", desc: "A leaking valve chamber is flooding the corner parking bay in Ranjit Avenue.", urg: "High", score: 76, city: "Amritsar", loc: "Ranjit Avenue", pin: "143001", lat: 31.6541, lng: 74.8614 },
  { sub: "other_public_health", title: "Stagnant drain pool behind Lawrence Road shops", desc: "Blocked greywater behind commercial booths is causing mosquito breeding.", urg: "Medium", score: 63, city: "Amritsar", loc: "Lawrence Road", pin: "143001", lat: 31.6398, lng: 74.8749 },

  // Jalandhar — 7 complaints (lat 31.28..31.37, lng 75.52..75.63)
  { sub: "road_damaged_surface", title: "Cracked tarmac near Model Town Jalandhar", desc: "Deep longitudinal cracks and loose stones make braking difficult near Model Town market.", urg: "Medium", score: 60, city: "Jalandhar", loc: "Model Town", pin: "144003", lat: 31.3095, lng: 75.5732 },
  { sub: "drainage_waterlogging", title: "Rainwater logging at Basti Adda chowk", desc: "Even light rainfall submerges the Basti Adda junction due to clogged catch basins.", urg: "High", score: 78, city: "Jalandhar", loc: "Basti Adda", pin: "144001", lat: 31.3264, lng: 75.5654 },
  { sub: "electricity_streetlight", title: "Streetlights not working in Adarsh Nagar", desc: "Five lamps on the main Adarsh Nagar park road have been non-functional for a week.", urg: "Medium", score: 56, city: "Jalandhar", loc: "Adarsh Nagar", pin: "144008", lat: 31.3218, lng: 75.5689 },
  { sub: "other_sanitation", title: "Open garbage heap near Basti Adda", desc: "Mixed commercial waste dumped near the corner transformer has not been lifted.", urg: "Medium", score: 57, city: "Jalandhar", loc: "Basti Adda", pin: "144001", lat: 31.3278, lng: 75.5671 },
  { sub: "water_contamination", title: "Turbid water supply in Adarsh Nagar lane 4", desc: "Households noticed sandy residue and yellowish colour in morning tap water.", urg: "High", score: 82, city: "Jalandhar", loc: "Adarsh Nagar", pin: "144008", lat: 31.3204, lng: 75.5702 },
  { sub: "road_signs_signals", title: "Faded zebra crossing outside Model Town school", desc: "School crossing markings have completely worn off on the busy two-lane road.", urg: "High", score: 71, city: "Jalandhar", loc: "Model Town", pin: "144003", lat: 31.3081, lng: 75.5754 },
  { sub: "other_general", title: "Missing street name signage in Model Town", desc: "Damaged directional boards make it hard for ambulances to locate inner blocks.", urg: "Low", score: 28, city: "Jalandhar", loc: "Model Town", pin: "144003", lat: 31.3112, lng: 75.5718 },

  // Mohali — 6 complaints (lat 30.66..30.74, lng 76.67..76.77)
  { sub: "road_potholes", title: "Potholes on Phase 3B2 market approach", desc: "Deep potholes near the Phase 3B2 parking entry jolt vehicles and accumulate water.", urg: "Medium", score: 62, city: "Mohali", loc: "Phase 3B2", pin: "160059", lat: 30.7082, lng: 76.7164 },
  { sub: "other_sanitation", title: "Overflowing waste bins in Phase 7 Mohali", desc: "Segregated bins behind Phase 7 booths are overflowing onto the service lane.", urg: "Medium", score: 55, city: "Mohali", loc: "Phase 7", pin: "160062", lat: 30.7005, lng: 76.7218 },
  { sub: "electricity_pole", title: "Corroded lighting pole in Sector 68 Mohali", desc: "A rusted streetlamp pole near Sector 68 community centre leans dangerously.", urg: "High", score: 75, city: "Mohali", loc: "Sector 68", pin: "160062", lat: 30.6914, lng: 76.7235 },
  { sub: "water_leakage", title: "Underground supply leak in Phase 10 Mohali", desc: "Water seeps continuously through pavement joints outside Phase 10 houses.", urg: "High", score: 74, city: "Mohali", loc: "Phase 10", pin: "160062", lat: 30.6865, lng: 76.7294 },
  { sub: "drainage_open_manhole", title: "Broken manhole cover in Phase 3B2 residential lane", desc: "A cracked concrete manhole lid near the park gate risks collapsing under vehicles.", urg: "Critical", score: 90, city: "Mohali", loc: "Phase 3B2", pin: "160059", lat: 30.7096, lng: 76.7148 },
  { sub: "other_parks_trees", title: "Broken park lights and benches in Sector 68", desc: "Overgrown grass and broken seating make the Sector 68 green belt unusable at dusk.", urg: "Low", score: 33, city: "Mohali", loc: "Sector 68", pin: "160062", lat: 30.6931, lng: 76.7252 },

  // Bathinda — 5 complaints (lat 30.17..30.25, lng 74.90..74.99)
  { sub: "water_shortage", title: "Low water supply hours in Civil Lines Bathinda", desc: "Morning water supply in Civil Lines ends within 30 minutes at low pressure.", urg: "Medium", score: 58, city: "Bathinda", loc: "Civil Lines", pin: "151001", lat: 30.2118, lng: 74.9482 },
  { sub: "road_potholes", title: "Sunken road patch on Ajit Road Bathinda", desc: "A sunken trench after cable laying on Ajit Road has turned into a wide pothole.", urg: "High", score: 74, city: "Bathinda", loc: "Ajit Road", pin: "151001", lat: 30.2046, lng: 74.9562 },
  { sub: "drainage_sewage_overflow", title: "Sewage overflow in Model Town Phase 1 Bathinda", desc: "Blocked main sewer line causes foul water to pool along Street 3.", urg: "High", score: 82, city: "Bathinda", loc: "Model Town Phase 1", pin: "151001", lat: 30.2194, lng: 74.9612 },
  { sub: "electricity_streetlight", title: "Non-working streetlights along Bibiwala Road", desc: "A 300-metre stretch near the Bibiwala Road turning remains pitch dark after 7 PM.", urg: "Medium", score: 61, city: "Bathinda", loc: "Bibiwala Road", pin: "151001", lat: 30.2156, lng: 74.9718 },
  { sub: "other_sanitation", title: "Uncollected roadside litter near Bathinda bus stand", desc: "Plastic and food waste dumped beside the service road has accumulated over four days.", urg: "Medium", score: 52, city: "Bathinda", loc: "Civil Lines", pin: "151001", lat: 30.2094, lng: 74.9451 },

  // Other Punjab Towns — 6 complaints (Hoshiarpur 2, Pathankot 2, Sangrur 1, Fazilka 1)
  { sub: "road_damaged_surface", title: "Broken road stretch on Phagwara Road Hoshiarpur", desc: "Damaged asphalt near the bridge approach causes severe dust and slow traffic.", urg: "Medium", score: 60, city: "Hoshiarpur", loc: "Phagwara Road", pin: "146001", lat: 31.5126, lng: 75.9088 },
  { sub: "water_leakage", title: "Leaking street standpipe in Model Town Hoshiarpur", desc: "A damaged public tap joint wastes water onto the residential lane every morning.", urg: "Medium", score: 55, city: "Hoshiarpur", loc: "Model Town", pin: "146001", lat: 31.5174, lng: 75.9152 },
  { sub: "drainage_blocked_drain", title: "Silt-filled roadside drain on Dalhousie Road", desc: "Hillside runoff clogs the Dalhousie Road drain and overflows onto the shops.", urg: "High", score: 73, city: "Pathankot", loc: "Dalhousie Road", pin: "145001", lat: 32.2662, lng: 75.6458 },
  { sub: "electricity_streetlight", title: "Broken streetlight poles on Dhangu Road Pathankot", desc: "Three streetlights near Dhangu Road crossing have stayed off for two weeks.", urg: "Medium", score: 57, city: "Pathankot", loc: "Dhangu Road", pin: "145001", lat: 32.2618, lng: 75.6394 },
  { sub: "other_sanitation", title: "Overflowing garbage cart near Dhuri Gate Sangrur", desc: "Waste around the Dhuri Gate collection point has spilled across half the lane.", urg: "Medium", score: 54, city: "Sangrur", loc: "Dhuri Gate", pin: "148001", lat: 30.2462, lng: 75.8414 },
  { sub: "water_pressure", title: "Low tap pressure near Clock Tower Fazilka", desc: "Households around Clock Tower Road receive inadequate morning water supply.", urg: "Medium", score: 56, city: "Fazilka", loc: "Clock Tower Road", pin: "152123", lat: 30.4041, lng: 74.0276 },

  // Additional cases in Fazilka, Bathinda and Jalandhar
  { sub: "other_sanitation", title: "Uncollected waste beside the Clock Tower shops", desc: "Shopkeepers have tied the waste bags shut, but dogs have torn several open since the last pickup.", urg: "High", score: 77, city: "Fazilka", loc: "Clock Tower Road", pin: "152123", lat: 30.4045, lng: 74.0274 },
  { sub: "other_sanitation", title: "Overflowing bin behind the Clock Tower market", desc: "The bin in the service lane is full and the morning collection cart missed the lane twice.", urg: "Medium", score: 62, city: "Fazilka", loc: "Clock Tower Road", pin: "152123", lat: 30.4047, lng: 74.0278 },
  { sub: "road_potholes", title: "Pothole at the turn off Ajit Road", desc: "A wheel-sized hole on the inside of the bend fills with water and is hard to see at dusk.", urg: "High", score: 76, city: "Bathinda", loc: "Ajit Road", pin: "151001", lat: 30.2051, lng: 74.9558 },
  { sub: "drainage_waterlogging", title: "Water standing at the Basti Adda bus pickup point", desc: "Water covers the kerb after rain and passengers have to board from the road.", urg: "Medium", score: 63, city: "Jalandhar", loc: "Basti Adda", pin: "144001", lat: 31.3261, lng: 75.5659 },
  { sub: "electricity_streetlight", title: "Two dark streetlights in Civil Lines", desc: "Both lamps beside the park entrance stay dark after the other lights switch on.", urg: "Medium", score: 58, city: "Bathinda", loc: "Civil Lines", pin: "151001", lat: 30.212, lng: 74.9478 },
  { sub: "water_leakage", title: "Supply pipe leaking near Clock Tower Road", desc: "Clear water seeps through a pipe joint each morning and collects outside the shops.", urg: "High", score: 74, city: "Fazilka", loc: "Clock Tower Road", pin: "152123", lat: 30.4037, lng: 74.028 },
  { sub: "road_footpath", title: "Raised paving beside the Model Town crossing", desc: "A loose paving slab tips underfoot at the approach to the crossing.", urg: "Medium", score: 59, city: "Jalandhar", loc: "Model Town", pin: "144003", lat: 31.3092, lng: 75.5738 },
  { sub: "electricity_exposed_wire", title: "Open cable box beside the Civil Lines shelter", desc: "The cabinet door has come away, leaving wires within reach of passengers.", urg: "Critical", score: 92, city: "Bathinda", loc: "Civil Lines", pin: "151001", lat: 30.2115, lng: 74.9472 },
  { sub: "other_traffic_enforcement", title: "Delivery vans obstructing the Adarsh Nagar turn", desc: "Vans unloading around school closing time leave too little room for the bus to turn.", urg: "High", score: 71, city: "Jalandhar", loc: "Adarsh Nagar", pin: "144008", lat: 31.3216, lng: 75.5691 },
  { sub: "drainage_sewage_overflow", title: "Wastewater rising through a market lane cover", desc: "Wastewater seeps from the inspection cover onto the walking route to the market.", urg: "High", score: 82, city: "Fazilka", loc: "Clock Tower Road", pin: "152123", lat: 30.4049, lng: 74.0268 },
];

const departments = Object.entries(categoryDepartmentMap);
const models = Object.fromEntries(
  ["Department", "User", "Complaint", "StatusTimeline", "Feedback", "EscalationLog"]
    .map(name => [name, require("../../models/" + name)])
);

function makeManifest(target, reused, { anchor = new Date(), citizenPassword, staffPassword } = {}) {
  if (!citizenPassword || !staffPassword) {
    throw new Error("Citizen and staff passwords are required to build the seed manifest.");
  }
  const admins = ADMIN_SEEDS.map(([name, email]) => ({
    name,
    email,
    role: "admin",
    department: null,
    city: "Patiala",
    password: staffPassword,
    loginRoute: "/login",
  }));
  const officers = OFFICER_SEEDS.map(([category, name, email]) => ({
    name,
    email,
    role: "department_officer",
    department: categoryDepartmentMap[category],
    city: "Patiala",
    password: staffPassword,
    loginRoute: "/login",
  }));
  const citizens = CITIZEN_SEEDS.map(([name, email, city]) => ({
    name,
    email,
    role: "citizen",
    department: null,
    city,
    password: citizenPassword,
    loginRoute: "/login",
  }));
  // Order: citizens (88), department_officer (10), admin (2) => 100 accounts.
  const accounts = [...citizens, ...officers, ...admins];
  return {
    seed: SEED,
    target,
    nonce: randomBytes(24).toString("hex"),
    anchor: anchor.toISOString(),
    reused,
    accounts,
  };
}

function buildRows(m) {
  const id = key => new Types.ObjectId(createHash("sha256").update([SEED, m.nonce, key].join("/")).digest("hex").slice(0, 24));
  const rows = Object.fromEntries(Object.keys(models).map(k => [k, []]));
  const anchor = Date.parse(m.anchor);
  const since = new Date(anchor - 65 * DAY);
  const deptIds = {};
  for (const [category, name] of departments) {
    deptIds[name] = m.reused[category] ? new Types.ObjectId(m.reused[category]) : id("dept/" + category);
    if (!m.reused[category]) {
      rows.Department.push({
        _id: deptIds[name],
        name,
        category,
        description: "Handles civic complaints under " + name + ".",
        createdAt: since,
        updatedAt: since,
      });
    }
  }

  const adminAccounts = m.accounts.filter(a => a.role === "admin");
  const primaryAdminId = id(adminAccounts[0].email);

  const officers = {};
  const admins = [];
  const citizens = [];
  for (const account of m.accounts) {
    const user = {
      _id: id(account.email),
      name: account.name,
      email: account.email,
      password: account.password,
      role: account.role,
      city: account.city || "Patiala",
      isActive: true,
      isApproved: true,
      approvalStatus: "Approved",
      trustScore: 50,
      departmentIds: [],
      createdAt: since,
      updatedAt: since,
    };
    if (account.role === "admin") {
      user.approvedAt = new Date(anchor);
      user.updatedAt = new Date(anchor);
      admins.push(user);
    } else if (account.role === "department_officer") {
      Object.assign(user, {
        departmentIds: [deptIds[account.department]],
        approvedBy: primaryAdminId,
        approvedAt: new Date(anchor),
        updatedAt: new Date(anchor),
      });
      officers[account.department] = user;
    } else {
      citizens.push(user);
    }
    rows.User.push(user);
  }

  for (let i = 0; i < COMPLAINT_SPECS.length; i++) {
    const spec = COMPLAINT_SPECS[i];
    const bounds = CITY_BOUNDS[spec.city];
    const top = Object.keys(SUBCATEGORIES_BY_TOP_LEVEL).find(key =>
      SUBCATEGORIES_BY_TOP_LEVEL[key].includes(spec.sub)
    );
    const category = SUBCATEGORY_TO_LEGACY[spec.sub];
    const department = getDepartmentByCategory(category, spec.sub);
    // Give main citizen (index 0) 13 complaints and remaining 87 citizens 1 complaint each => 100 total.
    const citizen = i < 13 ? citizens[0] : citizens[i - 12];
    const officer = officers[department];
    const actingAdmin = admins[i % admins.length];
    const slot = (i * 37) % 100;
    const status =
      slot < 25 ? S.ASSIGNED :
      slot < 50 ? S.IN_PROGRESS :
      slot < 75 ? S.RESOLVED :
      slot < 85 ? S.ESCALATED :
      slot < 95 ? S.CLOSED :
      S.REJECTED;
    // Spread createdAt over the last 60 days (0.6d to 58.6d before anchor).
    const createdAt = new Date(anchor - (0.6 + ((i * 43) % 100) * 0.58) * DAY);
    const step = Math.min(8 * 3600000, Math.floor((anchor - createdAt.getTime()) / 8));
    const districtPart = bounds.district !== spec.city ? `, ${bounds.district}` : "";
    const fullAddress = `${spec.loc}, ${spec.city}${districtPart}, ${bounds.state} ${spec.pin}`;
    const c = {
      _id: id("complaint/" + i),
      complaintId: "CP-2026-" + String(i + 1).padStart(4, "0"),
      title: spec.title,
      description: spec.desc,
      category,
      topLevelCategory: top,
      subcategory: spec.sub,
      userSelectedCategory: top,
      urgency: spec.urg,
      aiScore: spec.score,
      aiReason: "Illustrative priority for a synthetic civic report.",
      modelVersion: "synthetic-fixture",
      predictedCategory: null,
      predictedTopLevelCategory: null,
      categorySource: "rules",
      priorityDeptSource: "rules",
      triageStatus: "user_selected",
      triageJob: "overridden",
      intakePending: false,
      triageEventPending: false,
      reportedBy: citizen._id,
      assignedTo: officer._id,
      assignedDepartmentId: deptIds[department],
      department,
      location: {
        city: spec.city,
        state: bounds.state,
        address: fullAddress,
        lat: spec.lat,
        lng: spec.lng,
      },
      status,
      createdAt,
      updatedAt: createdAt,
    };

    let sequence = 0;
    function event(state, title, actor, message = title) {
      const at = new Date(+createdAt + sequence * step);
      rows.StatusTimeline.push({
        _id: id("event/" + i + "/" + sequence++),
        complaint: c._id,
        status: state,
        title,
        message,
        updatedBy: actor._id,
        updatedByRole: actor.role,
        createdAt: at,
        updatedAt: at,
      });
      c.updatedAt = at;
      return at;
    }

    event(S.SUBMITTED, "Complaint submitted", citizen);
    event(S.ASSIGNED, "Assigned to " + department, actingAdmin);
    if (![S.ASSIGNED, S.REJECTED].includes(status)) {
      event(S.IN_PROGRESS, "Field inspection in progress", officer);
    }
    if ([S.RESOLVED, S.CLOSED].includes(status)) {
      c.resolutionNote = "Simulated work order marked complete in the synthetic dataset.";
      c.resolvedAt = event(S.RESOLVED, "Work order marked resolved", officer, c.resolutionNote);
    }
    if (status === S.CLOSED) {
      event(S.CLOSED, "Case closed after verification", actingAdmin);
    }
    if (status === S.REJECTED) {
      c.adminRemark = "Site inspection found the report outside municipal jurisdiction.";
      event(status, "Report rejected after jurisdiction review", actingAdmin, c.adminRemark);
    }
    if (status === S.ESCALATED) {
      c.isEscalated = true;
      c.escalationLevel = 1;
      c.escalatedAt = event(status, "Escalated for administrative coordination", actingAdmin);
      rows.EscalationLog.push({
        _id: id("escalation/" + i),
        complaint: c._id,
        complaintId: c.complaintId,
        reason: "Initial site inspection identified a need for multi-crew coordination.",
        oldLevel: "Department Officer",
        newLevel: "Admin",
        escalatedBy: actingAdmin._id,
        escalationType: "Manual",
        status: "Open",
        createdAt: c.escalatedAt,
        updatedAt: c.escalatedAt,
      });
    }
    if (status === S.CLOSED || (slot >= 50 && slot < 55)) {
      const rating = 2 + (i % 4);
      c.citizenFeedbackGiven = true;
      c.citizenRating = rating;
      const at = event(status, "Citizen feedback submitted", citizen, "Citizen rating " + rating + "/5.");
      citizen.trustScore = getTrustScoreAfterFeedback(citizen.trustScore, rating);
      citizen.trustBadge = getTrustBadge(citizen.trustScore);
      citizen.updatedAt = new Date(Math.max(+citizen.updatedAt, +at));
      rows.Feedback.push({
        _id: id("feedback/" + i),
        complaint: c._id,
        complaintId: c.complaintId,
        citizen: citizen._id,
        rating,
        isSatisfied: rating >= 3,
        comment: [
          "Would have appreciated an earlier status update.",
          "Repair was completed adequately.",
          "Helpful follow-up from the local department.",
          "Prompt response and clear status updates.",
        ][rating - 2],
        createdAt: at,
        updatedAt: at,
      });
    }
    rows.Complaint.push(c);
  }
  return rows;
}

module.exports = { SEED, MAIN, CITY_BOUNDS, CITIZEN_SEEDS, OFFICER_SEEDS, COMPLAINT_SPECS, models, departments, makeManifest, buildRows };
