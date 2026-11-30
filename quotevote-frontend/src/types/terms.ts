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
