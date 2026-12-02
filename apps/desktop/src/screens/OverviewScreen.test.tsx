import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n";
import { revisionTracker } from "../ipc";
import OverviewScreen from "./OverviewScreen";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(),
}));

function connectionsEnvelope(revision: string) {
  return {
    status: "ok",
    contract_version: 1,
    request_id: "fixture-request",
    data: {
      command: "list_connections",
      data: { connections: [], data_revision: revision },
    },
  };
}

function overviewEnvelope(revision: string) {
  const interval = { start: "2026-10-21T00:00:00Z", end: "2026-10-22T00:00:00Z" };
  return {
    status: "ok",
    contract_version: 1,
    request_id: "fixture-request",
    data: {
      command: "get_overview",
      data: {
        metrics: [],
        summary: {
          requested_interval: interval,
          effective_intervals: [interval],
          reporting_zone: "UTC",
          grain: "day",
          as_of: "2026-10-21T09:00:00Z",
          provisional: true,
          coverage: [],
          excluded_scopes: [],
          totals: [],
          series: [],
          plans: [],
          data_revision: revision,
        },
      },
    },
  };
}

/** Route each invoke call to the envelope matching its request command. */
function routeByCommand(resolver: (command: string) => unknown) {
  return async (_command: string, payload: unknown) =>
    resolver((payload as { request: { command: { command: string } } }).request.command.command);
}

/** The revision the screen currently shows, read from its label/value pair. */
function shownRevision(): string | null {
  const label = screen.getByText("Data revision");
  return label.nextElementSibling?.textContent ?? null;
}

let changeHandler: ((event: { payload: unknown }) => void) | undefined;
let unlisten = vi.fn();
let revision = "1";

