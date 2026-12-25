import { Link } from "@tanstack/react-router";

import { buttonVariants } from "@/components/ui/button";

// Keeps the way back in reach; the Library shell around it keeps Search.
export const NotFound = ({
  title = "Page not found",
  description = "The link may be incomplete, or the page has moved.",
  trash = false,
}: {
  title?: string;
  description?: string;
  // Items and Collections can also have been removed.
  trash?: boolean;
}) => (
  <section className="flex max-w-prose flex-col gap-5 py-10">
    <div className="flex flex-col gap-1.5">
      <h1 tabIndex={-1} className="text-h1 font-bold outline-none">
        {title}
      </h1>
      <p className="text-body text-muted-foreground">{description}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <Link to="/all-items" className={buttonVariants()}>
        All Items
      </Link>
      {trash && (
        <Link to="/trash" className={buttonVariants({ variant: "outline" })}>
          Trash
        </Link>
      )}
      <Link to="/" className={buttonVariants({ variant: "outline" })}>
        Library
      </Link>
    </div>
  </section>
);

export const ItemNotFound = () => (
  <NotFound
    trash
    title="Item not found"
    description="It may have been deleted permanently, or the link is incomplete."
  />
);
