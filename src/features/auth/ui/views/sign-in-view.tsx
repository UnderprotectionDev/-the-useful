import { LockIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { AccountIllustration } from "@/features/auth/ui/components/account-illustration";
import { GoogleSignIn } from "@/features/auth/ui/components/google-sign-in";

const screens = {
  default: {
    greeting: "Find it once.",
    heading: "Reuse it anywhere.",
    introduction:
      "A private library for the design, code, product and AI parts worth keeping, each saved with why you kept it. Bring them into your next project, or let Codex and Claude Code look them up.",
    title: "Private Library",
    description: "Only the owner's Google account opens this Library.",
  },
  denied: {
    greeting: "Hmm.",
    heading: "Not this account.",
    introduction:
      "This Library opens only for its owner's Google account, so nothing inside is shown. If it's yours, sign in with the account you first used.",
    title: "Access denied",
    description: "The Google account you used doesn't own this Library.",
  },
  expired: {
    greeting: "You've been away.",
    heading: "Sign in again.",
    introduction:
      "Your session ended, so the drawers closed. Every part is still where you left it, with why you kept it.",
    title: "Session expired",
    description:
      "Sign in with your owner account to pick up where you left off.",
  },
};

export const SignInView = ({ reason }: { reason?: "denied" | "expired" }) => {
  const screen = screens[reason ?? "default"];

  return (
    <div className="flex min-h-svh flex-col">
      <section className="flex grow flex-col overflow-clip lg:min-h-[676px]">
        <div className="relative mx-auto flex w-full max-w-[1440px] grow flex-col">
          <div className="relative z-10 w-full px-5 pt-12 pb-8 sm:px-8 lg:px-14 lg:pt-[72px] lg:pb-[54px]">
            <div className="mb-10 lg:mb-0 lg:min-h-[332px]">
              <h1 className="text-[clamp(32px,6vw,60px)] leading-[1.066667] tracking-[-0.055em] text-[#f3f0ea] lg:-ml-1">
                <span className="block font-light">{screen.greeting}</span>
                <span className="block font-bold">{screen.heading}</span>
              </h1>
              <p className="mt-8 max-w-[440px] text-title leading-[26px] tracking-[-0.01em] text-[#bdbdbd]">
                {screen.introduction}
              </p>
            </div>

            <Card className="w-full max-w-[440px] gap-4 rounded-lg border border-border-raised p-5 shadow-[0_8px_24px_#00000028] ring-0">
              <div className="space-y-2" role={reason ? "alert" : undefined}>
                <h2 className="flex items-center gap-2.5 text-[20px]/[26px] font-semibold">
                  <LockIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-sidebar-foreground"
                  />
                  {screen.title}
                </h2>
                <p className="text-body text-muted-foreground">
                  {screen.description}
                </p>
              </div>
              <GoogleSignIn />
              <p className="text-center text-label text-muted-foreground">
                No public signup · No password
              </p>
            </Card>
          </div>

          <AccountIllustration variant={reason ?? "default"} />
        </div>
      </section>

      <footer className="overflow-clip border-t border-[#2e2e2e] bg-card lg:min-h-56">
        <p className="mx-auto max-w-[1440px] px-[min(3.0556vw,44px)] py-3 text-[clamp(2rem,12.78vw,184px)] leading-[1.021739] font-light tracking-[-0.065em] whitespace-nowrap text-[#f3f0ea] lg:pt-[18px]">
          The <strong className="font-heavy">Useful</strong> Parts
        </p>
      </footer>
    </div>
  );
};