beforeEach(async () => {
  window.localStorage.setItem("quotavista.ui_locale", "en");
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  vi.mocked(invoke).mockReset();
  vi.mocked(listen).mockReset();
  changeHandler = undefined;
  unlisten = vi.fn();
  revision = "1";
  vi.mocked(invoke).mockImplementation(
    routeByCommand((command) =>
      command === "get_overview" ? overviewEnvelope(revision) : connectionsEnvelope(revision),
    ),
  );
  vi.mocked(listen).mockImplementation((async (_event: string, handler: unknown) => {
    changeHandler = handler as (event: { payload: unknown }) => void;
    return unlisten;
  }) as never);
  revisionTracker.reset("0");
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderScreen() {
  return render(
    <I18nProvider>
      <OverviewScreen />
    </I18nProvider>,
  );
}

async function announce(next: string): Promise<void> {
  await waitFor(() => expect(changeHandler).toBeDefined());
  await act(async () => {
    changeHandler?.({
      payload: {
        data_revision: next,
        affected_connection_ids: [],
        affected_scope_ids: [],
      },
    });
  });
}

describe("OverviewScreen", () => {
  it("reloads the view when a commit announces a newer revision", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    renderScreen();
    await waitFor(() => expect(shownRevision()).toBe("1"));

    revision = "2";
    await announce("2");

    await waitFor(() => expect(shownRevision()).toBe("2"));
    // Each load reads the connection list and the overview together.
    expect(invoke).toHaveBeenCalledTimes(4);
  });

  it("installs the change listener before the first read", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    const { listen } = await import("@tauri-apps/api/event");
    const order: string[] = [];
    vi.mocked(listen).mockImplementation((async () => {
      order.push("listen");
      return unlisten;
    }) as never);
    vi.mocked(invoke).mockImplementation((async (_command: string, payload: unknown) => {
      order.push("invoke");
      return routeByCommand((command) =>
        command === "get_overview" ? overviewEnvelope("1") : connectionsEnvelope("1"),
      )(_command, payload);
    }) as never);

    renderScreen();
    await waitFor(() => expect(shownRevision()).toBe("1"));

    // A commit that lands between the read and the registration would be
    // missed, so the listener has to be in place first.
    expect(order).toEqual(["listen", "invoke", "invoke"]);
  });

  it("reloads the view when a revision is skipped", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    renderScreen();
    await waitFor(() => expect(shownRevision()).toBe("1"));

    // Revision 3 was skipped, so the view cannot be patched and is reloaded.
    revision = "4";
    await announce("4");

    await waitFor(() => expect(shownRevision()).toBe("4"));
    expect(invoke).toHaveBeenCalledTimes(4);
  });

  it("discards a response that is older than the observed revision", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    revision = "2";
    renderScreen();
    await waitFor(() => expect(shownRevision()).toBe("2"));

    // The reload answers with a read that predates the announced commit.
    revision = "1";
    await announce("3");

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(4));
    expect(shownRevision()).toBe("2");
  });

  it("keeps the newer view when an older read fails afterwards", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    let rejectFirst: ((reason: unknown) => void) | undefined;
    const first = new Promise((_resolve, reject) => {
      rejectFirst = reject;
    });
    vi.mocked(invoke)
      .mockReturnValueOnce(first as never)
      .mockImplementation(
        routeByCommand((command) =>
          command === "get_overview" ? overviewEnvelope("2") : connectionsEnvelope("2"),
        ),
      );
    renderScreen();
    await waitFor(() => expect(changeHandler).toBeDefined());

    // The commit starts a second read that answers with the newer state.
    await announce("2");
    await waitFor(() => expect(shownRevision()).toBe("2"));

    // The older read fails afterwards. Its error is obsolete and must not
    // replace the newer view with the error state.
    await act(async () => {
      rejectFirst?.(new Error("the older read failed"));
      await Promise.resolve();
    });
    expect(shownRevision()).toBe("2");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("still shows the last known state when the change channel cannot be installed", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    const { listen } = await import("@tauri-apps/api/event");
    vi.mocked(listen).mockRejectedValue(new Error("no event bridge"));
    renderScreen();
    await waitFor(() => expect(shownRevision()).toBe("1"));
    expect(invoke).toHaveBeenCalledTimes(2);
  });


  it("releases the change listener on unmount", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    const view = renderScreen();
    await waitFor(() => expect(shownRevision()).toBe("1"));
    await waitFor(() => expect(changeHandler).toBeDefined());

    view.unmount();
    await waitFor(() => expect(unlisten).toHaveBeenCalled());

    await act(async () => {
      changeHandler?.({
        payload: {
          data_revision: "2",
          affected_connection_ids: [],
          affected_scope_ids: [],
        },
      });
    });
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it("keeps an exact account balance on a later read failure and orders credential issues before stale capacity", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    const original = overviewEnvelope("1");
    const balance = {
      metric_id: "remaining", scope_id: "fixture-scope", product_id: null,
      unit: { kind: "money", currency: "USD" }, value: "0.000000000000000001",
      availability: "available", provenance: "synthetic", observed_at: "2026-10-21T09:00:00Z",
      source_as_of: null, freshness: "stale", query_kind: "unvalidated", alert_eligible: false,
      period: null, reason: null,
    };
    vi.mocked(invoke).mockImplementation(routeByCommand((command) => command === "get_overview"
      ? { ...original, data: { ...original.data, data: { ...original.data.data, metrics: [balance] } } }
      : { ...connectionsEnvelope("1"), data: { command: "list_connections", data: { data_revision: "1", connections: [
          { connection_id: "or", alias: "Example OpenRouter", provider: "openrouter", lifecycle: "active", datasets: [] },
          { connection_id: "kimi", alias: "Example Kimi", provider: "kimi", lifecycle: "needs_credentials", datasets: [] },
        ] } } }));
    renderScreen();
    expect(await screen.findAllByText("0.000000000000000001 USD")).not.toBeNull();
    expect(screen.getAllByRole("listitem")[0].textContent).toContain("Example Kimi");
    vi.mocked(invoke).mockRejectedValue(new Error("fixture offline"));
    await announce("2");
    expect((await screen.findByRole("alert")).textContent).toContain("last successful result");
    expect(screen.getAllByText("0.000000000000000001 USD")).not.toBeNull();
  });

  it.each([
    { locale: "en", balance: "Account balance", unavailable: "Not available", details: "Data details", budget: "Key budget", tokens: "Recorded tokens in range" },
    { locale: "zh-CN", balance: "账户余额", unavailable: "不可用", details: "数据详情", budget: "密钥预算", tokens: "范围内记录的 token" },
  ])("distinguishes a per-key budget from an unavailable account balance and localizes recorded tokens in $locale", async ({ locale, balance, unavailable, details, budget, tokens }) => {
    const languages = vi.spyOn(window.navigator, "languages", "get").mockReturnValue([locale]);
    const { invoke } = await import("@tauri-apps/api/core");
    const keyBudget = {
      metric_id: "remaining", scope_id: "fixture-openrouter-key", product_id: "key-budget",
      unit: { kind: "money", currency: "USD" }, value: "999",
      availability: "available", provenance: "synthetic", observed_at: "2026-10-21T09:00:00Z",
      source_as_of: null, freshness: "current", query_kind: "unvalidated", alert_eligible: false,
      period: null, reason: null,
    };
    const recordedTokens = { ...keyBudget, metric_id: "recorded_tokens", unit: { kind: "tokens" }, value: "1284267" };
    const overview = overviewEnvelope("1");
    vi.mocked(invoke).mockImplementation(routeByCommand((command) => command === "get_overview"
      ? { ...overview, data: { ...overview.data, data: { ...overview.data.data, metrics: [keyBudget, recordedTokens] } } }
      : { ...connectionsEnvelope("1"), data: { command: "list_connections", data: { data_revision: "1", connections: [
          { connection_id: "or", alias: "Example OpenRouter", provider: "openrouter", lifecycle: "active", datasets: [] },
        ] } } }));
    renderScreen();
    languages.mockRestore();

    const card = (await screen.findByRole("heading", { name: balance })).closest("article");
    expect(card?.textContent).toContain(unavailable);
    expect(card?.textContent).not.toContain("999");
    fireEvent.click(screen.getByText(details));
    expect(screen.getByText(budget, { selector: "dt" }).nextElementSibling?.textContent).toContain("999 USD");
    expect(screen.queryByText(balance, { selector: "dt" })).toBeNull();
    expect(screen.getByText(tokens, { selector: "dt" }).nextElementSibling?.textContent).toContain("1,284,267");
    expect(screen.queryByText("recorded_tokens")).toBeNull();
  });

  it("renders a quota progress bar only for numeric ratios and capitalizes Stale status", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    const original = overviewEnvelope("1");
    const quota = {
      metric_id: "quota_remaining",
      scope_id: "fixture-kimi-scope",
      product_id: "shared-pool",
      unit: { kind: "ratio" },
      value: "0.70",
      availability: "available",
      provenance: "synthetic",
      observed_at: "2026-10-21T09:00:00Z",
      source_as_of: null,
      freshness: "stale",
      query_kind: "unvalidated",
      alert_eligible: false,
      period: null,
      reason: null,
    };
    vi.mocked(invoke).mockImplementation(
      routeByCommand((command) =>
        command === "get_overview"
          ? { ...original, data: { ...original.data, data: { ...original.data.data, metrics: [quota] } } }
          : {
              ...connectionsEnvelope("1"),
              data: {
                command: "list_connections",
                data: {
                  data_revision: "1",
                  connections: [
                    { connection_id: "kimi", alias: "Example Kimi", provider: "kimi", lifecycle: "active", datasets: [] },
                  ],
                },
              },
            },
      ),
    );
    renderScreen();
    const quotaCard = (await screen.findByRole("heading", { name: "Membership quota remaining" })).closest("article");
    const fill = quotaCard?.querySelector(".quota-meter-fill") as HTMLElement | null;
    expect(fill).not.toBeNull();
    expect(fill?.style.width).toBe("70%");
    expect(fill?.getAttribute("data-tone")).toBe("healthy");
    expect(quotaCard?.querySelector(".status-pill")?.textContent).toBe("Stale");

    // Unavailable OpenRouter balance never fabricates a progress bar.
    const balanceCard = screen.getByRole("heading", { name: "Account balance" }).closest("article");
    expect(balanceCard?.querySelector(".quota-meter")).toBeNull();
  });

  it("uses warning tone on low quota and shows All clear when no attention items exist", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    const original = overviewEnvelope("1");
    const balance = {
      metric_id: "remaining",
      scope_id: "fixture-or-scope",
      product_id: "prepaid-credits",
      unit: { kind: "money", currency: "USD" },
      value: "25.00",
      availability: "available",
      provenance: "synthetic",
      observed_at: "2026-10-21T09:00:00Z",
      source_as_of: null,
      freshness: "current",
      query_kind: "unvalidated",
      alert_eligible: false,
      period: null,
      reason: null,
    };
    const lowQuota = {
      ...balance,
      metric_id: "quota_remaining",
      scope_id: "fixture-kimi-scope",
      product_id: "shared-pool",
      unit: { kind: "ratio" },
      value: "0.15",
    };
    vi.mocked(invoke).mockImplementation(
      routeByCommand((command) =>
        command === "get_overview"
          ? { ...original, data: { ...original.data, data: { ...original.data.data, metrics: [balance, lowQuota] } } }
          : {
              ...connectionsEnvelope("1"),
              data: {
                command: "list_connections",
                data: {
                  data_revision: "1",
                  connections: [
                    { connection_id: "or", alias: "OR", provider: "openrouter", lifecycle: "active", datasets: [] },
                    { connection_id: "kimi", alias: "Kimi", provider: "kimi", lifecycle: "active", datasets: [] },
                  ],
                },
              },
            },
      ),
    );
    renderScreen();
    const quotaCard = (await screen.findByRole("heading", { name: "Membership quota remaining" })).closest("article");
    const fill = quotaCard?.querySelector(".quota-meter-fill") as HTMLElement | null;
    expect(fill?.style.width).toBe("15%");
    expect(fill?.getAttribute("data-tone")).toBe("warning");
    expect(screen.getByText("All clear")).not.toBeNull();
  });
});
