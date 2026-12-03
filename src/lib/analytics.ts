import type { PostType } from "@/lib/bookly-data";

const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const consentCookieNames = /^_ga(?:_|$)/;

type GoogleTag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GoogleTag;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

let analyticsAllowed = false;
let initialized = false;
let lastPageViewPath: string | null = null;

export const isGoogleAnalyticsConfigured =
  typeof measurementId === "string" && /^G-[A-Z0-9]+$/i.test(measurementId);

export function setAnalyticsConsent(allowed: boolean) {
  if (!isGoogleAnalyticsConfigured || typeof window === "undefined") return;

  analyticsAllowed = allowed;
  window[`ga-disable-${measurementId}`] = !allowed;
  if (!allowed) {
    lastPageViewPath = null;
    if (initialized) {
      window.gtag?.("consent", "update", {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
    }
    clearAnalyticsCookies();
    return;
  }

  if (!initialized) {
    window.dataLayer = window.dataLayer ?? [];
    window.gtag = function gtag() {
      // Google’s gtag queue consumes the arguments object, not a rest array.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    const initialPath = window.location.pathname.split(/[?#]/, 1)[0] || "/";
    window.gtag("config", measurementId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: `${window.location.origin}${initialPath}`,
      page_title: document.title,
    });
    window.gtag("consent", "update", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    initialized = true;

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    script.dataset.booklyGoogleAnalytics = "true";
    document.head.appendChild(script);
  } else {
    window.gtag?.("consent", "update", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
  }
}

export function trackPageView(pathname: string) {
  if (!analyticsAllowed || !window.gtag) return false;

  const path = pathname.split(/[?#]/, 1)[0] || "/";
  if (lastPageViewPath === path) return false;
  lastPageViewPath = path;
  const pageLocation = `${window.location.origin}${path}`;
  const pageTitle = document.title;
  window.gtag("set", {
    page_location: pageLocation,
    page_title: pageTitle,
  });
  window.gtag("event", "page_view", {
    page_location: pageLocation,
    page_title: pageTitle,
  });
  return true;
}

type AnalyticsEventName =
  | "discover_view"
  | "genre_filter"
  | "view_book"
  | "save_book"
  | "view_library"
  | "remove_book"
  | "publish_post";

type AnalyticsEventParameters = {
  discover_view: undefined;
  genre_filter: { genre: string };
  view_book: { book_id: string; genre: string };
  save_book: { book_id: string; genre: string };
  view_library: undefined;
  remove_book: { book_id: string; genre: string };
  publish_post: { book_id: string; post_type: PostType };
};

export function trackAnalyticsEvent(eventName: "discover_view" | "view_library"): void;
export function trackAnalyticsEvent(
  eventName: "genre_filter",
  parameters: AnalyticsEventParameters["genre_filter"],
): void;
export function trackAnalyticsEvent(
  eventName: "view_book" | "save_book" | "remove_book",
  parameters: AnalyticsEventParameters["view_book"],
): void;
export function trackAnalyticsEvent(
  eventName: "publish_post",
  parameters: AnalyticsEventParameters["publish_post"],
): void;
export function trackAnalyticsEvent(
  eventName: AnalyticsEventName,
  parameters?: Exclude<AnalyticsEventParameters[AnalyticsEventName], undefined>,
) {
  if (!analyticsAllowed || !window.gtag) return;
  window.gtag("event", eventName, parameters ?? {});
}

function clearAnalyticsCookies() {
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=", 1)[0]?.trim();
    if (name && consentCookieNames.test(name)) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    }
  }
}
