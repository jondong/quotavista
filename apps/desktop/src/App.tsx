import { useEffect, useRef, useState } from "react";
import LanguageSelect, { LOCALE_LABEL_KEYS } from "./components/LanguageSelect";
import DesktopIntegration from "./components/DesktopIntegration";
import { I18nProvider, useI18n, type MessageKey } from "./i18n";
import OverviewScreen from "./screens/OverviewScreen";
import StatisticsScreen from "./screens/StatisticsScreen";
import { SettingsProvider } from "./SettingsContext";
import ConnectionsScreen from "./screens/ConnectionsScreen";
import SettingsScreen from "./screens/SettingsScreen";

const SCREENS = [
  { id: "overview", labelKey: "nav.overview" },
  { id: "statistics", labelKey: "nav.statistics" },
  { id: "connections", labelKey: "nav.connections" },
  { id: "settings", labelKey: "nav.settings" },
] as const satisfies ReadonlyArray<{
  id: string;
  labelKey: MessageKey;
}>;

type ScreenId = (typeof SCREENS)[number]["id"];

const NAV_GLYPHS: Record<ScreenId, string> = {
  overview: "M4 4h6.5v6.5H4z M13.5 4H20v6.5h-6.5z M4 13.5h6.5V20H4z M13.5 13.5H20V20h-6.5z",
  statistics: "M4 19.5h16 M6.5 16v-4.5 M10.5 16V7.5 M14.5 16v-6 M18.5 16V4.5",
  connections:
    "M10 13.5a4 4 0 0 0 5.66 0l3.34-3.34a4 4 0 0 0-5.66-5.66l-1.8 1.8 M14 10.5a4 4 0 0 0-5.66 0L5 13.84a4 4 0 0 0 5.66 5.66l1.8-1.8",
  settings: "M4 6.5h16 M4 12h16 M4 17.5h16 M8.5 4.25v4.5 M15.5 9.75v4.5 M10 15.25v4.5",
};

function Shell() {
  const { t, locale } = useI18n();
  // Announce every real language change, including back to the initial one.
  const previousLocaleRef = useRef(locale);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    if (previousLocaleRef.current === locale) return;
    previousLocaleRef.current = locale;
    setAnnouncement(t("a11y.langSelected", { language: t(LOCALE_LABEL_KEYS[locale]) }));
  }, [locale, t]);

  // Screen selection is frontend-owned display state; language switching
  // re-renders in place and never resets it.
  const [screen, setScreen] = useState<ScreenId>("overview");
  const [focusConnect, setFocusConnect] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const focusPage = useRef(false);

  const navigate = (next: ScreenId, setup = false) => {
    if (next === screen) return;
    focusPage.current = true;
    setFocusConnect(setup);
    setScreen(next);
  };

  useEffect(() => {
    if (!focusPage.current) return;
    focusPage.current = false;
    mainRef.current?.focus();
  }, [screen]);

  return (
    <div className="desktop-shell">
      <a className="skip-link" href="#main-content">
        {t("a11y.skipToContent")}
      </a>
      <p role="status" aria-live="polite" className="visually-hidden">
        {announcement}
      </p>
      <aside className="workspace-sidebar">
        <header className="sidebar-brand">
          <div className="app-brand">
            <span className="brand-mark" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4.5 16l4-5.5 3.5 3.5 4-7.5h3.5" />
                <path d="M4.5 19.5h15" />
              </svg>
            </span>
            <div className="brand-copy">
              <h1>{t("app.title")}</h1>
              <span className="brand-tag">{t("app.demoTag")}</span>
            </div>
          </div>
        </header>

        <nav className="workspace-nav" aria-label={t("nav.region")}>
          <ul className="nav-list">
            {SCREENS.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="nav-button"
                  aria-current={screen === entry.id ? "page" : undefined}
                  onClick={() => navigate(entry.id)}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={NAV_GLYPHS[entry.id]} />
                  </svg>
                  <span>{t(entry.labelKey)}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-language">
            <LanguageSelect idPrefix="header" />
          </div>
          <div className="synthetic-card">
            <p className="synthetic-banner" role="status">
              {t("app.syntheticBanner")}
            </p>
          </div>
        </div>
      </aside>

      <main ref={mainRef} id="main-content" className="container" tabIndex={-1}>
        {screen === "overview" && (
          <OverviewScreen
            onConnections={(setup) => navigate("connections", setup)}
            onActivity={() => navigate("statistics")}
          />
        )}
        {screen === "statistics" && <StatisticsScreen />}
        {screen === "connections" && <ConnectionsScreen focusConnect={focusConnect} />}
        {screen === "settings" && (
          <div className="settings-workspace">
            <SettingsScreen />
            <DesktopIntegration />
          </div>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <SettingsProvider>
        <Shell />
      </SettingsProvider>
    </I18nProvider>
  );
}
