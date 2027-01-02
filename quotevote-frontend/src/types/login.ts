/**
 * Type definitions for login components
 */

export interface LoginFormData {
    username: string;
    password: string;
    tos: boolean;
    coc: boolean;
}

export interface LoginError {
    data?: {
        message?: string;
    };
    message?: string;
}

export interface LoginFormProps {
    onSubmit: (data: LoginFormData) => void | Promise<void>;
    loading: boolean;
    loginError?: LoginError | string | null;
}

export interface LoginProps {
    onSubmit?: (data: LoginFormData) => void | Promise<void>;
    loading?: boolean;
}

export interface LoginResponse {
    success: boolean;
    error?: string;
    data?: {
        user?: unknown;
        token?: string;
    };
}

/** What `POST /auth/refresh` returns: a new access token, and the refresh token it used (#804). */
export interface RefreshApiResponse {
    accessToken?: string;
    refreshToken?: string;
    message?: string;
}

/**
 * What a renewal came to: a new token, a refusal (the backend answered 401, so the refresh
 * token is no good), or no answer (an error, a timeout or a 5xx, so the token may still work).
 */
export type RefreshOutcome =
    | { status: "renewed"; data: RefreshApiResponse }
    | { status: "refused" }
    | { status: "unavailable" };

/** Options for asking the backend for a new access token. */
export interface RefreshRequestOptions {
    /** Give up after this long, as if the backend were unreachable. No limit when unset. */
    timeoutMs?: number;
}
