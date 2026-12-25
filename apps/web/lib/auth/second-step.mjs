/**
 * Whether this session still owes the authenticator code: the account has a confirmed authenticator and the session was
 * opened with the password alone. Read from the session itself, so it is known before anything is shown.
 */
export function owesSecondStep(session) {
  const confirmed = session?.user?.factors?.some((factor) => factor.status === "verified");
  if (!confirmed) return false;
  try {
    const payload = session.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).aal !== "aal2";
  } catch {
    return true;
  }
}
