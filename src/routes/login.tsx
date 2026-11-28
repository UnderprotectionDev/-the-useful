import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { SignInView } from "@/features/auth/ui/views/sign-in-view";

const Login = () => {
  const { denied } = Route.useSearch();
  return <SignInView denied={denied} />;
};

export const Route = createFileRoute("/login")({
  validateSearch: z.object({ denied: z.boolean().catch(false) }),
  component: Login,
});
