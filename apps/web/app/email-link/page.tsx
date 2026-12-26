"use client";

// The page that links in our sign-in emails open: "confirm your email" and
// "choose a new password". Firebase adds the code to the address. It is told to
// use this page by deploy/email-links.sh.

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import BusyLabel from "@/components/BusyLabel";
import AuthPage from "@/components/AuthPage";
import ScreenLoading from "@/components/ScreenLoading";
import { Field, buttonPrimary } from "@/components/ui";
import { auth } from "@/lib/firebase";
import { PASSWORD_MIN_LENGTH, PASSWORD_RULE, signInMessage } from "@/lib/sign-in-errors";

export default function EmailLinkPage() {
  return (
    <Suspense fallback={<ScreenLoading label="Opening your link" />}>
      <EmailLink />
    </Suspense>
  );
}

function EmailLink() {
  const params = useSearchParams();
  const mode = params.get("mode") ?? "";
  const code = params.get("oobCode") ?? "";
  if (code && mode === "resetPassword") return <NewPassword code={code} />;
  if (code && mode in CONFIRM) return <Confirm code={code} {...CONFIRM[mode as keyof typeof CONFIRM]} />;
  return <AuthPage title="This link is incomplete" note="Open it again from the email, or copy the whole address."><BackToLogin /></AuthPage>;
}

const CONFIRM = {
  verifyEmail: {
    title: "Confirm your email",
    note: "One click and your email address is confirmed.",
    button: "Confirm my email",
    done: "Your email is confirmed",
    next: "Go back to the page where you made your account and select “I verified my email”.",
  },
  verifyAndChangeEmail: {
    title: "Confirm your new email",
    note: "You will log in with this address from now on.",
    button: "Use this email",
    done: "Your email is changed",
    next: "Log in with your new email address.",
  },
  recoverEmail: {
    title: "Get your old email back",
    note: "Use this if you did not ask to change the email you log in with.",
    button: "Undo the change",
    done: "Your old email is back",
    next: "Someone may know your password, so choose a new one now: select “Forgot your password?” when you log in.",
  },
};

// Waits for a click, because some email programs open links by themselves to
// check them. That would use up the code before the person arrives.
function Confirm({ code, title, note, button, done, next }: { code: string } & (typeof CONFIRM)["verifyEmail"]) {
  const [state, setState] = useState<"ready" | "busy" | "done">("ready");
  const [error, setError] = useState("");

  async function confirm() {
    setState("busy");
    setError("");
    try {
      await applyActionCode(auth, code);
      setState("done");
    } catch (err) {
      setError(signInMessage(err, "Could not confirm this. Try again."));
      setState("ready");
    }
  }

  if (state === "done") return <AuthPage title={done} note={next}><BackToLogin /></AuthPage>;
  return (
    <AuthPage title={title} note={note}>
      <button type="button" className={`${buttonPrimary} w-full`} disabled={state === "busy"} onClick={confirm}>
        <BusyLabel busy={state === "busy"} label="Please wait">{button}</BusyLabel>
      </button>
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      <BackToLogin />
    </AuthPage>
  );
}

function NewPassword({ code }: { code: string }) {
  const [email, setEmail] = useState("");
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [state, setState] = useState<"ready" | "busy" | "done">("ready");
  const [error, setError] = useState("");

  // Checking the code does not use it up. It also tells us whose password it is.
  useEffect(() => {
    let current = true;
    verifyPasswordResetCode(auth, code).then(
      (address) => { if (current) setEmail(address); },
      (err) => { if (current) setLinkError(signInMessage(err, "Could not open this link. Check your connection and try again.")); }
    );
    return () => { current = false; };
  }, [code]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password !== again) {
      setError("The two passwords are not the same.");
      return;
    }
    setState("busy");
    setError("");
    try {
      await confirmPasswordReset(auth, code, password);
      setState("done");
    } catch (err) {
      setError(signInMessage(err, "Could not save the new password. Try again."));
      setState("ready");
    }
  }

  if (linkError) {
    return (
      <AuthPage title="This link does not work" note={linkError}>
        <Link href="/forgot-password" className={`${buttonPrimary} w-full`}>Send a new link</Link>
        <BackToLogin />
      </AuthPage>
    );
  }
  if (state === "done") {
    return (
      <AuthPage title="Your new password is saved" note={`Use it the next time you log in as ${email}.`}>
        <Link href="/login" className={`${buttonPrimary} w-full`}>Log in</Link>
      </AuthPage>
    );
  }
  if (!email) return <ScreenLoading label="Checking your link" />;
  return (
    <AuthPage title="Choose a new password" note={<>For <span className="font-medium text-main">{email}</span></>}>
      <form onSubmit={save} className="flex flex-col gap-4">
        {/* Hidden, so password managers save the password under the right email. */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <Field label="New password" hint={PASSWORD_RULE}>
          <input className="field" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        <Field label="New password again">
          <input className="field" type="password" autoComplete="new-password" value={again} onChange={(event) => setAgain(event.target.value)} required />
        </Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button className={buttonPrimary} disabled={state === "busy"}><BusyLabel busy={state === "busy"} label="Saving">Save password</BusyLabel></button>
      </form>
      <BackToLogin />
    </AuthPage>
  );
}

function BackToLogin() {
  return <p className="mt-6 text-sm text-muted"><Link href="/login" className="text-main underline">Return to log in</Link></p>;
}
