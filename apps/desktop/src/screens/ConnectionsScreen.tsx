import { useEffect, useRef, useState } from "react";
import {
  ipc,
  isIpcError,
  isObsoleteResponse,
  revisionTracker,
  subscribeToChanges,
} from "../ipc";
import { useI18n, type MessageKey } from "../i18n";
import type {
  ConnectionList,
  CredentialKind,
  ErrorCode,
  LifecycleDto,
  OperationDto,
  Provider,
  QueryHealthDto,
  StorageMode,
} from "../generated/contracts";
import { DATASET_HEALTH_LABELS, LIFECYCLE_LABELS, PROVIDER_LABELS } from "../components/connectionLabels";

const OPERATION_STATE_LABELS: Record<OperationDto["state"], MessageKey> = {
  pending: "connections.operation.state.pending",
  running: "connections.operation.state.running",
  succeeded: "connections.operation.state.succeeded",
  failed: "connections.operation.state.failed",
  cancelled: "connections.operation.state.cancelled",
};

const OPERATION_KIND_LABELS: Record<OperationDto["kind"], MessageKey> = {
  setup: "connections.operation.kind.setup",
  replace_credentials: "connections.operation.kind.replaceCredentials",
  delete: "connections.operation.kind.delete",
  refresh: "connections.operation.kind.refresh",
};

const NEXT_ACTION_HINTS: Partial<Record<OperationDto["next_action"], MessageKey>> = {
  retry: "connections.operation.nextAction.retry",
  unlock_secret_store: "connections.operation.nextAction.unlockSecretStore",
  provide_credentials: "connections.operation.nextAction.provideCredentials",
  replace_connection: "connections.operation.nextAction.replaceConnection",
};

const ERROR_MESSAGES: Partial<Record<ErrorCode, MessageKey>> = {
  validation: "connections.error.validation",
  conflict: "connections.error.conflict",
  needs_credentials: "connections.error.needsCredentials",
  authentication_required: "connections.error.authenticationRequired",
  permission_required: "connections.error.permissionRequired",
  secret_store_locked: "connections.error.secretStoreLocked",
  secret_store_unavailable: "connections.error.secretStoreUnavailable",
  storage_error: "connections.error.storageError",
  unsupported_in_phase_one: "connections.error.unsupported",
};

function lifecycleTone(lifecycle: LifecycleDto): "success" | "warning" | "danger" | "neutral" {
  switch (lifecycle) {
    case "active":
      return "success";
    case "needs_credentials":
      return "warning";
    case "deletion_pending":
      return "danger";
    default:
      return "neutral";
  }
}

function datasetHealthTone(health: QueryHealthDto): "success" | "accent" | "warning" | "danger" | "neutral" {
  switch (health) {
    case "success":
      return "success";
    case "running":
      return "accent";
    case "offline":
    case "timeout":
    case "rate_limited":
      return "warning";
    case "authentication_required":
    case "permission_required":
    case "invalid_response":
    case "local_storage_error":
      return "danger";
    default:
      return "neutral";
  }
}

function errorMessage(error: unknown, t: (key: MessageKey) => string): string {
  if (isIpcError(error)) {
    const key = ERROR_MESSAGES[error.code as ErrorCode];
    return key ? t(key) : t("connections.error.fallback");
  }
  return t("connections.error.fallback");
}

interface CredentialDraft {
  readonly credential_kind: CredentialKind;
  readonly secret: string;
  readonly storage_mode: StorageMode;
}

/**
 * Credential inputs for add and rotate flows. The secret lives in component
 * state only: it is cleared after every submission — success or failure —
 * and when the interface language changes, and it never reaches browser
 * storage. Storage-mode choice is explicit, including session-only.
 */
