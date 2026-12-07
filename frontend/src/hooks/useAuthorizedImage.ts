import { useEffect, useState } from "react";
import { apiClient, getAccessToken } from "../api/client";

/**
 * Fetches protected API image artifacts using the Bearer access token and
 * returns an ephemeral object URL, while passing through non-API or test URLs.
 */
export function useAuthorizedImage(url: string | null | undefined): string | null {
  const [fetched, setFetched] = useState<{ source: string; objectUrl: string } | null>(null);

  const isProtectedApiUrl = Boolean(url && (url.startsWith("/api/") || url.includes("/api/v1/")));
  const shouldFetch = Boolean(url && isProtectedApiUrl && getAccessToken());

  useEffect(() => {
    if (!url || !shouldFetch) {
      return;
    }

    let isMounted = true;
    let objectUrl: string | null = null;
    const relativePath = url.startsWith("/api/v1")
      ? url.slice("/api/v1".length)
      : url.includes("/api/v1")
      ? url.slice(url.indexOf("/api/v1") + "/api/v1".length)
      : url;

    apiClient
      .get<Blob>(relativePath, { responseType: "blob" })
      .then((response) => {
        if (!isMounted) return;
        objectUrl = URL.createObjectURL(response.data);
        setFetched({ source: url, objectUrl });
      })
      .catch(() => {
        if (isMounted) {
          setFetched(null);
        }
      });

    return () => {
      isMounted = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [url, shouldFetch]);

  if (!url) {
    return null;
  }
  if (!shouldFetch) {
    return url;
  }
  return fetched?.source === url ? fetched.objectUrl : null;
}
