# Prelegal frontend

A Next.js app with a placeholder login screen and a page for drafting agreements, where an AI assistant fills in the agreement through a chat and the browser turns it into a PDF.

```sh
npm install
npm run dev     # http://localhost:3000; the chat needs the backend on port 8000
npm test
npm run lint
npm run build   # exports static files to out/, which the backend serves
```

## How it works

- `src/app/page.tsx` is the login screen. It lets everyone in, and neither checks, stores nor sends the details.
- `src/app/(platform)/` holds the pages behind it, which share a header.
- `src/app/(platform)/draft/page.tsx` reads all documents at build time, from `../catalog.json`, `../documents` and `../templates`.
- `src/components/DocumentCreator.tsx` holds the conversation and the drafts. It sends them to `/api/chat`, and applies the changes that come back. When the AI chooses a document, it asks again so that the AI can fill it in.
- `src/lib/documents/` holds the template parser, values, validation and a format-independent model of the agreement, all driven by the definitions in `../documents`.
- `src/components/AgreementPreview.tsx` and `AgreementPdf.tsx` render that same model on screen and as a PDF.

The brand colours are defined in `src/app/globals.css`.

The official cover page wording of the Mutual NDA lives in `../documents/mutual-nda.json`; tests check it against `../templates/Mutual-NDA-coverpage.md`. Other cover pages are generated in `src/lib/documents/agreement.ts`.

The PDF uses Noto Serif (`public/fonts`, SIL Open Font License), which covers Latin, Greek and Cyrillic.
Validation rejects any character the font lacks, using `src/lib/documents/fontCoverage.ts`. After changing the font, run `npm run generate:font-coverage`.
