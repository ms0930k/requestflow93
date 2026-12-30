export function getAppBaseUrl(): string {
  if (process.env.APP_BASE_URL?.trim()) {
    return process.env.APP_BASE_URL.trim().replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}
