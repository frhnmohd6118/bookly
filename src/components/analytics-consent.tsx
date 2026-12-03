"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  isGoogleAnalyticsConfigured,
  setAnalyticsConsent,
  trackAnalyticsEvent,
  trackPageView,
} from "@/lib/analytics";

const CONSENT_STORAGE_KEY = "bookly-analytics-consent";
type ConsentState = "loading" | "unset" | "unavailable" | "granted" | "denied";
const consentListeners = new Set<() => void>();

export function AnalyticsConsent() {
  const pathname = usePathname();
  const consentState = useSyncExternalStore(
    subscribeToConsent,
    readConsentState,
    () => "loading",
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [consentError, setConsentError] = useState("");

  useEffect(() => {
    setAnalyticsConsent(consentState === "granted");
  }, [consentState]);

  useEffect(() => {
    if (consentState !== "granted") return;

    if (!trackPageView(pathname)) return;
    if (pathname === "/") trackAnalyticsEvent("discover_view");
    if (pathname === "/library") trackAnalyticsEvent("view_library");
  }, [consentState, pathname]);

  function chooseConsent(allowed: boolean) {
    try {
      window.localStorage.setItem(
        CONSENT_STORAGE_KEY,
        allowed ? "granted" : "denied",
      );
    } catch {
      setAnalyticsConsent(false);
      setConsentError("Your preference could not be saved. Analytics remain off.");
      return;
    }

    setAnalyticsConsent(allowed);
    consentListeners.forEach((listener) => listener());
    setSettingsOpen(false);
    setConsentError("");
  }

  if (!isGoogleAnalyticsConfigured || consentState === "loading") return null;
  const showSettings =
    settingsOpen ||
    consentState === "unset" ||
    consentState === "unavailable";

  return (
    <>
      {showSettings ? (
        <section
          className="analytics-consent-panel"
          aria-labelledby="analytics-consent-title"
          aria-describedby="analytics-consent-description"
        >
          <div>
            <h2 id="analytics-consent-title">Help improve Bookly?</h2>
            <p id="analytics-consent-description">
              Optional analytics measure page views and book actions. We never
              send search terms, account details, or the text of your posts.
            </p>
            {consentState === "unavailable" && (
              <p className="analytics-consent-error" role="status">
                Your preference could not be read. Analytics remain off.
              </p>
            )}
            {consentError && <p className="analytics-consent-error" role="alert">{consentError}</p>}
          </div>
          <div className="analytics-consent-actions">
            <button type="button" className="analytics-consent-reject" onClick={() => chooseConsent(false)}>
              Reject
            </button>
            <button type="button" className="analytics-consent-accept" onClick={() => chooseConsent(true)}>
              Allow analytics
            </button>
          </div>
        </section>
      ) : (
        <button
          type="button"
          className="analytics-preferences-button"
          onClick={() => setSettingsOpen(true)}
        >
          Privacy settings
        </button>
      )}
    </>
  );
}

function subscribeToConsent(listener: () => void) {
  consentListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    consentListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readConsentState(): ConsentState {
  try {
    const savedConsent = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (savedConsent === "granted" || savedConsent === "denied") {
      return savedConsent;
    }
    return "unset";
  } catch {
    return "unavailable";
  }
}
