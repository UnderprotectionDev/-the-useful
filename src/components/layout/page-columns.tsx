import type { ReactNode } from "react";

// Main content with a narrower side column on large screens.
export const PageColumns = ({ children }: { children: ReactNode }) => (
  <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
    {children}
  </div>
);
