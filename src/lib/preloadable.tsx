import { noop } from "@tanstack/react-query";
import { lazy, useState } from "react";
import type { ComponentType } from "react";

import { RetryAlert } from "@/components/layout/retry-alert";

interface AttemptProps<Props> {
  view: Props;
  onRetry: () => void;
}

// React.lazy suspends once even when its module is ready, and React then keeps
// the loading state for 300 ms. A component preloaded before it mounts renders
// at once; otherwise it suspends like any lazy component. A failed load shows
// Retry in its place, so the screen around it keeps its state.
export const preloadable = <Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>
) => {
  let loaded: ComponentType<Props> | undefined;
  const request = async () => {
    const view = await load();
    loaded = view.default;
    return view.default;
  };
  // React.lazy remembers a failure, so every attempt needs its own.
  const attempt = () =>
    lazy(async (): Promise<{ default: ComponentType<AttemptProps<Props>> }> => {
      try {
        const View = await request();
        return { default: ({ view }) => <View {...view} /> };
      } catch {
        return {
          default: ({ onRetry }) => (
            <div className="p-6">
              <RetryAlert
                message="Unable to load this view. Try again."
                onRetry={onRetry}
              />
            </div>
          ),
        };
      }
    });
  // Kept here: state is lost while a component suspends on its first render.
  let current = attempt();
  const Preloadable = (props: Props) => {
    // Chosen once, so a load that ends later cannot remount the component.
    const [choice, setChoice] = useState({ Loaded: loaded, Attempt: current });
    const { Loaded, Attempt } = choice;
    return Loaded ? (
      <Loaded {...props} />
    ) : (
      <Attempt
        view={props}
        onRetry={() => {
          current = attempt();
          setChoice({ Loaded: undefined, Attempt: current });
        }}
      />
    );
  };
  return [
    Preloadable,
    // A failed load is reported when the component renders.
    async () => {
      await request().catch(noop);
    },
  ] as const;
};
