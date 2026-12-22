import type { CaptureSummary } from "@/features/items/ui/forms/capture-kind";

// Header status, footer counts and title origin for the New Item workspace,
// derived from the draft and the save state.
export interface CaptureState {
  summary: CaptureSummary;
  importing: boolean;
  importKind: "ZIP" | "folder";
  quick: boolean;
  duplicate: boolean;
  replayed: boolean;
  isSubmitting: boolean;
  failed: boolean;
  pending: boolean;
  editorReady: boolean;
  fileCount: number;
}

export interface FooterError {
  title: string;
  messages: string[];
}

export const plural = (count: number, noun: string) =>
  `${count} ${count === 1 ? noun : `${noun}s`}`;

export const submissionMessages = (
  errors: readonly (
    | string
    | Record<string, { message: string }[]>
    | undefined
  )[]
) => [
  ...new Set(
    errors.flatMap((entry) => {
      if (entry === undefined) {
        return [];
      }
      return typeof entry === "string"
        ? [entry]
        : Object.values(entry).flatMap((issues) =>
            issues.map(({ message }) => message)
          );
    })
  ),
];

export const footerError = (
  messages: string[],
  state: Pick<CaptureState, "failed" | "duplicate">
): FooterError | undefined => {
  if (messages.length > 0) {
    return { title: "Can't save yet", messages };
  }
  if (state.failed && !state.duplicate) {
    return { title: "Not saved", messages: ["Your draft is kept. Try again."] };
  }
  return undefined;
};

export const draftStatus = (state: CaptureState, error: boolean) => {
  if (state.duplicate) {
    return "same Source found";
  }
  if (state.isSubmitting) {
    return state.fileCount > 0
      ? `uploading ${plural(state.fileCount, "file")}`
      : "saving";
  }
  if (state.replayed) {
    return "previous save found";
  }
  if (error) {
    return "not saved";
  }
  if (state.importing) {
    return state.pending ? "reading files" : `${state.importKind} import`;
  }
  return state.editorReady ? "ready to save" : "loading editor";
};

export const footerCounts = (state: CaptureState) => {
  const { fileCount, summary } = state;
  if (state.isSubmitting && fileCount > 0) {
    return ` · ${plural(fileCount, "file")} still uploading`;
  }
  if (state.importing) {
    return fileCount > 0 ? ` · one Item, ${plural(fileCount, "file")}` : "";
  }
  if (state.quick || summary.blocks === 0) {
    return "";
  }
  const files = summary.files > 0 ? `, ${plural(summary.files, "file")}` : "";
  return ` · ${plural(summary.blocks, "block")}${files}`;
};

const titleOrigins: Partial<Record<CaptureSummary["kind"], string>> = {
  link: "from link",
  text: "from first line",
  code: "from first line",
  image: "from file name",
  file: "from file name",
};

export const titleOrigin = (
  state: Pick<CaptureState, "importing" | "importKind" | "summary">,
  title: { dirty: boolean; value: string }
) => {
  if (title.dirty || title.value === "") {
    return null;
  }
  return state.importing
    ? `from ${state.importKind} name`
    : (titleOrigins[state.summary.kind] ?? null);
};
