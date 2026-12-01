import { expect, test } from "bun:test";

import { draftFile } from "@/features/items/content/draft";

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
