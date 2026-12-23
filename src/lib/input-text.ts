import { z } from "zod";

const unpairedSurrogate = /[\uD800-\uDFFF]/u;

export const validInputText = z.refine<string>(
  (value) => !unpairedSurrogate.test(value) && !value.includes("\0"),
  "Enter valid Unicode text without null characters."
);

export const inputText = z.string().check(validInputText);
export const nameLengthLimit = 300;
