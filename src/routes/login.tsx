import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { SignInView } from "@/features/auth/ui/views/sign-in-view";

const Login = () => {
  const { reason } = Route.useSearch();
  return <SignInView reason={reason} />;
};

export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    reason: z.enum(["denied", "expired"]).optional().catch(undefined),
  }),
  component: Login,
});
