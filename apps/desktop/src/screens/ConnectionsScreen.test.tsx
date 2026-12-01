import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, beforeEach, afterEach, expect, it, vi } from "vitest";
import ConnectionsScreen from "./ConnectionsScreen";
import { I18nProvider, useI18n } from "../i18n";
import { revisionTracker } from "../ipc";

const invoke = vi.hoisted(() => vi.fn());

const eventHandlers = vi.hoisted(() => new Set<(event: { payload: unknown }) => void>());
vi.mock("@tauri-apps/api/core", () => ({
  invoke: invoke,
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (_name: string, handler: (event: { payload: unknown }) => void) => {
    eventHandlers.add(handler);
    return async () => eventHandlers.delete(handler);
  }),
}));

type ConnectionRow = {
  connection_id: string;
  provider: "kimi" | "openrouter";
  alias: string;
  lifecycle:
    | "pending_setup"
    | "active"
    | "disabled"
    | "needs_credentials"
    | "deletion_pending";
  config_revision: string;
  generation: string;
  datasets: unknown[];
  capabilities: unknown[];
};

const ACTIVE: ConnectionRow = {
  connection_id: "demo-kimi",
  provider: "kimi",
  alias: "Work Kimi account",
  lifecycle: "active",
  config_revision: "3",
  generation: "5",
  datasets: [],
  capabilities: [],
};

function envelope(command: string, data: unknown) {
  return {
    status: "ok",
    contract_version: 1,
    request_id: "fixture-request",
    data: { command, data },
  };
}

function listEnvelope(connections: ConnectionRow[], revision = "1") {
  return envelope("list_connections", { connections, data_revision: revision });
}

function operationPayload(connection_id: string | null, kind: string, state: string) {
  return {
    operation_id: `op-${kind}`,
    connection_id,
    kind,
    state,
    next_action: "none",
    retryable: false,
    retry_at: null,
    error: null,
  };
}

function errorPayload(code: string, message: string) {
  return {
    status: "error" as const,
    contract_version: 1,
    request_id: "fixture-request",
    error: { code, retryable: false, retry_at: null, message },
  };
}

/** Canonical result payloads for each mutation command. */
function mutationResult(command: string) {
  switch (command) {
    case "connect_provider":
      return envelope(command, operationPayload(ACTIVE.connection_id, "setup", "succeeded"));
    case "replace_credentials":
      return envelope(
        command,
        operationPayload(ACTIVE.connection_id, "replace_credentials", "succeeded"),
      );
    case "refresh_connections":
      return envelope(command, {
        operations: [operationPayload(ACTIVE.connection_id, "refresh", "succeeded")],
      });
    case "remove_connection":
      return envelope(command, operationPayload(ACTIVE.connection_id, "delete", "succeeded"));
    default:
      return envelope(command, { ...ACTIVE, datasets: [], capabilities: [] });
  }
}

/** Router that also records mutations for assertions. */
function route(
  options: {
    list?: () => ReturnType<typeof listEnvelope>;
    mutation?: (request: { command: string; args?: Record<string, unknown> }) => unknown;
  } = {},
) {
  const mutations: { command: string; args?: Record<string, unknown> }[] = [];
  invoke.mockImplementation(
    async (_cmd: string, invokeArgs?: unknown): Promise<unknown> => {
      const request = (invokeArgs as {
        request: { command: { command: string; args?: Record<string, unknown> } };
      }).request.command;
      if (request.command === "list_connections") {
        return options.list ? options.list() : listEnvelope([ACTIVE]);
      }
      if (options.mutation) {
        const result = options.mutation(request);
        mutations.push({ command: request.command, args: request.args });
        return result;
      }
      mutations.push({ command: request.command, args: request.args });
      return mutationResult(request.command);
    },
  );
  return mutations;
}

/** Switches the interface language from inside the provider tree. */
function LocaleSwitchButton() {
  const { setLocale } = useI18n();
  return (
    <button type="button" onClick={() => setLocale("zh-CN")}>
      switch-locale
    </button>
  );
}

