import { expect, test } from "bun:test";

import { draftFile } from "@/features/items/content/draft";
import { captureContentIssues } from "@/features/items/ui/forms/capture-validation";

// Browsers expose an empty `webkitRelativePath` outside folder pickers.
const browserFile = (name: string) =>
  Object.defineProperty(new File(["bytes"], name), "webkitRelativePath", {
    value: "",
  });
const dropped = (name: string, relativePath: string) =>
  Object.defineProperty(browserFile(name), "relativePath", {
    value: relativePath,
  });
const pathOf = (file: File) => {
  const { node } = draftFile(file);
  return node.type === "image" || node.type === "file"
    ? node.attrs.relativePath
    : null;
};

test("dropped files keep the folder path react-dropzone provides", () => {
  expect(pathOf(dropped("pixel.png", "/images/pixel.png"))).toBe(
    "images/pixel.png"
  );
  expect(pathOf(dropped("pixel.png", "./images/pixel.png"))).toBe(
    "images/pixel.png"
  );
});

test("loose files have no relative path", () => {
  expect(pathOf(dropped("pixel.png", "./pixel.png"))).toBeUndefined();
  expect(pathOf(browserFile("pixel.png"))).toBeUndefined();
});

const draftOf = (...content: unknown[]) => ({
  document: { version: 1, doc: { type: "doc", content } },
  files: [],
});
const paragraphs = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    type: "paragraph",
    content: [{ type: "text", text: `Paragraph ${index + 1}` }],
  }));
const messages = (content: unknown, origin = {}) =>
  captureContentIssues(content, origin).map(({ message }) => message);

test("a draft reports the Content problems its save would be refused for", () => {
  expect(messages(draftOf(...paragraphs(20)))).toEqual([]);
  expect(messages(draftOf(...paragraphs(21)))).toEqual([
    "Add at most 20 Content entries.",
  ]);
  expect(messages(draftOf({ type: "paragraph" }))).toEqual(["Enter content."]);
  const [issue] = captureContentIssues(
    draftOf({ type: "linkBlock", attrs: { url: "not a link" } }),
    {}
  );
  expect(issue?.path.at(-1)).toBe("url");
});

test("a draft filled from a template can hold more than 20 blocks", () => {
  expect(
    messages(draftOf(...paragraphs(21)), {
      templateSourceItemId: "7e5c6aa4-922e-44e4-b0fb-ef2f3a34efc0",
    })
  ).toEqual([]);
});
