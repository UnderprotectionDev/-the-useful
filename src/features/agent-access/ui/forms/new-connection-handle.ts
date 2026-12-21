import { Dialog } from "@base-ui/react/dialog";

// The new-connection dialog outlives its triggers: creating the first
// connection swaps the empty state for the table, and the one-time
// credential must stay on screen through that swap.
export const createNewConnectionHandle = () => Dialog.createHandle();

export type NewConnectionHandle = ReturnType<typeof createNewConnectionHandle>;
