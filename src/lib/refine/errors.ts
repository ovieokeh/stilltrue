import type { RefineErrorCode, RefineErrorInfo } from './types';

const STATUS: Record<RefineErrorCode, number> = {
  invalid_request: 400,
  no_credentials: 401,
  auth: 401,
  forbidden: 403,
  rate_limit: 429,
  overloaded: 503,
  refused: 422,
  incomplete: 502,
  network: 502,
  provider: 502,
};

/** A failure with a code the UI can act on. Providers translate their SDK errors into this. */
export class RefineError extends Error {
  readonly code: RefineErrorCode;

  constructor(code: RefineErrorCode, message: string) {
    super(message);
    this.code = code;
  }

  get status(): number {
    return STATUS[this.code];
  }

  toJSON(): RefineErrorInfo {
    return { code: this.code, message: this.message };
  }
}
