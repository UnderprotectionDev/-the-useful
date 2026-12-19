import { noop } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";

import { webSearchInput } from "@/features/search/schemas";
import { SearchItemDialog } from "@/features/search/ui/views/search-item-dialog";
import { SearchView } from "@/features/search/ui/views/search-view";

const route = getRouteApi("/_owner/search");

export const SearchPage = () => {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { history } = useRouter();
  const input = webSearchInput.parse(search);

  return (
    <>
      <SearchView
        input={input}
        update={(patch) => {
          navigate({
            search: (previous) => ({ ...previous, page: 0, ...patch }),
            replace: true,
            resetScroll: patch.page !== undefined,
          }).catch(noop);
        }}
        onClear={() => {
          navigate({
            search: {
              query: input.query,
              collectionId: input.collectionId,
              directOnly: input.directOnly,
              returnCollectionId: search.returnCollectionId,
            },
            replace: true,
            resetScroll: false,
          }).catch(noop);
        }}
      />
      <SearchItemDialog
        input={input}
        itemId={search.searchItem}
        onOpen={(id) => {
          if (
            id === undefined &&
            history.location.state.searchItemFromResults === true &&
            history.canGoBack()
          ) {
            history.back();
            return;
          }
          navigate({
            search: (previous) => ({ ...previous, searchItem: id }),
            state: id === undefined ? undefined : true,
            replace: true,
            resetScroll: false,
          }).catch(noop);
        }}
      />
    </>
  );
};
