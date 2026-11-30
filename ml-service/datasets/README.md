# CivicPulse dataset notes

The reproducible source is the official NYC Open Data 311 Service Requests API:

https://data.cityofnewyork.us/Social-Services/311-Service-Requests/erm2-nwe9

`training/prepare_data.py` downloads only public service-request fields, maps unambiguous problem types to the five CivicPulse top-level categories, removes duplicate text rows, and excludes unmatched or ambiguous labels. It does not use citizen identity fields.

The prepared CSV is intended for inspection and is not sufficient for production training by itself. Run the preparation command locally, inspect the printed class distribution, and add real labelled municipal records until all five top-level categories have adequate support. The training script refuses incomplete data rather than filling gaps with synthetic examples.
