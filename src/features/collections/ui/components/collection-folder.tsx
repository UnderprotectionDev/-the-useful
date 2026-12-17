import { useState } from "react";

import { cn } from "@/lib/utils";

const FolderImage = ({ id, className }: { id: string; className: string }) => {
  const [failed, setFailed] = useState(false);
  return failed ? null : (
    <img
      alt=""
      src={`/api/assets/${id}?view=thumbnail`}
      loading="lazy"
      onError={() => {
        setFailed(true);
      }}
      className={cn(
        "absolute top-2 h-8 w-12 rounded-sm border border-divider object-cover",
        className
      )}
    />
  );
};

export const CollectionFolder = ({ previews }: { previews?: string[] }) => (
  <span
    aria-hidden="true"
    className="relative block h-[57px] w-[87px] shrink-0"
  >
    <span className="absolute top-0 left-0 h-3 w-8 rounded-t-sm bg-selection" />
    <span className="absolute inset-x-0 top-1.5 bottom-0 rounded-sm border border-divider bg-accent" />
    {previews?.slice(0, 2).map((id, index) => (
      <FolderImage
        key={id}
        id={id}
        className={index === 0 ? "left-1 -rotate-6" : "right-1 rotate-6"}
      />
    ))}
    <span className="absolute inset-x-0 bottom-0 h-6 rounded-sm border border-border-raised bg-selection" />
  </span>
);
