export const REMEMBER_COOKIE = "lifeos-remember";
export const THEME_COOKIE = "lifeos-theme";
export const LOCALE_COOKIE = "lifeos-locale";
export const RECOVERY_COOKIE = "lifeos-recovery";

/** Routes that require an authenticated session. */
export const PROTECTED_PREFIXES = [
  "/overview",
  "/tasks",
  "/projects",
  "/calendar",
  "/goals",
  "/habits",
  "/notes",
  "/quiz",
  "/nexus",
  "/finance",
  "/analytics",
  "/settings",
  "/security",
];

/** Auth screens that a signed-in user should not see. */
export const AUTH_ROUTES = ["/login", "/register", "/forgot-password"];
