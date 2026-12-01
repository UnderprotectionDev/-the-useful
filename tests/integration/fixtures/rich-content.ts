import type { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { contentDocument } from "@/features/items/content/validation";

const richItemId = "f0589c10-34a5-43e2-81e5-f5d332d4aa4e";

export const seedRichContent = async (
  database: NonNullable<ReturnType<typeof getDatabase>>,
  ownerId: string
) => {
  const content = contentDocument.parse({
    version: 1,
    doc: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Rich heading" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Bold", marks: [{ type: "bold" }] },
            { type: "text", text: " italic", marks: [{ type: "italic" }] },
            { type: "text", text: " strike", marks: [{ type: "strike" }] },
            { type: "text", text: " inline code", marks: [{ type: "code" }] },
            {
              type: "text",
              text: " linked text",
              marks: [
                { type: "link", attrs: { href: "https://example.test/rich" } },
              ],
            },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Bullet example" }],
                },
              ],
            },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Ordered example" }],
                },
              ],
            },
          ],
        },
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: true },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Task example" }],
                },
              ],
            },
          ],
        },
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Quoted example" }],
            },
          ],
        },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableHeader",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Table heading" }],
                    },
                  ],
                },
              ],
            },
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Table value" }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  });
  await database.insert(item).values({
    id: richItemId,
    ownerId,
    title: "Rich read-only Item",
    content,
  });
};
