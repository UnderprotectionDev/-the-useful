// What each permission lets a connection do (Paper 14.1–14.3).
export const permissionCopy = {
  read: {
    label: "Read",
    description:
      "Open Collections, search the Library, and read full Items and their files when you ask.",
  },
  create: {
    label: "Create",
    description:
      "Add Items with files, Tags and links to existing Items. Create sub‑Collections under an existing Space or Collection.",
  },
  approval: "When you ask it to save, the agent needs no second web approval.",
  correction:
    "With Create, this connection can fix only its own Active, Raw Items at the latest revision, until your first change.",
  exclusions:
    "It can’t create Spaces, change existing Collections, edit your Items, move, archive, restore or delete Items, set Stance, Maturity or Validity, or comment on regions.",
} as const;