function CredentialFields({
  idPrefix,
  draft,
  onChange,
}: {
  idPrefix: string;
  draft: CredentialDraft;
  onChange: (next: CredentialDraft) => void;
}) {
  const { t } = useI18n();
  // A language switch must never carry secret input forward.
  const previousLocale = useRef(useI18n().locale);
  const locale = useI18n().locale;
  useEffect(() => {
    if (previousLocale.current !== locale) {
      previousLocale.current = locale;
      onChange({ ...draft, secret: "" });
    }
    // draft is intentionally omitted: the reset writes the current draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  return (
    <>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-credential-kind`}>
          {t("connections.add.credentialKind")}
        </label>
        <select
          id={`${idPrefix}-credential-kind`}
          value={draft.credential_kind}
          onChange={(event) =>
            onChange({ ...draft, credential_kind: event.target.value as CredentialKind })
          }
        >
          <option value="api_key">{t("connections.add.credentialKind.apiKey")}</option>
          <option value="management_key">
            {t("connections.add.credentialKind.managementKey")}
          </option>
          <option value="session_token">
            {t("connections.add.credentialKind.sessionToken")}
          </option>
        </select>
      </div>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-secret`}>{t("connections.add.secret")}</label>
        <input
          id={`${idPrefix}-secret`}
          type="password"
          autoComplete="off"
          value={draft.secret}
          onChange={(event) => onChange({ ...draft, secret: event.target.value })}
        />
        <p className="note">{t("connections.add.secret.hint")}</p>
      </div>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-storage-mode`}>{t("connections.add.storageMode")}</label>
        <select
          id={`${idPrefix}-storage-mode`}
          value={draft.storage_mode}
          onChange={(event) =>
            onChange({ ...draft, storage_mode: event.target.value as StorageMode })
          }
        >
          <option value="persistent">{t("connections.add.storageMode.persistent")}</option>
          <option value="session_only">{t("connections.add.storageMode.sessionOnly")}</option>
        </select>
        <p className="note">{t("connections.add.storageMode.hint")}</p>
      </div>
    </>
  );
}

function OperationStatus({ operation }: { operation: OperationDto }) {
  const { t } = useI18n();
  const hint = NEXT_ACTION_HINTS[operation.next_action];
  return (
    <div className="operation-status" data-state={operation.state}>
      <h4>{t("connections.operation.heading")}</h4>
      <p>
        {t(OPERATION_KIND_LABELS[operation.kind])} —{" "}
        {t(OPERATION_STATE_LABELS[operation.state])}
      </p>
      {hint ? <p className="note">{t(hint)}</p> : null}
      {operation.state === "failed" && operation.next_action === "replace_connection" ? (
        <p className="note">{t("connections.replaceConnection.hint")}</p>
      ) : null}
    </div>
  );
}

type RefreshStatus =
  | { readonly kind: "submitting" }
  | { readonly kind: "operation"; readonly operation: OperationDto }
  | { readonly kind: "error"; readonly message: string };

function RefreshOperationStatus({ status }: { status: RefreshStatus }) {
  const { t } = useI18n();
  if (status.kind === "submitting") {
    return (
      <p role="status" className="refresh-chip">
        {t("connections.refresh.submitting")}
      </p>
    );
  }
  if (status.kind === "error") {
    return (
      <p role="alert" className="refresh-chip" data-tone="danger">
        {status.message}
      </p>
    );
  }

  const { operation } = status;
  const errorKey = operation.error ? ERROR_MESSAGES[operation.error.code] : undefined;
  const nextActionHint = NEXT_ACTION_HINTS[operation.next_action];
  if (operation.state === "succeeded") {
    return (
      <p role="status" className="refresh-chip" data-tone="success">
        {t("connections.refresh.succeeded")}
      </p>
    );
  }
  if (operation.state === "failed" || operation.state === "cancelled") {
    return (
      <p role="alert" className="refresh-chip" data-tone="danger">
        {errorKey ? t(errorKey) : t("connections.refresh.failed")}
        {nextActionHint ? ` ${t(nextActionHint)}` : ""}
      </p>
    );
  }
  if (operation.error?.code === "rate_limited" && operation.retry_at) {
    return (
      <p role="status" className="refresh-chip" data-tone="warning">
        {t("connections.refresh.cooldown")}
      </p>
    );
  }
  return (
    <p role="status" className="refresh-chip">
      {t("connections.refresh.queued")}
    </p>
  );
}

const EMPTY_DRAFT: CredentialDraft = {
  credential_kind: "api_key",
  secret: "",
  storage_mode: "persistent",
};

const DATASET_LABELS: Record<string, MessageKey> = {
  "prepaid-credits": "connections.dataset.prepaidCredits",
  "key-budget": "connections.dataset.keyBudget",
  "shared-pool": "connections.dataset.sharedPool",
  topups: "connections.dataset.topups",
  activity: "connections.dataset.activity",
};

export default function ConnectionsScreen({ focusConnect = false }: { focusConnect?: boolean }) {
  const { t, formatDateTime } = useI18n();
  const addHeading = useRef<HTMLHeadingElement>(null);
  const [connections, setConnections] = useState<ConnectionList | null>(null);
  const hasConnectionsResult = connections !== null;
  useEffect(() => {
    if (focusConnect && hasConnectionsResult) addHeading.current?.focus();
  }, [focusConnect, hasConnectionsResult]);
  const [failed, setFailed] = useState(false);
  // Generation of the newest read; older responses are obsolete.
  const generation = useRef(0);

  // Add-connection form state. The alias draft is non-secret and survives
  // language switches; the secret draft is cleared by CredentialFields.
  const [addProvider, setAddProvider] = useState<Provider>("kimi");
  const [addAlias, setAddAlias] = useState("");
  const [addDraft, setAddDraft] = useState<CredentialDraft>(EMPTY_DRAFT);
  const [addBusy, setAddBusy] = useState(false);

  // Rotate panel (one open at a time) and its draft.
  const [rotateFor, setRotateFor] = useState<string | null>(null);
  const rotateHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (rotateFor) rotateHeading.current?.focus();
  }, [rotateFor]);
  const [rotateDraft, setRotateDraft] = useState<CredentialDraft>(EMPTY_DRAFT);
  const [rotateBusy, setRotateBusy] = useState(false);

  // Inline rename editor.
  const [renameFor, setRenameFor] = useState<string | null>(null);
  const [renameAlias, setRenameAlias] = useState("");

  // Outcome surfaces: the last operation status and the last typed error.
  const [lastOperation, setLastOperation] = useState<OperationDto | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const [refreshStatuses, setRefreshStatuses] = useState<Record<string, RefreshStatus>>({});
  type RefreshAttempt = {
    readonly owner: number;
    operation: OperationDto | null;
    busy: boolean;
  };
  const attempts = useRef(new Map<string, RefreshAttempt>());
  const nextAttemptOwner = useRef(0);
  const mounted = useRef(false);
  const visibleConnectionIds = useRef(new Set<string>());
  const observationTimers = useRef(
    new Map<number, { timer: number; resolve: () => void }>(),
  );
  const reconcileRetainedAttempts = useRef<() => Promise<void>>(async () => {});

  const cancelObservationTimer = (owner: number): void => {
    const pending = observationTimers.current.get(owner);
    if (!pending) return;
    window.clearTimeout(pending.timer);
    observationTimers.current.delete(owner);
    pending.resolve();
  };

  const ownsAttempt = (connectionId: string, owner: number): boolean =>
    mounted.current &&
    visibleConnectionIds.current.has(connectionId) &&
    attempts.current.get(connectionId)?.owner === owner;

  const invalidateMissingRows = (nextVisible: Set<string>): void => {
    const removed: string[] = [];
    for (const [connectionId, attempt] of attempts.current) {
      if (nextVisible.has(connectionId)) continue;
      cancelObservationTimer(attempt.owner);
      attempts.current.delete(connectionId);
      removed.push(connectionId);
    }
    visibleConnectionIds.current = nextVisible;
    if (removed.length > 0) {
      setRefreshStatuses((current) => {
        const next = { ...current };
        for (const connectionId of removed) delete next[connectionId];
        return next;
      });
    }
  };

  const applyConnectionList = (list: ConnectionList): void => {
    invalidateMissingRows(
      new Set(list.connections.map((connection) => connection.connection_id)),
    );
    setConnections(list);
    setFailed(false);
  };

  useEffect(() => {
    const ownedAttempts = attempts.current;
    mounted.current = true;
    let disposed = false;
    let unsubscribe: (() => Promise<void>) | undefined;

    const load = async (): Promise<void> => {
      const request = generation.current + 1;
      generation.current = request;
      try {
        const list = await ipc.listConnections();
        if (disposed || !mounted.current) return;
        if (request !== generation.current) return;
        if (isObsoleteResponse(list.data_revision, revisionTracker.observed())) return;
        revisionTracker.observe(list.data_revision);
        applyConnectionList(list);
      } catch {
        if (disposed || !mounted.current || request !== generation.current) return;
        setFailed(true);
      }
    };

    // Install the listener before the first read. Each deduplicated change may
    // reconcile a retained operation once; list reload alone cannot advance it.
    const start = async (): Promise<void> => {
      try {
        const dispose = await subscribeToChanges(revisionTracker, (_event, update) => {
          if (update.kind === "stale") return;
          void load();

          void reconcileRetainedAttempts.current();
        });
        if (disposed) {
          void dispose();
          return;
        }
        unsubscribe = dispose;
      } catch {
        // A live channel that cannot be installed keeps the last known view.
      }
      await load();
    };
    void start();

    return () => {
      disposed = true;
      mounted.current = false;
      for (const attempt of ownedAttempts.values()) {
        cancelObservationTimer(attempt.owner);
      }
      ownedAttempts.clear();
      visibleConnectionIds.current.clear();
      void unsubscribe?.();
    };
    // All helpers above are render-local and this effect intentionally owns one mount lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runAction = async (action: () => Promise<unknown>): Promise<void> => {
    try {
      const result = await action();
      if (result && typeof result === "object" && "operation_id" in result) {
        setLastOperation(result as OperationDto);
      } else {
        setLastOperation(null);
      }
      setLastError(null);
      // The change event reloads the list; reload directly too so a missing
      // listener (tests) still shows the effect of the mutation.
      const request = generation.current + 1;
      generation.current = request;
      try {
        const list = await ipc.listConnections();
        if (request === generation.current && mounted.current) {
          if (!isObsoleteResponse(list.data_revision, revisionTracker.observed())) {
            revisionTracker.observe(list.data_revision);
          }
          applyConnectionList(list);
        }
      } catch {
        // keep the previous view; the event channel will refresh it
      }
    } catch (error) {
      setLastError(errorMessage(error, t));
    }
  };

  const waitForNextRefreshObservation = (owner: number): Promise<void> =>
    new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        observationTimers.current.delete(owner);
        resolve();
      }, 100);
      observationTimers.current.set(owner, { timer, resolve });
    });

  const isTerminal = (operation: OperationDto): boolean =>
    operation.state === "succeeded" ||
    operation.state === "failed" ||
    operation.state === "cancelled";

  const publishObservedOperation = (
    connectionId: string,
    owner: number,
    operation: OperationDto,
  ): boolean => {
    if (!ownsAttempt(connectionId, owner)) return false;
    const attempt = attempts.current.get(connectionId);
    if (!attempt || attempt.owner !== owner) return false;
    attempt.operation = operation;
    setRefreshStatuses((current) => ({
      ...current,
      [connectionId]: { kind: "operation", operation },
    }));
    return true;
  };

  const finishObservation = (
    connectionId: string,
    owner: number,
    operation: OperationDto,
  ): void => {
    if (!ownsAttempt(connectionId, owner)) return;
    const attempt = attempts.current.get(connectionId);
    if (!attempt || attempt.owner !== owner) return;
    if (isTerminal(operation) || operation.retry_at) {
      attempts.current.delete(connectionId);
    } else {
      attempt.busy = false;
    }
    // Make the busy/check-status label reflect the ref mutation.
    setRefreshStatuses((current) => ({ ...current }));
  };

  const observeOperation = async (
    connectionId: string,
    owner: number,
    initial: OperationDto,
    budget: number,
  ): Promise<void> => {
    let operation = initial;
    for (let step = 0; step < budget; step += 1) {
      if (isTerminal(operation) || operation.retry_at) break;
      if (step > 0) {
        await waitForNextRefreshObservation(owner);
        if (!ownsAttempt(connectionId, owner)) return;
      }
      if (!ownsAttempt(connectionId, owner)) return;
      const observed = await ipc.getOperation(operation.operation_id);
      if (!ownsAttempt(connectionId, owner)) return;
      operation = observed;
      if (!publishObservedOperation(connectionId, owner, operation)) return;
    }
    finishObservation(connectionId, owner, operation);
  };

  const recheckRefresh = async (connectionId: string): Promise<void> => {
    const attempt = attempts.current.get(connectionId);
    if (!attempt || attempt.busy || !attempt.operation) return;
    attempt.busy = true;
    setRefreshStatuses((current) => ({ ...current }));
    try {
      await observeOperation(connectionId, attempt.owner, attempt.operation, 1);
      if (ownsAttempt(connectionId, attempt.owner)) setLastError(null);
    } catch (error) {
      if (!ownsAttempt(connectionId, attempt.owner)) return;
      attempt.busy = false;
      const message = errorMessage(error, t);
      setRefreshStatuses((current) => ({
        ...current,
        [connectionId]: { kind: "error", message },
      }));
      setLastError(message);
    }
  };

  reconcileRetainedAttempts.current = async (): Promise<void> => {
    const retained = [...attempts.current.entries()].filter(
      ([, attempt]) => !attempt.busy && attempt.operation && !isTerminal(attempt.operation),
    );

    await Promise.all(retained.map(([connectionId]) => recheckRefresh(connectionId)));
  };

  const submitRefresh = async (connectionId: string): Promise<void> => {
    if (attempts.current.has(connectionId)) return;
    const owner = nextAttemptOwner.current + 1;
    nextAttemptOwner.current = owner;
    attempts.current.set(connectionId, { owner, operation: null, busy: true });
    setRefreshStatuses((current) => ({
      ...current,
      [connectionId]: { kind: "submitting" },
    }));
    try {
      const result = await ipc.refreshConnections({ selected: [connectionId] });
      if (!ownsAttempt(connectionId, owner)) return;
      const operation = result.operations.find(
        (candidate) => candidate.connection_id === connectionId,
      );
      if (!operation) {
        attempts.current.delete(connectionId);
        setRefreshStatuses((current) => ({
          ...current,
          [connectionId]: { kind: "error", message: t("connections.refresh.failed") },
        }));
        return;
      }
      const attempt = attempts.current.get(connectionId);
      if (!attempt || attempt.owner !== owner) return;
      attempt.operation = operation;
      if (!publishObservedOperation(connectionId, owner, operation)) return;
      if (isTerminal(operation) || operation.retry_at) {
        finishObservation(connectionId, owner, operation);
      } else {
        await observeOperation(connectionId, owner, operation, 4);
      }
      if (ownsAttempt(connectionId, owner)) setLastError(null);
    } catch (error) {
      if (!ownsAttempt(connectionId, owner)) return;
      const attempt = attempts.current.get(connectionId);
      if (attempt?.operation) {
        // Admission succeeded; only the observer failed. Preserve the exact
        // accepted operation so Check refresh status continues that job.
        attempt.busy = false;
      } else {
        attempts.current.delete(connectionId);
      }
      const message = errorMessage(error, t);
      setRefreshStatuses((current) => ({
        ...current,
        [connectionId]: { kind: "error", message },
      }));
      setLastError(message);
    }
  };

  const submitAdd = async (): Promise<void> => {
    const alias = addAlias.trim();
    if (!alias || addBusy) return;
    setAddBusy(true);
    // The submitted value leaves the field at submission, before any await:
    // clearing is not tied to when (or whether) the response settles, and
    // input the user types afterwards is their next attempt, untouched here.
    const { secret } = addDraft;
    setAddDraft({ ...addDraft, secret: "" });
    try {
      await runAction(() =>
        ipc.connectProvider({
          provider: addProvider,
          alias,
          credential_kind: addDraft.credential_kind,
          secret,
          storage_mode: addDraft.storage_mode,
        }),
      );
    } finally {
      setAddBusy(false);
    }
  };

  const submitRotate = async (connectionId: string, revision: string): Promise<void> => {
    if (rotateBusy) return;
    setRotateBusy(true);
    // Same discipline as the add form: the secret leaves the field at
    // submission, before the request is even sent.
    const { secret } = rotateDraft;
    setRotateDraft({ ...rotateDraft, secret: "" });
    try {
      await runAction(() =>
        ipc.replaceCredentials({
          connection_id: connectionId,
          expected_config_revision: revision,
          credential_kind: rotateDraft.credential_kind,
          secret,
          storage_mode: rotateDraft.storage_mode,
        }),
      );
    } finally {
      setRotateBusy(false);
    }
  };

  if (!connections) {
    return (
      <section className="panel workspace-page" aria-labelledby="connections-heading">
        <div className="page-heading">
          <div>
            <h2 id="connections-heading">{t("connections.heading")}</h2>
            <p className="note">{t("connections.intro")}</p>
          </div>
        </div>
        {failed ? (
          <p role="alert" className="error">
            {t("common.error")}
          </p>
        ) : (
          <p role="status" className="empty">
            {t("common.loading")}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="panel workspace-page" aria-labelledby="connections-heading">
      <div className="page-heading">
        <div>
          <h2 id="connections-heading">{t("connections.heading")}</h2>
          <p className="note">{t("connections.intro")}</p>
        </div>
        {connections.connections.length ? (
          <button type="button" onClick={() => addHeading.current?.focus()}>
            {t("connections.action.setup")}
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 3.5v9M4.5 9L8 12.5L11.5 9" />
            </svg>
          </button>
        ) : null}
      </div>

      {failed ? (
        <p role="alert" className="error">
          {t("connections.error.lastGood")}
        </p>
      ) : null}

      <h3 className="section-label">{t("connections.list.activeHeading")}</h3>

      {connections.connections.length === 0 ? (
        <p className="empty">{t("connections.list.empty")}</p>
      ) : (
        <div className="connection-stack">
          {connections.connections.map((connection) => (
            <article
              className="connection-card"
              key={connection.connection_id}
              aria-labelledby={`connection-${connection.connection_id}`}
            >
              <div className="connection-header">
                <div className="connection-identity">
                  <span
                    aria-hidden="true"
                    className="provider-mark"
                    data-provider={connection.provider}
                  >
                    {connection.provider === "kimi" ? "K" : "OR"}
                  </span>
                  <div className="connection-title-block">
                    <div className="connection-title-row">
                      <h4 id={`connection-${connection.connection_id}`}>{connection.alias}</h4>
                      {renameFor === connection.connection_id ? (
                        <span className="rename-editor">
                          <label htmlFor={`rename-${connection.connection_id}`}>
                            {t("connections.alias.renameLabel")}
                          </label>
                          <input
                            id={`rename-${connection.connection_id}`}
                            type="text"
                            value={renameAlias}
                            onChange={(event) => setRenameAlias(event.target.value)}
                          />
                          <button
                            type="button"
                            className="button-primary"
                            onClick={() => {
                              const alias = renameAlias.trim();
                              if (!alias) return;
                              void runAction(() =>
                                ipc.updateConnection({
                                  connection_id: connection.connection_id,
                                  expected_config_revision: connection.config_revision,
                                  alias,
                                }),
                              ).then(() => setRenameFor(null));
                            }}
                          >
                            {t("common.action.save")}
                          </button>
                          <button type="button" onClick={() => setRenameFor(null)}>
                            {t("common.action.cancel")}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="button-quiet"
                          onClick={() => {
                            setRenameFor(connection.connection_id);
                            setRenameAlias(connection.alias);
                          }}
                        >
                          {t("connections.alias.rename")}
                        </button>
                      )}
                    </div>
                    <p className="provider-sub">{t(PROVIDER_LABELS[connection.provider])}</p>
                  </div>
                </div>
                <span className="status-pill" data-tone={lifecycleTone(connection.lifecycle)}>
                  {t(LIFECYCLE_LABELS[connection.lifecycle])}
                </span>
              </div>

              {connection.datasets.length > 0 ||
              connection.lifecycle === "needs_credentials" ||
              connection.lifecycle === "deletion_pending" ? (
                <div className="connection-health">
                  {connection.datasets.map((dataset) => (
                    <div className="dataset-row" key={dataset.dataset_id}>
                      <span className="dataset-name">
                        {t(DATASET_LABELS[dataset.dataset_id] ?? "connections.dataset.other")}
                      </span>
                      <span className="dataset-health-indicator">
                        <span
                          className="health-dot"
                          data-tone={datasetHealthTone(dataset.health)}
                          aria-hidden="true"
                        />
                        {t(DATASET_HEALTH_LABELS[dataset.health])}
                      </span>
                      <span className="note dataset-timestamp">
                        {dataset.last_success_at ? (
                          <>
                            {t("connections.lastSuccess.label")}:{" "}
                            <time dateTime={dataset.last_success_at}>
                              {formatDateTime(new Date(dataset.last_success_at), "UTC")}
                            </time>
                          </>
                        ) : (
                          t("connections.lastSuccess.none")
                        )}
                      </span>
                    </div>
                  ))}
                  {connection.lifecycle === "needs_credentials" ? (
                    <p className="connection-lifecycle-note">
                      {t("connections.needsCredentials.note")}
                    </p>
                  ) : null}
                  {connection.lifecycle === "deletion_pending" ? (
                    <p className="connection-lifecycle-note">
                      {t("connections.deletionPending.note")}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="connection-action-bar">
                {connection.provider === "openrouter" && connection.lifecycle === "active" ? (
                  <div className="refresh-action">
                    <button
                      className="button-row-primary"
                      type="button"
                      disabled={attempts.current.get(connection.connection_id)?.busy ?? false}
                      aria-busy={attempts.current.get(connection.connection_id)?.busy ?? false}
                      onClick={() => {
                        const attempt = attempts.current.get(connection.connection_id);
                        void (attempt
                          ? recheckRefresh(connection.connection_id)
                          : submitRefresh(connection.connection_id));
                      }}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.65"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M13.25 8a5.25 5.25 0 1 1-1.35-3.5" />
                        <path d="M13.25 2.75v2.75H10.5" />
                      </svg>
                      {attempts.current.has(connection.connection_id)
                        ? t("connections.action.checkRefresh")
                        : t("connections.action.refresh")}
                    </button>
                    {refreshStatuses[connection.connection_id] ? (
                      <RefreshOperationStatus status={refreshStatuses[connection.connection_id]} />
                    ) : null}
                  </div>
                ) : null}

                <div
                  className="row-management"
                  role="group"
                  aria-label={t("connections.action.manageRow")}
                >
                  <button
                    type="button"
                    disabled={
                      connection.lifecycle !== "active" &&
                      connection.lifecycle !== "needs_credentials"
                    }
                    onClick={() =>
                      void runAction(() =>
                        ipc.setConnectionEnabled({
                          connection_id: connection.connection_id,
                          expected_config_revision: connection.config_revision,
                          enabled: false,
                        }),
                      )
                    }
                  >
                    {t("connections.action.disable")}
                  </button>
                  <button
                    type="button"
                    disabled={connection.lifecycle !== "disabled"}
                    onClick={() =>
                      void runAction(() =>
                        ipc.setConnectionEnabled({
                          connection_id: connection.connection_id,
                          expected_config_revision: connection.config_revision,
                          enabled: true,
                        }),
                      )
                    }
                  >
                    {t("connections.action.enable")}
                  </button>
                  <button
                    type="button"
                    disabled={connection.lifecycle === "pending_setup"}
                    onClick={() => {
                      setRotateFor(
                        rotateFor === connection.connection_id ? null : connection.connection_id,
                      );
                      setRotateDraft({ ...EMPTY_DRAFT, secret: "" });
                    }}
                  >
                    {t("connections.action.rotate")}
                  </button>
                  <button
                    type="button"
                    className="button-danger-ghost"
                    disabled={connection.lifecycle === "pending_setup"}
                    onClick={() =>
                      void runAction(() =>
                        ipc.removeConnection({
                          connection_id: connection.connection_id,
                          expected_config_revision: connection.config_revision,
                          deletion_intent: "credentials_history_and_managed_backups",
                        }),
                      )
                    }
                  >
                    {connection.lifecycle === "deletion_pending"
                      ? t("connections.action.remove.retry")
                      : t("connections.action.remove")}
                  </button>
                </div>
              </div>

              {rotateFor === connection.connection_id ? (
                <form
                  className="section-card connection-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void submitRotate(connection.connection_id, connection.config_revision);
                  }}
                >
                  <h4 tabIndex={-1} ref={rotateHeading}>
                    {t("connections.rotate.heading")}
                  </h4>
                  <div className="form-grid">
                    <CredentialFields
                      idPrefix={`rotate-${connection.connection_id}`}
                      draft={rotateDraft}
                      onChange={setRotateDraft}
                    />
                  </div>
                  <div className="form-actions">
                    <button type="submit" className="button-primary" disabled={rotateBusy}>
                      {t("connections.rotate.submit")}
                    </button>
                    <p className="note">{t("connections.rotate.note")}</p>
                  </div>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      )}

      {lastError ? (
        <div role="alert" className="error">
          <h4>{t("connections.error.heading")}</h4>
          <p>{lastError}</p>
        </div>
      ) : null}

      {lastOperation ? <OperationStatus operation={lastOperation} /> : null}

      <form
        className="section-card connection-form"
        aria-labelledby="add-connection-heading"
        onSubmit={(event) => {
          event.preventDefault();
          void submitAdd();
        }}
      >
        <h3 id="add-connection-heading" ref={addHeading} tabIndex={-1}>
          {t("connections.add.heading")}
        </h3>
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="add-provider">{t("connections.add.provider")}</label>
            <select
              id="add-provider"
              value={addProvider}
              onChange={(event) => setAddProvider(event.target.value as Provider)}
            >
              <option value="kimi">{t("connections.provider.kimi")}</option>
              <option value="openrouter">{t("connections.provider.openrouter")}</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="add-alias">{t("connections.add.alias")}</label>
            <input
              id="add-alias"
              type="text"
              value={addAlias}
              placeholder={t("connections.alias.placeholder")}
              onChange={(event) => setAddAlias(event.target.value)}
            />
            <p className="note">{t("connections.alias.hint")}</p>
          </div>
          <CredentialFields idPrefix="add" draft={addDraft} onChange={setAddDraft} />
        </div>
        <div className="form-actions">
          <button type="submit" className="button-primary" disabled={addBusy}>
            {t("connections.add.submit")}
          </button>
          <p className="note">{t("connections.add.note")}</p>
        </div>
      </form>
    </section>
  );
}
