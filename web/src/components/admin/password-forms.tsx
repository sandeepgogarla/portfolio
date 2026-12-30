"use client";

import { changePassword, signIn } from "@/app/admin/actions";

import { FormError, SubmitButton, TextField } from "../form";
import { DoneNote } from "./done-note";
import { useSend } from "./use-send";

/**
 * Next.js keeps this page in the background. The password should not stay there with it. During development
 * React also rehearses leaving, and then the form is still there a moment later.
 */
function emptyOnLeaving(form: HTMLFormElement) {
  return () => queueMicrotask(() => form.checkVisibility() || form.reset());
}

export function SignInForm() {
  const { state, pending, onSubmit } = useSend(signIn);
  return (
    <form ref={emptyOnLeaving} onSubmit={onSubmit} className="grid gap-5">
      <TextField
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        error={state.fields?.password}
      />
      <FormError state={state} />
      <div>
        <SubmitButton busy="Signing in" pending={pending}>
          Sign in
        </SubmitButton>
      </div>
    </form>
  );
}

export function ChangePasswordForm() {
  const { state, pending, onSubmit } = useSend(changePassword);
  return (
    <form ref={emptyOnLeaving} onSubmit={onSubmit} className="grid gap-5">
      <TextField
        name="password"
        type="password"
        label="Password you use now"
        autoComplete="current-password"
        error={state.fields?.password}
      />
      <TextField
        name="new_password"
        type="password"
        label="New password"
        hint="12 characters or more. A few random words work well."
        autoComplete="new-password"
        minLength={12}
        error={state.fields?.new_password}
      />
      <FormError state={state} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SubmitButton busy="Changing password" pending={pending}>
          Change password
        </SubmitButton>
        <DoneNote>{state.done}</DoneNote>
      </div>
    </form>
  );
}
