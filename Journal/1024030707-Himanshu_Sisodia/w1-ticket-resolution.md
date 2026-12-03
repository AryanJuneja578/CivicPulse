# W1 — Complaint records and test database isolation

**8–30 September 2026**

## Error

Seed and test complaints appeared alongside a real pothole report in the application database. Seven of the eight records came from seed or test activity, so the complaint list gave a misleading picture of what residents had reported.

## Relevant Context

I reviewed the complaint model and status flow and helped the team isolate the backend test database. The verification script had been writing complaints through the same database connection used by the application. [Aryan’s incident record](../1024030920-Aryan_Juneja/w2-ticket-resolution.md)

## Key Observation

The test records had plausible IDs and timelines. Checking that a complaint looked valid could confirm its structure, but could not establish who submitted it.

## Solution

I helped separate test writes from application data. The workflow test now creates a uniquely named database on the local MongoDB server and drops that database during teardown. This lets the test exercise real complaint and status writes without adding entries to the citizen-facing list. [Workflow test](../../backend/tests/workflow.test.js)
