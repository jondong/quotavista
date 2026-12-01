import type { LifecycleDto, Provider, QueryHealthDto } from "../generated/contracts";
import type { MessageKey } from "../i18n";

// Official provider names are not translated; aliases keep user content.
export const PROVIDER_LABELS: Record<Provider, MessageKey> = {
  kimi: "connections.provider.kimi",
  openrouter: "connections.provider.openrouter",
};

export const LIFECYCLE_LABELS: Record<LifecycleDto, MessageKey> = {
  pending_setup: "connections.state.pending_setup",
  active: "connections.state.active",
  disabled: "connections.state.disabled",
  needs_credentials: "connections.state.needs_credentials",
  deletion_pending: "connections.state.deletion_pending",
};

export const DATASET_HEALTH_LABELS: Record<
  QueryHealthDto,
  MessageKey
> = {
  not_queried: "connections.health.notQueried",
  running: "connections.health.running",
  success: "connections.health.success",
  offline: "connections.health.offline",
  timeout: "connections.health.timeout",
  rate_limited: "connections.health.rateLimited",
  authentication_required: "connections.health.authenticationRequired",
  permission_required: "connections.health.permissionRequired",
  invalid_response: "connections.health.invalidResponse",
  local_storage_error: "connections.health.localStorageError",
};
