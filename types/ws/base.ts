export interface BaseWSMessage {
  type: string;
}

/**
 * Bidirectional pause state message (sent by client to request pause/resume,
 * and broadcast by server when pause state changes).
 */
export interface PauseStateUpdatedWSMessage extends BaseWSMessage {
  type: "pause_state_updated";
  payload: { pause: boolean };
}

export type ToastLevel = "info" | "success" | "warning" | "error";
