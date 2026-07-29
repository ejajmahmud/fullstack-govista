export const PORTAL_URL = "https://registrasi.govista.co.id";

export function clientRegisterUrl(referralCode: string): string {
  return `${PORTAL_URL}/register?ref=${encodeURIComponent(referralCode)}`;
}

export function agentRegisterUrl(referralCode: string): string {
  return `${PORTAL_URL}/register/agent?ref=${encodeURIComponent(referralCode)}`;
}
