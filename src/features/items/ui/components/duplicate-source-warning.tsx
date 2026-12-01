import { Link } from "@tanstack/react-router";
import { useRef } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import type { DuplicateSourceMatch } from "@/features/items/duplicate-source";

export const DuplicateSourceWarning = ({
  matches,
  onCancel,
  onCreateSeparate,
  onOpenExisting,
}: {
  matches: DuplicateSourceMatch[];
  onCancel: () => void;
  onCreateSeparate: () => void;
  onOpenExisting: () => void;
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
    >
      <AlertDialogContent
        initialFocus={cancelRef}
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Duplicate source</AlertDialogTitle>
          <AlertDialogDescription>
            Your Library already contains Items with this Source. Create a
            separate Item only if you want to keep another copy.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="space-y-3">
          {matches.map((match) => (
            <li
              key={match.id}
              className="space-y-2 rounded-lg border p-3 text-sm"
            >
              <p className="font-medium break-words">{match.title}</p>
              <dl className="space-y-1">
                <dt className="text-muted-foreground">Lifecycle</dt>
                <dd>{match.lifecycle === "active" ? "Active" : "Archived"}</dd>
                <dt className="text-muted-foreground">Collection</dt>
                <dd className="break-words">
                  {match.collectionPaths.length ? (
                    <ul>
                      {match.collectionPaths.map((path) => (
                        <li key={path}>{path}</li>
                      ))}
                    </ul>
                  ) : (
                    { active: "Inbox", archived: "No Collection" }[
                      match.lifecycle
                    ]
                  )}
                </dd>
                <dt className="text-muted-foreground">Source</dt>
                <dd>
                  <ul className="break-all">
                    {match.sourceUrls.map((url) => (
                      <li key={url}>{url}</li>
                    ))}
                  </ul>
                </dd>
                <dt className="text-muted-foreground">Item ID</dt>
                <dd className="break-all">{match.id}</dd>
              </dl>
              <Link
                to="/items/$itemId"
                params={{ itemId: match.id }}
                className={buttonVariants({ variant: "outline" })}
                aria-label={`Open existing ${match.title}`}
                onClick={onOpenExisting}
              >
                Open existing
              </Link>
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onCreateSeparate}>
            Create separate Item
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
