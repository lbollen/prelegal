import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Definition, DocumentType } from "./definition";
import { parseStandardTerms } from "./terms";

interface CatalogEntry {
  name: string;
  description: string;
  filename: string;
}

/** Reads all document types from the repo, in the order of the catalog. Only works during the build. */
export function loadDocumentTypes(root = path.join(process.cwd(), "..")): DocumentType[] {
  const read = (...file: string[]) => readFileSync(path.join(root, ...file), "utf8");
  const definitions = new Map(
    readdirSync(path.join(root, "documents")).map((file) => {
      const definition = JSON.parse(read("documents", file)) as Definition;
      return [definition.template, { id: path.parse(file).name, definition }];
    }),
  );
  const catalog = JSON.parse(read("catalog.json")) as CatalogEntry[];
  return catalog.flatMap(({ name, description, filename }) => {
    // The NDA's cover page is a separate entry, but not a document of its own.
    const match = definitions.get(filename);
    return match ? [{ ...match, name, description, terms: parseStandardTerms(read("templates", filename)) }] : [];
  });
}
