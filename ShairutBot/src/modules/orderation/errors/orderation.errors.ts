export type OrderationErrorCode =
  | "INVALID_PRODUCT_NAME"
  | "INVALID_QUANTITY"
  | "USER_NOT_FOUND"
  | "ORDER_NOT_FOUND"
  | "ORDER_CANNOT_BE_CANCELLED";

export class OrderationError extends Error {
  constructor(
    public readonly code: OrderationErrorCode,
    public readonly userMessage: string,
  ) {
    super(code);

    this.name = "OrderationError";
  }
}
