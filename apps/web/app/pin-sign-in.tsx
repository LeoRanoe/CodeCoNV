"use client";

import { Loader2, LogIn } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/lib/i18n";

/** Sign-in for contractor and client accounts that CODECO created with a name and a PIN. */
export function PinSignIn({ client, signedIn }: { client: SupabaseClient; signedIn: () => void }) {
  const { text, locale } = useLanguage();
  const [loginName, setLoginName] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (loginName.trim().length < 2) return setError(text("Enter your name.", "Vul je naam in."));
    if (!/^[0-9]{4,8}$/.test(pin)) return setError(text("The PIN has 4 to 8 digits.", "De pincode heeft 4 tot 8 cijfers."));
    setBusy(true);
    try {
      const response = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ loginName: loginName.trim(), pin }),
      });
      const body = await response.json().catch(() => null) as { tokenHash?: string; error?: string; lockedUntil?: string | null } | null;
      if (!response.ok || !body?.tokenHash) {
        const until = body?.lockedUntil
          ? new Date(body.lockedUntil).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: "America/Paramaribo" })
          : "";
        setError(
          body?.error === "invalid" ? text("The name or PIN is incorrect.", "Naam of pincode is onjuist.")
          : body?.error === "locked" ? text(`Too many wrong PINs. Try again after ${until}.`, `Te vaak een verkeerde pincode. Probeer het opnieuw na ${until}.`)
          : body?.error === "rate_limited" ? text("Too many attempts from this device. Wait 15 minutes.", "Te veel pogingen vanaf dit apparaat. Wacht 15 minuten.")
          : body?.error === "blocked" ? text("This account is blocked. Ask CODECO for a new PIN.", "Dit account is geblokkeerd. Vraag CODECO om een nieuwe pincode.")
          : body?.error === "inactive" ? text("This account has no access at the moment. Contact CODECO.", "Dit account heeft op dit moment geen toegang. Neem contact op met CODECO.")
          : text("Signing in did not work. Try again.", "Aanmelden is niet gelukt. Probeer het opnieuw."),
        );
        setPin("");
        return;
      }
      const verified = await client.auth.verifyOtp({ token_hash: body.tokenHash, type: "email" });
      if (verified.error) throw verified.error;
      signedIn();
    } catch {
      setError(text("The server cannot be reached. Check the connection and try again.", "De server is niet bereikbaar. Controleer de verbinding en probeer het opnieuw."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="access-form" onSubmit={(event) => void submit(event)} noValidate>
      <label className="form-field"><span>{text("Name", "Naam")}</span>
        <input autoComplete="username" autoCapitalize="words" value={loginName} onChange={(event) => setLoginName(event.target.value)} maxLength={60} />
      </label>
      <label className="form-field"><span>{text("PIN", "Pincode")}</span>
        <input className="pin-input" type="password" inputMode="numeric" autoComplete="current-password" pattern="[0-9]*" maxLength={8} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} />
      </label>
      {error ? <p className="access-message error" role="alert">{error}</p> : null}
      <button className="ui-button ui-button--primary ui-button--lg access-submit" type="submit" disabled={busy}>{busy ? <Loader2 className="spin" size={16} /> : <LogIn size={16} />}{text("Sign in", "Aanmelden")}</button>
    </form>
  );
}
