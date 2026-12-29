import { useCallback, useEffect, useState } from "react";

export type UrlCodec<T> = {
  read: (params: URLSearchParams) => T;
  write: (value: T) => URLSearchParams;
};

export function useUrlState<T>(initial: T, codec: UrlCodec<T>): [T, (value: T) => void] {
  const [value, setValue] = useState(initial);

  useEffect(() => {
    const restore = () => setValue(codec.read(new URLSearchParams(window.location.search)));
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [codec]);

  const update = useCallback(
    (next: T) => {
      const query = codec.write(next).toString();
      window.history.pushState(null, "", query === "" ? window.location.pathname : `?${query}`);
      setValue(next);
    },
    [codec],
  );

  return [value, update];
}
