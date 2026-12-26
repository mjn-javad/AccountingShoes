export type AdminErrorCode =
  | "ORDER_NOT_FOUND"
  | "INVALID_ORDER_STATUS"
  | "INVALID_STATUS_TRANSITION"
  | "ORDER_STATUS_CHANGED";

export class AdminError extends Error {
  constructor(
    public readonly code: AdminErrorCode,
    public readonly userMessage: string,
  ) {
    super(code);

    this.name = "AdminError";
  }
}
