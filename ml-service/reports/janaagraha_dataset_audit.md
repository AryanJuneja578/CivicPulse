# Janaagraha I Change My City Complaints Log audit

Audit date: 2026-11-17

Source named by the project owner: [Opencity Janaagraha resource](https://data.opencity.in/dataset/i-change-my-city-data/resource/a60abf5c-3a15-4967-af32-c3074248580f)

Supplied file audited: `C:\Users\aryan\Downloads\5f99b09a-64b5-45f0-ab18-4cf0a0cabf6d.csv`

No model was trained. The source CSV was read only and was not modified.

## 1. Dataset overview

| Measure | Verified result |
|---|---:|
| File size | 8,377,752 bytes |
| Records | 16,071 |
| Columns | 17 |
| File encoding required | Windows-1252 / cp1252; UTF-8 decoding failed |
| Parsed created_at range | 2019-01-01 06:33 through 2022-07-31 20:08 |
| Invalid created_at values with mixed-format parsing | 0 |
| Unique original category_title values | 43 non-null |
| Unique original sub_category_title values | 220 non-null |

The date column contains mixed date formats. Parsing with a mixed-format parser gives the verified range above. A fixed single-format parser would incorrectly mark many slash-formatted dates invalid.

### Columns and types

| Column | Type | Null rows |
|---|---|---:|
| created_at | object | 0 |
| ward_id | int64 | 0 |
| title | object | 0 |
| description | object | 0 |
| sub_category_id | int64 | 0 |
| civic_agency_id | float64 | 619 |
| location | object | 0 |
| address | object | 7,193 |
| latitude | float64 | 0 |
| longitude | float64 | 0 |
| ward_title | object | 32 |
| category_id | float64 | 32 |
| category_title | object | 32 |
| sub_category_title | object | 18 |
| civic_agency_title | object | 655 |
| complaint_status_title | object | 0 |
| comment_count | int64 | 0 |

There is no obvious stable complaint identifier column in the supplied CSV. The numeric IDs present are ward, category, subcategory, and agency identifiers.

## 2. Data-quality report

| Check | Verified result |
|---|---:|
| Empty titles after trimming | 37 |
| Empty descriptions after trimming | 28 |
| Rows with both title and description empty | 0 |
| Distinct non-empty raw titles | 13,582 |
| Distinct non-empty raw descriptions | 15,377 |
| Title length median / mean / 90th percentile | 41 / 42.6 / 65 characters |
| Description length median / mean / 90th percentile | 158 / 218.1 / 464 characters |
| Non-null location rows | 16,071 |
| Non-null address rows | 8,878 |

The descriptions are substantially longer than the titles and are likely to contain more issue context. This is a recommendation for later comparison, not a measured model result: evaluate title-only, description-only, and combined text separately.

## 3. Original category distribution

| Original category_title | Records |
|---|---:|
| Mobility - Roads, Footpaths and Infrastructure | 5,072 |
| Garbage and Unsanitary Practices | 3,946 |
| Traffic and Road Safety | 967 |
| Yellow Spot | 948 |
| Animal Husbandry | 859 |
| Street lighting | 807 |
| Streetlights | 693 |
| Pollution | 437 |
| Others | 346 |
| Water Supply and Services | 320 |
| Sewerage Systems | 301 |
| Electricity and Power Supply | 228 |
| Crime and Safety | 143 |
| Storm Water Drains | 138 |
| Community Infrastructure and Services | 133 |
| Parks & Recreation | 121 |
| Roads and Footpaths | 113 |
| Trees and Saplings | 104 |
| Public Toilets | 61 |
| Lakes | 54 |
| Certificates | 53 |
| Sanitation | 39 |
| Public Transport - BMTC | 35 |
| Water Supply | 21 |
| Mobility - Roads, Public transport | 19 |
| Safety and Crime | 11 |
| Covid 19 | 11 |
| Fire Safety | 10 |
| Electricity & Power | 8 |
| Playgrounds | 7 |
| Public transport (BMTC and Metro) | 7 |
| PWD | 5 |
| Power supply | 5 |
| Solid Waste Management | 5 |
| Public Transport - KSRTC | 4 |
| Ration Card | 1 |
| EMP Grievance Redressal | 1 |
| Pension | 1 |
| Fire Pollution | 1 |
| Proibition & Sale of Tobacco products, Plastic carry bags | 1 |
| Animal Catcher | 1 |
| Parks & Garden | 1 |
| Waste Management | 1 |
| Missing | 32 |

The source taxonomy is much broader than CivicPulse's five classes. It also contains mixed source labels. For example, `Yellow Spot` includes footpaths, garbage/debris, toilets, and public urination, so its category name cannot be used as the label by itself.

## 4. Proposed five-category mapping policy

This is a transparent audit mapping, not a ground-truth label. It uses the most specific subcategory signal first, then a clear source category, then an unambiguous title/description signal for mixed or vague source categories.

| Signal | CivicPulse category |
|---|---|
| Sewerage, sewage, storm water, drains, waterlogging, flooding, manholes, septage, septic, rainwater drainage | Drainage |
| Streetlights, electricity, power supply, transformers, electrical poles, dangling wires, traffic/pedestrian lights, mast lights | Electricity |
| Water supply, water leakage, water pipeline, drinking water, water meter, water tank, borewells, public taps, water pollution, lakes | Water |
| Potholes, roads, footpaths, curbs, road signs/signage, lane markings, bridges, culverts, flyovers, underpasses, skywalks, asphalt/tarring | Road |
| Garbage, waste, litter, debris, dustbins, public toilets, public urination, pollution, animals, trees, parks, traffic behaviour, public transport, certificates, crime, property tax, and other non-target civic services | Other |

Priority is applied in this order: Drainage, Electricity, Water, Road, Other. This prevents a phrase such as waterlogging of roads from being silently labelled Road when the issue is more appropriately Drainage.

### Original category to provisional destination summary

The destination cells below show the row counts produced by the policy. A source category can appear in multiple destinations when its subcategories are mixed.

| Original category | Provisional destination counts |
|---|---|
| Mobility - Roads, Footpaths and Infrastructure | Road 4,524; Drainage 433; Other 100; Electricity 15 |
| Garbage and Unsanitary Practices | Other 3,941; Drainage 5 |
| Traffic and Road Safety | Other 758; Road 154; Electricity 55 |
| Yellow Spot | Other 374; Road 573; Water 1 |
| Animal Husbandry | Other 859 |
| Street lighting | Electricity 807 |
| Streetlights | Electricity 693 |
| Pollution | Other 408; Water 29 |
| Others | Manual review 178; Road 78; Other 58; Drainage 18; Water 8; Electricity 6 |
| Water Supply and Services | Water 320 |
| Sewerage Systems | Drainage 301 |
| Electricity and Power Supply | Electricity 228 |
| Crime and Safety | Other 143 |
| Storm Water Drains | Drainage 138 |
| Community Infrastructure and Services | Other 107; Road 21; Water 3; Electricity 2 |
| Parks & Recreation | Other 121 |
| Roads and Footpaths | Road 113 |
| Trees and Saplings | Other 104 |
| Public Toilets | Other 60; Drainage 1 |
| Lakes | Water 54 |
| Certificates | Other 53 |
| Sanitation | Drainage 39 |
| Public Transport - BMTC | Other 35 |
| Water Supply | Water 21 |
| Mobility - Roads, Public transport | Road 16; Electricity 2; Other 1 |
| Safety and Crime | Other 11 |
| Covid 19 | Other 11 |
| Fire Safety | Other 10 |
| Electricity & Power | Electricity 8 |
| Playgrounds | Other 7 |
| Public transport (BMTC and Metro) | Other 7 |
| PWD | Road 5 |
| Power supply | Electricity 5 |
| Solid Waste Management | Other 4; Drainage 1 |
| Public Transport - KSRTC | Other 4 |
| Ration Card | Other 1 |
| EMP Grievance Redressal | Other 1 |
| Pension | Other 1 |
| Fire Pollution | Other 1 |
| Proibition & Sale of Tobacco products, Plastic carry bags | Other 1 |
| Animal Catcher | Other 1 |
| Parks & Garden | Other 1 |
| Waste Management | Other 1 |
| Missing category | Manual review 18; Other 7; Road 7 |

The complete 220-value subcategory inventory and provisional mapping is in the separate [subcategory inventory appendix](janaagraha_subcategory_inventory.md).

## 5. Distribution after provisional mapping

| Provisional CivicPulse category | Records | Share |
|---|---:|---:|
| Other | 7,191 | 44.75% |
| Road | 5,491 | 34.17% |
| Electricity | 1,821 | 11.33% |
| Drainage | 936 | 5.82% |
| Water | 436 | 2.71% |
| Manual review | 196 | 1.22% |
| Total | 16,071 | 100.00% |

The counts are policy-dependent audit counts, not verified human labels. Excluding manual-review rows leaves 15,875 provisional training rows. Other is 16.49 times as large as Water; Road is 12.59 times as large as Water. Water is therefore the minority class and Other is broad.

The verified record-year distribution is 2019: 7,383; 2020: 4,492; 2021: 2,645; 2022: 1,551. The mapping should be recomputed after human review before using year-specific class counts for split decisions.

## 6. Ambiguous records and labels requiring review

The provisional policy leaves 196 records for manual review:

| Source subcategory | Records |
|---|---:|
| Others | 165 |
| Others - Others | 13 |
| Missing subcategory/category information | 18 |

The largest semantic ambiguity is the vague `Others` label. Records with that label were mapped only when the text contained one unambiguous domain signal. The remainder were not forced into a class.

Additional review is recommended for:

- flooding or waterlogging on roads, where Road and Drainage can both appear;
- road-side garbage/debris, where Road and Other can both be plausible;
- lake pollution, sewage entering lakes, and water-quality complaints, where Water, Drainage, and Other can overlap;
- mixed complaints containing more than one service issue;
- records with a missing source category or subcategory;
- category labels that conflict with their subcategory text.

## 7. Duplicate and leakage analysis

| Duplicate screen | Rows participating | Duplicate groups | Largest group |
|---|---:|---:|---:|
| Full-row exact duplicates | 59 | 26 | 3 |
| Raw title + description exact duplicates | 821 | 235 | 43 |
| Normalized title + description exact duplicates | 927 | 251 | 49 |
| Normalized title exact duplicates | 3,539 | 658 | 173 |
| Normalized description exact duplicates | 1,142 | 333 | 49 |

A character n-gram TF-IDF nearest-neighbor screen, considering the five nearest candidates per row and excluding exact normalized text matches, found 250 pairs at cosine similarity at least 0.95 and 482 pairs at least 0.90. This is a screening result, not an exhaustive all-pairs count.

Normalized title-plus-description duplicate groups span multiple calendar years in 45 groups containing 321 rows. Title-only duplicate groups span years much more often: 317 groups containing 2,566 rows. A random split would therefore leak repeated complaint wording across train and test.

## 8. Language analysis

The title-plus-description text in all 16,071 rows had no detected Devanagari, Kannada, Tamil, Telugu, Malayalam, Bengali/Assamese, Arabic, or Cyrillic characters. There were 485 rows containing non-ASCII characters, attributable to punctuation, non-breaking spaces, accented Latin characters, or encoding artifacts.

This supports “no non-Latin script detected,” not “all records are confirmed English.” English transliteration and short text can use only Latin characters. A language detector or human sample review is still needed if language filtering is required.

## 9. Privacy and licensing

The free-text fields contain potential personal information and should not be passed directly into training without a derived redacted copy.

| Privacy screen | Rows detected |
|---|---:|
| Email-like text in description | 11 |
| Phone-like text in description | 199 |
| 12-digit numeric identifier pattern in description | 2 |
| URL in description | 50 |
| Personal-marker phrases such as “Regards” or “my name is” in description | 694 |
| Non-empty address field | 8,878 |
| Non-empty location field | 16,071 |

The phone and personal-marker counts are pattern screens and can contain false positives. Names embedded in prose cannot be reliably detected by these regular expressions, so manual sampling and named-entity/PII review are required. Address, location, latitude, and longitude should be excluded from the text classifier unless there is a separate documented geospatial use case.

The CSV itself does not contain license metadata. Confirm the source page's license, attribution, permitted-use terms, and restrictions on personal or location data before redistributing the CSV, a derived dataset, or a trained model.

## 10. Training suitability

### Enough records and class balance

The provisional mapping gives every class more than 400 rows, so a baseline experiment is numerically possible. It is not yet ready for production training because the labels are partly inferred, Other contains 44.75% of records, Water contains 2.71%, and 196 records are explicitly unresolved.

### Title-only versus description-only versus combined

Titles are short and frequently repeated; descriptions are longer and have more issue context. Combined text is the best initial candidate, but this must be tested empirically using the same split and duplicate groups for all three variants. No model comparison was run because training was prohibited.

### Leakage-safe split recommendation

Use a time-based split because the records are dated and complaint wording and service patterns can drift:

1. Training: 2019–2020.
2. Validation: 2021.
3. Final test: 2022.

Before splitting, normalize text for duplicate detection, cluster exact and near-duplicate complaints, and keep every cluster in one partition. Do not let repeated title/description groups cross the split boundary. Keep manual-review records out of supervised training until human labels are supplied.

## 11. Final recommendation

**Useful for CivicPulse baseline development, but not ready for classifier training without a preparation pass.**

Required before training:

1. Approve the explicit source-label/subcategory mapping table.
2. Human-review the 196 unresolved records and the mixed-domain edge cases.
3. Redact or remove potential PII from descriptions and exclude address/location from classifier text.
4. Deduplicate exact and near-duplicate groups before the time-based split.
5. Verify licensing and attribution requirements.
6. Compare title-only, description-only, and combined text with leakage-safe evaluation.

This audit did not modify the supplied CSV, modify CivicPulse source files, generate synthetic records, or train a model.
