import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

// A save that takes longer than this asks whether to stay instead of leaving
// the page looking stuck.
const saveTimeout = 5000;

interface SaveQueue {
  // Running and waiting submits.
  peekAllItems: () => unknown[];
  peekPendingItems: () => unknown[];
  store: { subscribe: (listener: () => void) => { unsubscribe: () => void } };
}

// Settles once the queue has no work left, whether its submits succeeded,
// failed or were replaced, and at the latest after the timeout.
const settled = async (queue: SaveQueue) => {
  const { promise, resolve } = Promise.withResolvers<null>();
  const timer = setTimeout(resolve, saveTimeout, null);
  const { unsubscribe } = queue.store.subscribe(() => {
    if (queue.peekAllItems().length === 0) {
      resolve(null);
    }
  });
  await promise;
  clearTimeout(timer);
  unsubscribe();
};

// Leaving an autosaving form saves it first. Navigation is blocked, and the
// owner asked, only when edits are still unsaved after that attempt.
export const useSaveBeforeLeaving = ({
  unsaved,
  queue,
  save,
}: {
  // Compares with the last acknowledged save, so it says nothing certain while
  // a save is running.
  unsaved: () => boolean;
  queue: SaveQueue;
  // Queues a submit of the latest edits.
  save: () => void;
}) => {
  const [blocked, setBlocked] = useState(false);
  const mounted = useRef(false);
  // One navigation at a time: a second one would overwrite the first, whose
  // address the browser may already show after Back.
  const leaving = useRef(false);
  const answer = useRef<(stay: boolean) => void>(undefined);
  const pending = () => unsaved() || queue.peekAllItems().length > 0;
  useBlocker({
    shouldBlockFn: async () => {
      if (leaving.current) {
        return true;
      }
      if (!pending()) {
        return false;
      }
      leaving.current = true;
      // A submit that already waits, such as Done, reads the latest edits too.
      if (queue.peekPendingItems().length === 0) {
        save();
      }
      if (queue.peekAllItems().length > 0) {
        await settled(queue);
      }
      if (!mounted.current || !pending()) {
        leaving.current = false;
        return false;
      }
      const { promise, resolve } = Promise.withResolvers<boolean>();
      answer.current = resolve;
      setBlocked(true);
      return await promise;
    },
    enableBeforeUnload: pending,
  });
  const decide = (stay: boolean) => {
    if (answer.current) {
      answer.current(stay);
      answer.current = undefined;
      leaving.current = false;
      setBlocked(false);
    }
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      answer.current?.(true);
      answer.current = undefined;
    };
  }, []);
  return {
    blocked,
    stay: () => {
      decide(true);
    },
    leave: () => {
      decide(false);
    },
  };
};
