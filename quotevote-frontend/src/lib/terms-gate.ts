/**
 * Opens the Terms re-acceptance prompt (#723) from outside React, such as the Apollo
 * error link when the server answers TERMS_ACCEPTANCE_REQUIRED.
 */
export const TERMS_ACCEPTANCE_REQUIRED = "TERMS_ACCEPTANCE_REQUIRED";

type TermsGateHandler = () => void;

let termsGateHandler: TermsGateHandler | null = null;

export function registerTermsGateHandler(handler: TermsGateHandler | null): void {
  termsGateHandler = handler;
}

export function triggerTermsGate(): void {
  termsGateHandler?.();
}
