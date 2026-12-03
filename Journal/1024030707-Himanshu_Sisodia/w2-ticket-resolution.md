# W2 — Photo-assisted reporting and evidence storage design

**26 October–17 November 2026**

## Design question

How could a resident start a complaint with a photo when the image might show more than one issue or provide too little detail to identify one?

## Relevant Context

I designed the photo-assisted reporting flow and the storage interface for evidence. The resident needed to be able to review the suggested wording, and the same upload flow needed to support local development and Cloudinary.

## Key Observation

A photo can show standing water or a damaged road surface. The resident can supply facts the image cannot establish, such as the location. Keeping the image and the editable complaint fields separate preserves both kinds of evidence.

## Solution

The design lets the resident review up to two suggestions, edit one, or enter the complaint manually. Both storage options return an image reference that the complaint can retain. The implementation uses a local evidence directory when selected outside production and Cloudinary otherwise. [Photo draft component](../../frontend/src/components/PhotoDraft.jsx) · [Evidence storage](../../backend/services/evidenceStorage.js)
