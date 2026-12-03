import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";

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
const OtpExamples = () => {
  const [entering, setEntering] = useState("482");
  const [expired, setExpired] = useState("482917");
  return (
    <div className="flex flex-wrap gap-8">
      <div className="flex flex-col gap-2">
        <StateLabel>Entering</StateLabel>
        <InputOTP
          maxLength={6}
          value={entering}
          onChange={setEntering}
          aria-label="Pairing code"
        >
          <InputOTPGroup>
            <InputOTPSlot index={0} />
            <InputOTPSlot index={1} />
            <InputOTPSlot index={2} />
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            <InputOTPSlot index={3} />
            <InputOTPSlot index={4} />
            <InputOTPSlot index={5} />
          </InputOTPGroup>
        </InputOTP>
      </div>
      <div className="flex flex-col gap-2">
        <StateLabel>Error</StateLabel>
        <InputOTP
          maxLength={6}
          value={expired}
          onChange={setExpired}
          aria-label="Expired pairing code"
          aria-invalid="true"
          aria-describedby="ds-otp-error"
        >
          <InputOTPGroup>
            {[0, 1, 2].map((index) => (
              <InputOTPSlot key={index} index={index} aria-invalid="true" />
            ))}
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            {[3, 4, 5].map((index) => (
              <InputOTPSlot key={index} index={index} aria-invalid="true" />
            ))}
          </InputOTPGroup>
        </InputOTP>
        <p id="ds-otp-error" className="text-label text-destructive">
          That code expired. Request a new one.
        </p>
      </div>
    </div>
  );
};

const meta = { title: "Components/Input Otp" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Pairing: Story = { render: () => <OtpExamples /> };
