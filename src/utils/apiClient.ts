let inMemoryBearerToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryBearerToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryBearerToken;
}

export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (
    options.body !== undefined &&
    !headers.has("Content-Type") &&
    typeof options.body === "string"
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (inMemoryBearerToken) {
    headers.set("Authorization", `Bearer ${inMemoryBearerToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = response.headers.get("content-type") || "";
  let parsed: Record<string, unknown> | null = null;

  if (contentType.includes("application/json")) {
    try {
      parsed = (await response.json()) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  } else {
    const text = await response.text();
    if (!response.ok) {
      throw new ApiError(
        `Unexpected server response (${response.status}).`,
        response.status
      );
    }
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ApiError("Server returned an unexpected non-JSON payload.", 500);
    }
  }

  if (response.status === 401 && inMemoryBearerToken && unauthorizedHandler) {
    unauthorizedHandler();
  }

  if (!response.ok) {
    const errMsg =
      (parsed && typeof parsed.error === "string" && parsed.error) ||
      `Request failed with status ${response.status}.`;
    throw new ApiError(errMsg, response.status);
  }

  return parsed as unknown as T;
}

export async function downloadAuthorizedFile(
  url: string,
  fallbackFilename: string
): Promise<void> {
  const headers = new Headers();
  if (inMemoryBearerToken) {
    headers.set("Authorization", `Bearer ${inMemoryBearerToken}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new ApiError(`Failed to download file (${res.status}).`, res.status);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = fallbackFilename;
  a.click();
  URL.revokeObjectURL(objectUrl);
}
