const plates = [
  {
    title: "Design",
    description: "components, screens, flows",
    color: "bg-space-orchid",
    transform: "translate(641 165) rotate(-6)",
  },
  {
    title: "Engineering",
    description: "code, recipes, tests",
    color: "bg-space-cornflower",
    transform: "translate(647 281) rotate(-6)",
  },
  {
    title: "Product",
    description: "PRDs, discovery, decisions",
    color: "bg-space-yellow",
    transform: "translate(662 392) rotate(-6)",
  },
  {
    title: "AI & Workflows",
    description: "prompts, skills, workflows",
    color: "bg-space-mint",
    transform: "translate(671 502) rotate(-6)",
  },
  {
    title: "Inbox",
    description: "saved, not sorted yet",
    color: "bg-space-apricot",
    transform: "translate(707 606) rotate(-5)",
  },
];

const artwork = {
  default: { file: "sign-in", x: 18, y: 88, width: 882, height: 588 },
  denied: { file: "access-denied", x: 100, y: 16, width: 1008, height: 672 },
  expired: { file: "session-expired", x: 100, y: 16, width: 1008, height: 672 },
};

export const AccountIllustration = ({
  variant,
}: {
  variant: keyof typeof artwork;
}) => {
  const { file, ...placement } = artwork[variant];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative mt-auto ml-auto aspect-[900/676] w-full max-w-[720px] lg:absolute lg:inset-y-0 lg:right-0 lg:left-[540px] lg:aspect-auto lg:w-auto lg:max-w-[900px]"
    >
      <svg
        className="absolute inset-y-0 left-0 h-full w-[110%]"
        focusable="false"
        preserveAspectRatio="none"
        viewBox="0 0 990 676"
      >
        <path
          className={variant === "denied" ? "fill-accent" : "fill-primary"}
          d="M385 0H707L990 676H0Z"
        />
      </svg>
      <svg
        className="absolute bottom-0 left-0 w-full overflow-visible"
        focusable="false"
        viewBox="0 0 900 676"
      >
        <image href={`/account/${file}.webp`} {...placement} />
        {variant === "default" && (
          <>
            {plates.map(({ title, description, color, transform }) => (
              <foreignObject
                height="64"
                key={title}
                transform={transform}
                width="260"
              >
                <div
                  className={`inline-flex flex-col rounded-md border-[3px] border-primary-foreground px-3 py-1.5 text-label text-primary-foreground ${color}`}
                >
                  <span className="leading-4 font-heavy">{title}</span>
                  <span className="leading-[15px] font-medium">
                    {description}
                  </span>
                </div>
              </foreignObject>
            ))}
            <path
              className="stroke-primary-foreground"
              d="M10 16L26 6M16 36L40 30M16 56L34 60"
              fill="none"
              strokeLinecap="round"
              strokeWidth="6"
              transform="translate(518 123)"
            />
          </>
        )}
      </svg>
    </div>
  );
};
