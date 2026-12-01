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
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  statistics: "M3 20h18 M5 16v-4 M10 16V7 M15 16v-6 M20 16V4",
  connections: "M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2 M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2",
  settings: "M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4",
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
      <a className="skip-link" href="#main-content">{t("a11y.skipToContent")}</a>
      <header className="app-header">
        <div className="app-brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 16l4-6 4 4 4-8h4M4 20h16" />
            </svg>
          </span>
          <h1>{t("app.title")}</h1>
        </div>
        <div className="header-tools">
          <p className="synthetic-banner" role="status">{t("app.syntheticBanner")}</p>
          <div className="header-language"><LanguageSelect idPrefix="header" /></div>
        </div>
      </header>
      <p role="status" aria-live="polite" className="visually-hidden">{announcement}</p>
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
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                  <path d={NAV_GLYPHS[entry.id]} />
                </svg>
                {t(entry.labelKey)}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main ref={mainRef} id="main-content" className="container" tabIndex={-1}>
        {screen === "overview" && (
          <OverviewScreen onConnections={(setup) => navigate("connections", setup)} onActivity={() => navigate("statistics")} />
        )}
        {screen === "statistics" && <StatisticsScreen />}
        {screen === "connections" && <ConnectionsScreen focusConnect={focusConnect} />}
        {screen === "settings" && <><SettingsScreen /><DesktopIntegration /></>}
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
