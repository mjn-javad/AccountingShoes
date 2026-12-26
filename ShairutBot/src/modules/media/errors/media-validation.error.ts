export class MediaValidationError extends Error {
  constructor(public readonly userMessage: string) {
    super(userMessage);

    this.name = "MediaValidationError";
  }
}
