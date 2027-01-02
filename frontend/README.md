# Prelegal frontend

A Next.js app with a placeholder login screen and a Mutual NDA creator, where an AI assistant fills in the agreement through a chat and the browser turns it into a PDF.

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
- `src/app/(platform)/nda/page.tsx` reads the Standard Terms from `../templates/Mutual-NDA.md` at build time.
- `src/components/MndaCreator.tsx` holds the conversation and the form. It sends both to `/api/chat`, and applies the changes that come back.
- `src/lib/mnda/` holds the form data, validation, template parser and a format-independent document model.
- `src/components/MndaPreview.tsx` and `MndaPdf.tsx` render that same model on screen and as a PDF.

The brand colours are defined in `src/app/globals.css`.

The cover page wording lives in `src/lib/mnda/document.ts`; tests check it against `../templates/Mutual-NDA-coverpage.md`.

The PDF uses Noto Serif (`public/fonts`, SIL Open Font License), which covers Latin, Greek and Cyrillic.
Validation rejects any character the font lacks, using `src/lib/mnda/fontCoverage.ts`. After changing the font, run `npm run generate:font-coverage`.
