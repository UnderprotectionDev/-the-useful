import { useEffect, useRef } from "react";

import { keepPageFocus } from "@/components/layout/route-focus";
import { Button } from "@/components/ui/button";

// Asks before unsaved edits are left behind. The form can be scrolled anywhere
// when it appears, so it takes the focus, which also brings it into view, and
// gives it back afterwards.
export const LeaveQuestion = ({
  message,
  blocker: { stay, leave },
}: {
  message: string;
  blocker: { stay: () => void; leave: () => void };
}) => {
  const stayRef = useRef<HTMLButtonElement>(null);
  const previous = useRef<Element>(null);
  useEffect(() => {
    // Strict Mode runs this twice; the first run already moved the focus.
    previous.current ??= document.activeElement;
    stayRef.current?.focus();
    return () => {
      keepPageFocus(() => previous.current);
    };
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-divider bg-card px-4 py-3">
      <p role="alert" className="min-w-0 flex-1 basis-52 text-label">
        {message}
      </p>
      <Button ref={stayRef} type="button" variant="outline" onClick={stay}>
        Stay here
      </Button>
      <Button type="button" variant="outline" onClick={leave}>
        Leave page
      </Button>
    </div>
  );
};
