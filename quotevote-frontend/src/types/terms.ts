/** acceptTerms (#723). */
export interface AcceptTermsVariables {
  termsVersion: string;
}

export interface AcceptTermsData {
  acceptTerms: {
    currentVersion: string;
    accepted: boolean;
  } | null;
}

/** termsStatus (#723). */
export interface TermsStatusData {
  termsStatus: {
    currentVersion: string;
    requiredVersion: string | null;
    effectiveFrom: string | null;
    accepted: boolean;
    noticePending: boolean;
  } | null;
}
