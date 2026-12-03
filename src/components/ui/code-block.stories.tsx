import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  CodeBlock,
  CodeBlockHeader,
  CodeBlockTitle,
  CodeBlockContent,
  CodeBlockLine,
} from "./code-block";

const meta = {
  title: "Components/Code Block",
  component: CodeBlock,
  argTypes: {
    variant: {
      description: "Frame tone.",
      control: false,
      table: {
        type: { summary: '"default" | "destructive"' },
        defaultValue: { summary: '"default"' },
      },
    },
    size: {
      description: "Text and padding density.",
      control: false,
      table: {
        type: { summary: '"default" | "sm"' },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof CodeBlock>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Source: Story = {
  render: () => (
    <CodeBlock>
      <CodeBlockHeader>
        <CodeBlockTitle>breadcrumb.test.tsx</CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent>
        <CodeBlockLine>expect(breadcrumb).toBeVisible();</CodeBlockLine>
      </CodeBlockContent>
    </CodeBlock>
  ),
};
