# W3 — Photo-assisted complaints through resolution

**30 November 2026**

## Ticket

Connect a resident’s photo to the complaint form, then carry the complaint through department assignment, repair evidence, tracking and feedback.

## Relevant Context

I implemented the photo draft service, the draft selection component and the revised Report Issue form. I also worked on evidence uploads, resolution proof, regression tests and the complaint-flow smoke test. [Report Issue form](../../frontend/src/pages/ReportIssue.jsx) · [Photo draft service](../../backend/services/photoDraft.js)

## Key Observation

A successful image upload and a usable complaint suggestion are separate outcomes. The resident still needs a way to finish the form if the vision service is unavailable or cannot identify a supported issue.

## Solution

The service checks the returned options against the supported subcategories and validates the title and description. The resident can review the suggestions before submitting. The photo draft test covers valid options and unavailable vision. The smoke script follows a complaint through assignment and checks that the uploaded repair photo can be retrieved before the resident leaves feedback. [Photo draft test](../../backend/tests/photoDraft.test.js) · [Complaint-flow smoke script](../../backend/scripts/smokeComplaintFlow.js)
