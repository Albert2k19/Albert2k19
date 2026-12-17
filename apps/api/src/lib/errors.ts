import type { ErrorCode } from "@moodis/shared";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 400,
  CONSENT_REQUIRED: 412,
  AVATAR_REQUIRED: 412,
  QUOTA_EXCEEDED: 429,
  PLAN_REQUIRED: 402,
  CONFLICT: 409,
  AI_FAILED: 502,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.status = STATUS[code];
  }
}

export const notFound = (what = "Data") => new AppError("NOT_FOUND", `${what} tidak ditemukan`);
