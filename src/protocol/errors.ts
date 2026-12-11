export interface DiagnosticIdentity {
  surfaceId?: string;
  componentId?: string;
}
export class A2uiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly path = "/",
    readonly identity: DiagnosticIdentity = {},
  ) {
    super(message);
    this.name = "A2uiError";
  }
}
export function fail(
  code: string,
  message: string,
  path = "/",
  identity: DiagnosticIdentity = {},
): never {
  throw new A2uiError(code, message, path, identity);
}
