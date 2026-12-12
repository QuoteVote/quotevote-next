/**
 * Request fields used to read a visitor address for per-IP rate limits.
 * Express `Request` satisfies this shape.
 */
export interface VisitorAddressRequest {
  ip?: string;
  app?: {
    get?: (name: string) => unknown;
  };
}
