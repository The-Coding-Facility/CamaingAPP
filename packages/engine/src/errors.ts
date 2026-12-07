/** A rule violation. `code` is stable and shown to clients; `message` is for logs. */
export class RuleError extends Error {
  constructor(
    public readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "RuleError";
  }
}
