import { expect, test } from "bun:test";

import {
  configure,
  TextReader,
  Uint8ArrayWriter,
  ZipWriter,
} from "@zip.js/zip.js";

import { prepareFileImport } from "./file-import.client";

configure({ useWebWorkers: false });

const { signal } = new AbortController();

const pickedFile = (path: string) => {
  const file = new File(["x"], path.split("/").at(-1) ?? "");
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
};

const zip = async (paths: string[]) => {
  const writer = new ZipWriter(new Uint8ArrayWriter());
  for (const path of paths) {
    // Entries are written to one stream in order.
    // oxlint-disable-next-line no-await-in-loop
    await writer.add(path, new TextReader("x"));
  }
  return new File([Buffer.from(await writer.close())], "package.zip");
};

const paths = async (source: Parameters<typeof prepareFileImport>[0]) => {
  const result = await prepareFileImport(source, signal);
  return typeof result === "string"
    ? result
    : { included: result.includedPaths, skipped: result.skippedPaths };
};

test("an invalid path inside a skipped folder does not reject the ZIP", async () => {
  expect(
    await paths({
      kind: "zip",
      file: await zip(["src/a.ts", "node_modules/pkg/a:b.js"]),
    })
  ).toEqual({ included: ["src/a.ts"], skipped: ["node_modules/"] });
});

test("an invalid included path still rejects the ZIP", async () => {
  expect(await paths({ kind: "zip", file: await zip(["src/a:b.ts"]) })).toBe(
    "Every file must have a valid relative path."
  );
});

test("a skipped folder counts as one entry when a folder is picked", async () => {
  const dependencies = Array.from({ length: 10_001 }, (_, index) =>
    pickedFile(`app/node_modules/pkg/${index}.js`)
  );
  expect(
    await paths({
      kind: "folder",
      files: [pickedFile("app/a.ts"), ...dependencies],
    })
  ).toEqual({ included: ["app/a.ts"], skipped: ["app/node_modules/"] });
});

test("a picked folder over 10,000 examined entries is rejected", async () => {
  const files = Array.from({ length: 10_001 }, (_, index) =>
    pickedFile(`app/${index}/.DS_Store`)
  );
  expect(await paths({ kind: "folder", files })).toBe(
    "Choose a folder or ZIP with at most 10,000 entries."
  );
});
