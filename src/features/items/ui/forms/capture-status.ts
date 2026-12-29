import { titleMessage } from "@/features/items/schemas";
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
  // What to do about a failed save, when the cause is known.
  failureReason?: string;
  pending: boolean;
  editorReady: boolean;
  fileCount: number;
  uploadCount: number;
}

export interface FooterError {
  title: string;
  messages: string[];
}

// A Link block names its own problem beside its field, not in the footer.
export const linkUrlMessage =
  "Enter a full URL, for example https://example.com.";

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
      // The editor document reports one issue per line.
      return typeof entry === "string"
        ? entry.split("\n")
        : Object.values(entry).flatMap((issues) =>
            issues.map(({ message }) => message)
          );
    })
  ),
];

const footerError = (
  messages: string[],
  state: Pick<CaptureState, "failed" | "failureReason" | "duplicate">
): FooterError | undefined => {
  if (messages.length > 0) {
    return { title: "Can’t save yet", messages };
  }
  if (state.failed && !state.duplicate) {
    return {
      title: "Couldn’t save Item",
      messages: [
        "Your draft is still here.",
        ...(state.failureReason === undefined ? [] : [state.failureReason]),
      ],
    };
  }
  return undefined;
};

const draftStatus = (state: CaptureState, error: boolean) => {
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
    return null;
  }
  if (state.importing) {
    return state.pending ? "reading files" : `${state.importKind} import`;
  }
  if (!state.editorReady) {
    return "loading editor";
  }
  return state.summary.blocks === 0 ? null : "ready to save";
};

export const footerCounts = (state: CaptureState, fromTemplate = false) => {
  const { fileCount, summary, uploadCount } = state;
  if (state.isSubmitting && uploadCount > 0) {
    return ` · ${plural(uploadCount, "file")} still uploading`;
  }
  if (state.importing) {
    return fileCount > 0 ? ` · one Item, ${plural(fileCount, "file")}` : "";
  }
  if (fromTemplate || state.quick || summary.blocks === 0) {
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
  title: { dirty: boolean; value: string; page?: string }
) => {
  if (title.dirty || title.value === "") {
    return null;
  }
  if (title.value === title.page) {
    return "from page";
  }
  return state.importing
    ? `from ${state.importKind} name`
    : (titleOrigins[state.summary.kind] ?? null);
};

// The part of the draft state that depends on the last check. A quick link
// names its Item, so while its URL is broken there is no Title to show yet
// and the Link block explains why.
export const checkedDraft = (
  state: CaptureState,
  {
    messages,
    invalid,
    titleDirty,
  }: { messages: string[]; invalid: boolean; titleDirty: boolean }
) => {
  const linkInvalid = invalid && messages.includes(linkUrlMessage);
  const unnamed =
    linkInvalid && state.quick && state.summary.kind === "link" && !titleDirty;
  const error = footerError(
    messages.filter(
      (message) =>
        message !== linkUrlMessage && !(unnamed && message === titleMessage)
    ),
    state
  );
  return {
    summary: linkInvalid ? { ...state.summary, url: undefined } : state.summary,
    linkProblem: linkInvalid ? linkUrlMessage : undefined,
    unnamed,
    error,
    blocked: linkInvalid || error !== undefined,
    failed: error !== undefined && state.failed,
    status: draftStatus(state, linkInvalid || error !== undefined),
  };
};
