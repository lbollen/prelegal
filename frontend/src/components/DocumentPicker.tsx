import type { DocumentType } from "@/lib/documents/definition";

interface Props {
  documentTypes: DocumentType[];
  disabled: boolean;
  onSelect: (documentType: DocumentType) => void;
}

export function DocumentPicker({ documentTypes, disabled, onSelect }: Props) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {documentTypes.map((documentType) => (
        <li key={documentType.id}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelect(documentType)}
            className="flex h-full w-full flex-col rounded border border-zinc-300 bg-white p-4 text-left hover:border-brand-blue focus:outline-2 focus:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="block font-semibold text-brand-navy">{documentType.name}</span>
            <span className="mt-1 block text-sm text-zinc-700">{documentType.description}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
