import { searchPattern } from "@/lib/search-terms";

export const SearchMark = ({
  text,
  query,
}: {
  text: string;
  query: string;
}) => {
  if (!query || !text) {
    return text;
  }
  const pattern = searchPattern(query, "giu");
  const matches = [...text.matchAll(pattern)];
  if (matches.length === 0) {
    return text;
  }
  let end = 0;
  const runs = matches.map(({ 0: match, index }) => {
    const before = text.slice(end, index);
    end = index + match.length;
    return (
      <span key={index}>
        {before}
        <mark className="rounded-xs bg-text-selection text-foreground">
          {match}
        </mark>
      </span>
    );
  });
  return (
    <>
      {runs}
      {text.slice(end)}
    </>
  );
};
