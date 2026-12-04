import type { BaseWSMessage } from "./base";

export type WSErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "INVALID_PAYLOAD"
  | "INTERNAL"
  | "UNKNOWN";

export interface WSErrorPayload {
  code: WSErrorCode;
  message: string;
  details?: unknown;
}

export interface ErrorWSMessage extends BaseWSMessage {
  type: "error";
  payload: WSErrorPayload;
}