describe("connections screen", () => {
  beforeEach(() => {
    invoke.mockReset();
    eventHandlers.clear();
    revisionTracker.reset("0");
    window.localStorage.clear();
    vi.spyOn(Storage.prototype, "setItem");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });


  it("renders the connection list over IPC with lifecycle and revision", async () => {
    route();
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    expect(await screen.findByText("Work Kimi account")).not.toBeNull();
    const row = screen.getByRole("row", { name: /Work Kimi account/u });
    expect(within(row).getByText("Kimi")).not.toBeNull();
    expect(within(row).getByText("Active")).not.toBeNull();
    expect(within(row).getByText("3")).not.toBeNull();
  });

  it("submits an add with the typed fields and clears the secret after success", async () => {
    const mutations = route();
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await screen.findByText("Work Kimi account");
    fireEvent.change(screen.getByLabelText("Connection alias"), {
      target: { value: "Personal OpenRouter" },
    });
    fireEvent.change(screen.getByLabelText("Credential kind"), {
      target: { value: "management_key" },
    });
    fireEvent.change(screen.getByLabelText("Credential (synthetic)"), {
      target: { value: "synthetic-secret-1" },
    });
    fireEvent.change(screen.getByLabelText("Storage"), {
      target: { value: "session_only" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add connection" }));

    await waitFor(() => {
      expect(mutations).toContainEqual({
        command: "connect_provider",
        args: expect.objectContaining({
          provider: "kimi",
          alias: "Personal OpenRouter",
          credential_kind: "management_key",
          secret: "synthetic-secret-1",
          storage_mode: "session_only",
        }),
      });
    });
    // The secret field is cleared whatever the outcome; it never lingers.
    await waitFor(() => {
      expect((document.getElementById("add-secret") as HTMLInputElement).value).toBe("");
    });
    expect(window.localStorage.getItem("quotavista.ui_locale")).toBeNull();
  });

  it("clears the secret after a failed submission and shows the typed error", async () => {
    route({
      mutation: () => errorPayload("validation", "alias too long"),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await screen.findByText("Work Kimi account");
    fireEvent.change(screen.getByLabelText("Connection alias"), {
      target: { value: "Personal OpenRouter" },
    });
    fireEvent.change(screen.getByLabelText("Credential (synthetic)"), {
      target: { value: "synthetic-secret-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add connection" }));

    await waitFor(() => {
      expect((document.getElementById("add-secret") as HTMLInputElement).value).toBe("");
    });
    expect(
      await screen.findByText(/an alias must be 1–80 characters/u),
    ).not.toBeNull();
    expect(window.localStorage.setItem).not.toHaveBeenCalled();
  });

  it("renames through the inline editor with the expected revision", async () => {
    const mutations = route();
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await screen.findByText("Work Kimi account");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    const editor = screen.getByLabelText("New alias") as HTMLInputElement;
    expect(editor.value).toBe("Work Kimi account");
    fireEvent.change(editor, { target: { value: "Team Kimi" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(mutations).toContainEqual({
        command: "update_connection",
        args: {
          connection_id: "demo-kimi",
          expected_config_revision: "3",
          alias: "Team Kimi",
        },
      });
    });
  });

  it("disables and re-enables through the backend with the expected revision", async () => {
    const mutations = route();
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await screen.findByText("Work Kimi account");
    fireEvent.click(screen.getByRole("button", { name: "Disable" }));
    await waitFor(() => {
      expect(mutations).toContainEqual({
        command: "set_connection_enabled",
        args: {
          connection_id: "demo-kimi",
          expected_config_revision: "3",
          enabled: false,
        },
      });
    });

    // Re-enable is only offered in the disabled state.
    expect(
      (screen.getByRole("button", { name: "Re-enable" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("offers retry removal and a recovery note in deletion pending", async () => {
    route({ list: () => listEnvelope([{ ...ACTIVE, lifecycle: "deletion_pending" }]) });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    expect(
      await screen.findByText(/the removal can be retried, including after a restart/u),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Retry removal" })).not.toBeNull();
  });

  it("shows the session-only note in needs credentials and offers rotation", async () => {
    route({ list: () => listEnvelope([{ ...ACTIVE, lifecycle: "needs_credentials" }]) });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    expect(
      await screen.findByText(/Provide the credential again after a restart/u),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Replace credentials" })).not.toBeNull();
  });

  it("rotates credentials with the expected revision and clears the secret", async () => {
    const mutations = route();
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await screen.findByText("Work Kimi account");
    fireEvent.click(screen.getByRole("button", { name: "Replace credentials" }));
    const secret = (await waitFor(() => {
      const input = document.getElementById("rotate-demo-kimi-secret") as HTMLInputElement;
      expect(input).not.toBeNull();
      return input;
    })) as HTMLInputElement;
    fireEvent.change(secret, { target: { value: "synthetic-secret-2" } });
    fireEvent.change(document.getElementById("rotate-demo-kimi-storage-mode") as HTMLSelectElement, {
      target: { value: "session_only" },
    });
    fireEvent.click(
      screen.getAllByRole("button", { name: "Replace credentials" })[
        screen.getAllByRole("button", { name: "Replace credentials" }).length - 1
      ],
    );

    await waitFor(() => {
      expect(mutations).toContainEqual({
        command: "replace_credentials",
        args: expect.objectContaining({
          connection_id: "demo-kimi",
          expected_config_revision: "3",
          secret: "synthetic-secret-2",
          storage_mode: "session_only",
        }),
      });
    });
    await waitFor(() => {
      expect(
        (document.getElementById("rotate-demo-kimi-secret") as HTMLInputElement).value,
      ).toBe("");
    });
  });


  it("clears the add secret on submission, before the request settles", async () => {
    let resolveAdd: ((value: unknown) => void) | null = null;
    const mutations = route({
      list: () => listEnvelope([ACTIVE, { ...ACTIVE, connection_id: "held-kimi", alias: "Held" }]),
      mutation: () =>
        new Promise((resolve) => {
          resolveAdd = resolve;
        }),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    fireEvent.change(await screen.findByLabelText("Connection alias"), {
      target: { value: "Held" },
    });
    fireEvent.change(screen.getByLabelText("Credential (synthetic)"), {
      target: { value: "held-secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add connection" }));

    // The field is cleared at submission time — the request is still in
    // flight, so clearing cannot depend on when (or whether) it settles.
    await waitFor(() => {
      expect((document.getElementById("add-secret") as HTMLInputElement).value).toBe("");
    });
    expect(mutations.at(-1)?.args).toEqual(
      expect.objectContaining({ alias: "Held", secret: "held-secret" }),
    );
    const settleAdd = (payload: unknown) => resolveAdd?.(payload);
    settleAdd(mutationResult("connect_provider"));
    expect(await screen.findByText("Held")).not.toBeNull();
    expect((document.getElementById("add-secret") as HTMLInputElement).value).toBe("");
  });

  it("clears the rotation secret on submission, before the request settles", async () => {
    let resolveRotate: ((value: unknown) => void) | null = null;
    const mutations = route({
      mutation: () =>
        new Promise((resolve) => {
          resolveRotate = resolve;
        }),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await screen.findByText("Work Kimi account");
    fireEvent.click(screen.getByRole("button", { name: "Replace credentials" }));
    const secret = await waitFor(() => {
      const input = document.getElementById("rotate-demo-kimi-secret") as HTMLInputElement;
      expect(input).not.toBeNull();
      return input;
    });
    fireEvent.change(secret, { target: { value: "held-rotation-secret" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Replace credentials" }).at(-1)!);

    await waitFor(() => {
      expect(
        (document.getElementById("rotate-demo-kimi-secret") as HTMLInputElement).value,
      ).toBe("");
    });
    expect(mutations.at(-1)?.args).toEqual(
      expect.objectContaining({ secret: "held-rotation-secret" }),
    );
    const settle = (payload: unknown) => resolveRotate?.(payload);
    settle(
      envelope("replace_credentials", {
        operation_id: "op-held",
        connection_id: "demo-kimi",
        kind: "replace_credentials",
        state: "succeeded",
        next_action: "none",
        retryable: false,
        retry_at: null,
        error: null,
      }),
    );
    expect(
      await screen.findByText(
        (_, element) => element?.textContent === "Replace credentials — Completed",
      ),
    ).not.toBeNull();
    expect((document.getElementById("rotate-demo-kimi-secret") as HTMLInputElement).value).toBe("");
  });
  it("reflects a failed rotation without optimistic success", async () => {
    route({
      mutation: (request) =>
        envelope(request.command, {
          operation_id: "op-replace-1",
          connection_id: "demo-kimi",
          kind: "replace_credentials",
          state: "failed",
          next_action: "replace_connection",
          retryable: false,
          retry_at: null,
          error: null,
        }),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await screen.findByText("Work Kimi account");
    fireEvent.click(screen.getByRole("button", { name: "Replace credentials" }));
    const secret = (await waitFor(() => {
      const input = document.getElementById("rotate-demo-kimi-secret") as HTMLInputElement;
      expect(input).not.toBeNull();
      return input;
    })) as HTMLInputElement;
    fireEvent.change(secret, { target: { value: "synthetic-other-account" } });
    fireEvent.click(
      screen.getAllByRole("button", { name: "Replace credentials" })[
        screen.getAllByRole("button", { name: "Replace credentials" }).length - 1
      ],
    );

    expect(await screen.findByText("Replace credentials — Failed")).not.toBeNull();
    expect(
      screen.getByText("A different identity cannot be merged here."),
    ).not.toBeNull();
  });

  it("preserves the alias draft across a language switch but clears the secret", async () => {
    route();
    function Harness() {
      return (
        <I18nProvider>
          <ConnectionsScreen />
          <LocaleSwitchButton />
        </I18nProvider>
      );
    }
    render(<Harness />);
    await screen.findByText("Work Kimi account");
    fireEvent.change(screen.getByLabelText("Connection alias"), {
      target: { value: "Personal OpenRouter" },
    });
    fireEvent.change(screen.getByLabelText("Credential (synthetic)"), {
      target: { value: "synthetic-secret-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "switch-locale" }));
    // The alias cell keeps user content; localized chrome switches.
    await screen.findByRole("button", { name: "添加连接" });
    // Non-secret input survives; the secret draft is dropped.
    expect((screen.getByLabelText("连接别名") as HTMLInputElement).value).toBe(
      "Personal OpenRouter",
    );
    await waitFor(() => {
      expect((document.getElementById("add-secret") as HTMLInputElement).value).toBe("");
    });
    expect(window.localStorage.setItem).not.toHaveBeenCalled();
    // The table itself keeps rendering localized labels.
    expect(within(screen.getByRole("table")).getByText("服务商")).not.toBeNull();
  });

  it("refreshes only the selected OpenRouter connection and exposes no Kimi action", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    const mutations = route({
      list: () => listEnvelope([ACTIVE, openrouter]),
      mutation: (request) =>
        request.command === "refresh_connections"
          ? envelope(request.command, {
              operations: [operationPayload("openrouter-work", "refresh", "succeeded")],
            })
          : mutationResult(request.command),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    const kimiRow = await screen.findByRole("row", { name: /Work Kimi account/u });
    expect(within(kimiRow).queryByRole("button", { name: "Refresh now" })).toBeNull();
    const openrouterRow = screen.getByRole("row", { name: /Work OpenRouter/u });
    fireEvent.click(within(openrouterRow).getByRole("button", { name: "Refresh now" }));

    expect(await within(openrouterRow).findByText("Refresh completed successfully.")).not.toBeNull();
    expect(mutations).toContainEqual({
      command: "refresh_connections",
      args: { target: { kind: "selected", connection_ids: ["openrouter-work"] } },
    });
  });

  it("guards duplicate refresh clicks while admission is in flight", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    let settleRefresh: ((value: unknown) => void) | null = null;
    const mutations = route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) =>
        request.command === "refresh_connections"
          ? new Promise((resolve) => {
              settleRefresh = resolve;
            })
          : mutationResult(request.command),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    const button = await screen.findByRole("button", { name: "Refresh now" });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByText("Submitting refresh request…");
    expect(mutations.filter(({ command }) => command === "refresh_connections")).toHaveLength(1);

    (settleRefresh as ((value: unknown) => void) | null)?.(
      envelope("refresh_connections", {
        operations: [operationPayload("openrouter-work", "refresh", "succeeded")],
      }),
    );
    expect(await screen.findByText("Refresh completed successfully.")).not.toBeNull();
  });

  it("hides refresh for every ineligible OpenRouter lifecycle", async () => {
    const lifecycles: ConnectionRow["lifecycle"][] = [
      "pending_setup",
      "disabled",
      "needs_credentials",
      "deletion_pending",
    ];
    route({
      list: () =>
        listEnvelope(
          lifecycles.map((lifecycle) => ({
            ...ACTIVE,
            connection_id: `openrouter-${lifecycle}`,
            provider: "openrouter" as const,
            alias: lifecycle,
            lifecycle,
          })),
        ),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    await screen.findByText("pending_setup");
    expect(screen.queryByRole("button", { name: "Refresh now" })).toBeNull();
  });

  it("uses the typed permission action instead of a generic retry", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) =>
        envelope(request.command, {
          operations: [
            {
              ...operationPayload("openrouter-work", "refresh", "failed"),
              next_action: "provide_credentials",
              retryable: false,
              error: {
                code: "permission_required",
                retryable: false,
                retry_at: null,
                message: "synthetic permission failure",
              },
            },
          ],
        }),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    expect(
      await screen.findByText(/This credential lacks the required permission/u),
    ).not.toBeNull();
    expect(screen.getByText(/Provide credentials to continue/u)).not.toBeNull();
    expect(screen.queryByText("This operation can be retried.")).toBeNull();
  });

  it("follows a running refresh to its terminal status", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    const mutations = route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) =>
        request.command === "refresh_connections"
          ? envelope(request.command, {
              operations: [operationPayload("openrouter-work", "refresh", "running")],
            })
          : request.command === "get_operation"
            ? envelope(request.command, operationPayload("openrouter-work", "refresh", "succeeded"))
            : mutationResult(request.command),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    expect(await screen.findByText("Refresh completed successfully.")).not.toBeNull();
    expect(mutations.some(({ command }) => command === "get_operation")).toBe(true);
  });

  it("rechecks the exact operation after the foreground budget without re-admission", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    const mutations = route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) =>
        request.command === "refresh_connections"
          ? envelope(request.command, {
              operations: [operationPayload("openrouter-work", "refresh", "running")],
            })
          : request.command === "get_operation"
            ? envelope(
                request.command,
                operationPayload(
                  "openrouter-work",
                  "refresh",
                  mutations.filter(({ command }) => command === "get_operation").length >= 4
                    ? "succeeded"
                    : "running",
                ),
              )
            : mutationResult(request.command),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    const button = await screen.findByRole("button", { name: "Refresh now" });
    fireEvent.click(button);
    await waitFor(() => {
      expect(mutations.filter(({ command }) => command === "get_operation")).toHaveLength(4);
    });
    expect(button.getAttribute("aria-busy")).toBe("false");
    expect(button.textContent).toBe("Check refresh status");
    fireEvent.click(button);
    expect(mutations.filter(({ command }) => command === "refresh_connections")).toHaveLength(1);
    await waitFor(() => {
      expect(screen.getByText("Refresh completed successfully.")).not.toBeNull();
    });
    expect(mutations.filter(({ command }) => command === "get_operation")).toHaveLength(5);
  });
  it("reconciles a retained operation once from a deduplicated change event", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    let polls = 0;
    const mutations = route({
      list: () => listEnvelope([openrouter], String(polls > 4 ? 2 : 1)),
      mutation: (request) => {
        if (request.command === "refresh_connections") {
          return envelope(request.command, {
            operations: [operationPayload("openrouter-work", "refresh", "running")],
          });
        }
        if (request.command === "get_operation") {
          polls += 1;
          return envelope(
            request.command,
            operationPayload("openrouter-work", "refresh", polls > 4 ? "succeeded" : "running"),
          );
        }
        return mutationResult(request.command);
      },
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    await waitFor(() => expect(eventHandlers.size).toBe(1));
    const button = await screen.findByRole("button", { name: "Refresh now" });
    fireEvent.click(button);
    await screen.findByRole("button", { name: "Check refresh status" });
    await waitFor(() => expect(button.getAttribute("aria-busy")).toBe("false"));
    eventHandlers.values().next().value?.({ payload: {
      data_revision: "999",
      affected_connection_ids: ["openrouter-work"],
      affected_scope_ids: [],
    } });
    eventHandlers.values().next().value?.({ payload: {
      data_revision: "999",
      affected_connection_ids: ["openrouter-work"],
      affected_scope_ids: [],
    } });
    await waitFor(() => {
      expect(mutations.filter(({ command }) => command === "get_operation")).toHaveLength(5);
    });
    expect(await screen.findByText("Refresh completed successfully.")).not.toBeNull();
    expect(mutations.filter(({ command }) => command === "get_operation")).toHaveLength(5);
    expect(screen.getByRole("button", { name: "Refresh now" })).not.toBeNull();
  });

  it("follows a running refresh to terminal under StrictMode replay", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    const mutations = route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) =>
        request.command === "refresh_connections"
          ? envelope(request.command, {
              operations: [operationPayload("openrouter-work", "refresh", "running")],
            })
          : request.command === "get_operation"
            ? envelope(request.command, operationPayload("openrouter-work", "refresh", "succeeded"))
            : mutationResult(request.command),
    });
    render(
      <StrictMode>
        <I18nProvider>
          <ConnectionsScreen />
        </I18nProvider>
      </StrictMode>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    expect(await screen.findByText("Refresh completed successfully.")).not.toBeNull();
    expect(mutations.filter(({ command }) => command === "get_operation")).toHaveLength(1);
  });


  it("does not poll or update after unmount while admission is deferred", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    let settleRefresh: ((value: unknown) => void) | null = null;
    const mutations = route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) =>
        request.command === "refresh_connections"
          ? new Promise((resolve) => {
              settleRefresh = resolve;
            })
          : mutationResult(request.command),
    });
    const view = render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    view.unmount();
    (settleRefresh as ((value: unknown) => void) | null)?.(
      envelope("refresh_connections", {
        operations: [operationPayload("openrouter-work", "refresh", "running")],
      }),
    );
    await Promise.resolve();
    expect(mutations.some(({ command }) => command === "get_operation")).toBe(false);
  });
  it("retains the admitted operation when its initial observation errors", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    let operationChecks = 0;
    const mutations = route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) => {
        if (request.command === "refresh_connections") {
          return envelope(request.command, {
            operations: [
              {
                ...operationPayload("openrouter-work", "refresh", "running"),
                operation_id: "op-original",
              },
            ],
          });
        }
        if (request.command === "get_operation") {
          operationChecks += 1;
          expect(request.args?.operation_id).toBe("op-original");
          return operationChecks === 1
            ? errorPayload("storage_error", "synthetic observation storage failure")
            : envelope(request.command, {
                ...operationPayload("openrouter-work", "refresh", "succeeded"),
                operation_id: "op-original",
              });
        }
        return mutationResult(request.command);
      },
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    await waitFor(() => {
      expect(screen.getAllByText("Local storage failed; recorded data is untouched.")).toHaveLength(2);
    });
    const recheck = screen.getByRole("button", { name: "Check refresh status" });
    expect(recheck.getAttribute("aria-busy")).toBe("false");
    fireEvent.click(recheck);
    expect(await screen.findByText("Refresh completed successfully.")).not.toBeNull();
    expect(mutations.filter(({ command }) => command === "refresh_connections")).toHaveLength(1);
    expect(mutations.filter(({ command }) => command === "get_operation")).toHaveLength(2);
  });

  it("ignores a deferred admission from a removed row after restoration starts a newer attempt", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    let listCount = 0;
    let refreshCount = 0;
    let settleOldAdmission: ((value: unknown) => void) | null = null;
    let settleNewPoll: ((value: unknown) => void) | null = null;
    route({
      list: () => {
        listCount += 1;
        return listEnvelope(
          listCount === 2 ? [] : [openrouter],
          listCount >= 3 ? "1000" : "1",
        );
      },
      mutation: (request) => {
        if (request.command === "refresh_connections") {
          refreshCount += 1;
          if (refreshCount === 1) {
            return new Promise((resolve) => {
              settleOldAdmission = resolve;
            });
          }
          return envelope(request.command, {
            operations: [operationPayload("openrouter-work", "refresh-new", "running")],
          });
        }
        if (request.command === "get_operation") {
          return new Promise((resolve) => {
            settleNewPoll = resolve;
          });
        }
        return mutationResult(request.command);
      },
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    await waitFor(() => expect(eventHandlers.size).toBe(1));
    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    fireEvent.click(screen.getByRole("button", { name: "Disable" }));
    await screen.findByText(/No connections yet/u);
    revisionTracker.reset("0");
    eventHandlers.values().next().value?.({ payload: {
      data_revision: "999",
      affected_connection_ids: ["openrouter-work"],
      affected_scope_ids: [],
    } });
    const restored = await screen.findByRole("button", { name: "Refresh now" });
    fireEvent.click(restored);
    await screen.findByRole("button", { name: "Check refresh status" });
    (settleOldAdmission as ((value: unknown) => void) | null)?.(
      envelope("refresh_connections", {
        operations: [operationPayload("openrouter-work", "refresh-old", "succeeded")],
      }),
    );
    await Promise.resolve();
    expect(screen.queryByText("Refresh completed successfully.")).toBeNull();
    expect(screen.getByText(/accepted and pending/u)).not.toBeNull();
    (settleNewPoll as ((value: unknown) => void) | null)?.(
      envelope("get_operation", operationPayload("openrouter-work", "refresh-new", "succeeded")),
    );
    expect(await screen.findByText("Refresh completed successfully.")).not.toBeNull();
  });


  it("stops polling when a change reload removes the row", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    let listCount = 0;
    let settlePoll: ((value: unknown) => void) | null = null;
    const mutations = route({
      list: () => {
        listCount += 1;
        return listEnvelope(listCount === 1 ? [openrouter] : []);
      },
      mutation: (request) =>
        request.command === "refresh_connections"
          ? envelope(request.command, {
              operations: [operationPayload("openrouter-work", "refresh", "running")],
            })
          : request.command === "get_operation"
            ? new Promise((resolve) => {
                settlePoll = resolve;
              })
            : mutationResult(request.command),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    // Trigger a reload through an unrelated mutation while get_operation waits.
    fireEvent.click(screen.getByRole("button", { name: "Disable" }));
    await screen.findByText(/No connections yet/u);
    (settlePoll as ((value: unknown) => void) | null)?.(
      envelope("get_operation", operationPayload("openrouter-work", "refresh", "running")),
    );
    await Promise.resolve();
    expect(mutations.filter(({ command }) => command === "get_operation")).toHaveLength(1);
  });

  it("keeps prior row information on refresh failure and can recover", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Previously confirmed OpenRouter",
      config_revision: "12",
      datasets: [
        {
          dataset_id: "openrouter-balance",
          health: "success",
          last_success_at: "2026-11-30T10:00:00Z",
          error: null,
          coverage: [],
        },
      ],
    };
    let attempt = 0;
    route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) => {
        if (request.command !== "refresh_connections") return mutationResult(request.command);
        attempt += 1;
        return attempt === 1
          ? errorPayload("offline", "synthetic offline")
          : envelope(request.command, {
              operations: [operationPayload("openrouter-work", "refresh", "succeeded")],
            });
      },
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    const row = await screen.findByRole("row", { name: /Previously confirmed OpenRouter/u });
    fireEvent.click(within(row).getByRole("button", { name: "Refresh now" }));
    expect(await within(row).findByText("The action failed.")).not.toBeNull();
    expect(within(row).getByText("Previously confirmed OpenRouter")).not.toBeNull();
    expect(within(row).getByText("12")).not.toBeNull();
    expect(
      within(row).getByText(/Last successful refresh: 2026-11-30T10:00:00Z/u),
    ).not.toBeNull();

    fireEvent.click(within(row).getByRole("button", { name: "Refresh now" }));
    expect(await within(row).findByText("Refresh completed successfully.")).not.toBeNull();
  });

  it("labels pending cooldown admission without claiming refreshed data", async () => {
    const openrouter = {
      ...ACTIVE,
      connection_id: "openrouter-work",
      provider: "openrouter" as const,
      alias: "Work OpenRouter",
    };
    route({
      list: () => listEnvelope([openrouter]),
      mutation: (request) =>
        envelope(request.command, {
          operations: [
            {
              ...operationPayload("openrouter-work", "refresh", "pending"),
              next_action: "retry",
              retryable: true,
              retry_at: "2026-12-01T12:00:00Z",
              error: {
                code: "rate_limited",
                retryable: true,
                retry_at: "2026-12-01T12:00:00Z",
                message: "synthetic cooldown",
              },
            },
          ],
        }),
    });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Refresh now" }));
    expect(
      await screen.findByText(
        "Refresh is blocked by the provider cooldown. Retry after the cooldown.",
      ),
    ).not.toBeNull();
    expect(screen.queryByText("Refresh completed successfully.")).toBeNull();
  });

  it("renders the empty state before any connection exists", async () => {
    route({ list: () => listEnvelope([], "1") });
    render(
      <I18nProvider>
        <ConnectionsScreen />
      </I18nProvider>,
    );
    expect(
      await screen.findByText(/No connections yet. Add one below/u),
    ).not.toBeNull();
  });
});
