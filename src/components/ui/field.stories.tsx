import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleAlert } from "lucide-react";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const StateLabel = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <p
    className={`font-mono text-caption text-subtle-foreground ${className ?? ""}`}
  >
    {children}
  </p>
);
const FieldExamples = () => (
  <div className="grid gap-6 md:grid-cols-2 lg:max-w-[824px]">
    <div className="flex min-w-0 flex-col gap-2">
      <StateLabel>With description</StateLabel>
      <Field>
        <FieldLabel htmlFor="ds-field-title">Title</FieldLabel>
        <Input
          id="ds-field-title"
          defaultValue="shadcn/ui · Select"
          aria-describedby="ds-field-title-help"
        />
        <FieldDescription
          id="ds-field-title-help"
          className="text-label text-subtle-foreground"
        >
          Shown in your library and in agent context.
        </FieldDescription>
      </Field>
    </div>
    <div className="flex min-w-0 flex-col gap-2">
      <StateLabel>With error</StateLabel>
      <Field data-invalid="true">
        <FieldLabel htmlFor="ds-source">Source URL</FieldLabel>
        <div className="relative">
          <Input
            id="ds-source"
            aria-invalid="true"
            aria-describedby="ds-source-error"
            defaultValue="htps://ui.shadcn"
            className="pr-9 font-mono text-mono"
          />
          <CircleAlert
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-destructive"
          />
        </div>
        <FieldError
          id="ds-source-error"
          className="text-label text-destructive"
        >
          Enter a full URL starting with https://
        </FieldError>
      </Field>
    </div>
  </div>
);

const meta = {
  title: "Components/Field",
  component: Field,
  argTypes: {
    orientation: {
      description:
        "Label and control layout; `responsive` switches at the container breakpoint.",
      control: false,
      table: {
        type: { summary: '"vertical" | "horizontal" | "responsive"' },
        defaultValue: { summary: '"vertical"' },
      },
    },
  },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Validation: Story = { render: () => <FieldExamples /> };
