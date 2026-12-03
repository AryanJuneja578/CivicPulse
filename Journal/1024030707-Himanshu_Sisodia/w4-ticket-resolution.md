# W4 — Integration with intake and department permissions

**30 November 2026**

## Error

During integration, the complaint detail, status and proof paths needed consistent department checks. An approved officer’s role alone did not establish permission to work on a particular complaint.

## Relevant Context

I rebased the photo-reporting feature onto the revised intake pipeline and reconciled its permission checks with the department assignments. An officer assigned to the complaint needed to retain access to the same workflow. [Complaint access rules](../../backend/utils/complaintAccess.js)

## Key Observation

Filtering the officer’s queue covers only the list view. The handlers that read an individual complaint, change its status or accept repair proof also need to check its assigned department.

## Solution

I fixed the checks so cross-department requests are rejected before any write. The regression cases cover both sides of the rule: an officer outside the department is denied, and an assigned officer can update the complaint through both status handlers. The team merged the reconciled feature in pull request #1. [Security regression tests](../../backend/tests/security.test.js) · [Merged feature pull request](https://github.com/AryanJuneja578/CivicPulse/pull/1)
