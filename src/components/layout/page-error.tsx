import { useRouter } from "@tanstack/react-router";

import { RetryAlert } from "./retry-alert";

// A page that failed before it could show its own error state, such as one
// whose code did not download.
export const PageError = () => {
  const router = useRouter();
  return (
    <div className="p-7">
      <RetryAlert
        message="Couldn’t load this page"
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </div>
  );
};
