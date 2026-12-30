"use client";

import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useFormStatus } from "react-dom";

import type { FormState } from "@/lib/form-state";

type Common = { name: string; label: string; hint?: ReactNode; error?: string; optional?: boolean };

/** A label, a control, and whatever there is to say about them, tied together for screen readers. */
function Labelled({
  label,
  hint,
  error,
  optional,
  children,
}: Omit<Common, "name"> & {
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-[0.9375rem] text-muted">
          {hint}
        </p>
      )}
      <div className="mt-1.5">
        {children({ id, "aria-describedby": described || undefined, "aria-invalid": error ? true : undefined })}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-[0.9375rem] text-alarm">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  optional,
  required = !optional,
  ...input
}: Common & ComponentProps<"input">) {
  return (
    <Labelled {...{ label, hint, error, optional }}>
      {(props) => <input {...input} {...props} required={required} className="field" />}
    </Labelled>
  );
}

export function TextArea({
  label,
  hint,
  error,
  optional,
  required = !optional,
  className = "",
  ...input
}: Common & ComponentProps<"textarea">) {
  return (
    <Labelled {...{ label, hint, error, optional }}>
      {(props) => <textarea {...input} {...props} required={required} className={`field ${className}`} />}
    </Labelled>
  );
}

export function Select({
  label,
  hint,
  error,
  optional,
  options,
  ...input
}: Common & ComponentProps<"select"> & { options: { value: string; label: string }[] }) {
  return (
    <Labelled {...{ label, hint, error, optional }}>
      {(props) => (
        // A new key makes React use the new default after the form was sent back.
        <select key={String(input.defaultValue)} {...input} {...props} className="field">
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Labelled>
  );
}

export function Checkbox({ label, hint, error, ...input }: Common & ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="flex items-baseline gap-2.5 font-medium">
        <input
          {...input}
          id={id}
          type="checkbox"
          aria-describedby={hint || error ? `${id}-hint` : undefined}
          className="size-4 translate-y-0.5 accent-accent"
        />
        {label}
      </label>
      {(hint || error) && (
        <p id={`${id}-hint`} className={`pl-6.5 text-[0.9375rem] ${error ? "text-alarm" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

/** `busy` replaces the label while the form is on its way. */
export function SubmitButton({
  children,
  busy,
  pending = false,
}: {
  children: ReactNode;
  busy: string;
  pending?: boolean;
}) {
  const isBusy = useFormStatus().pending || pending;
  return (
    <button type="submit" disabled={isBusy} className="button">
      {isBusy ? busy : children}
    </button>
  );
}

/**
 * Runs once for each `cause`. Next.js keeps pages in the background and runs every effect again when one
 * of them comes back, and by then nobody wants the cursor to jump.
 */
function useOnce(cause: unknown, effect: () => void) {
  const handled = useRef<unknown>(null);
  useEffect(() => {
    if (handled.current === cause) return;
    handled.current = cause;
    effect();
  });
}

/** What went wrong. Read out when it appears, and the first field to fix gets the cursor. */
export function FormError({ state }: { state: FormState }) {
  const message = useRef<HTMLParagraphElement>(null);
  useOnce(state, () => {
    message.current?.closest("form")?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  });
  return (
    <p ref={message} role="alert" className="text-alarm empty:hidden">
      {state.error}
    </p>
  );
}

/** The note that replaces a form once it was sent. It takes the cursor, which the form had. */
export function FormDone({ children }: { children: ReactNode }) {
  const note = useRef<HTMLDivElement>(null);
  useOnce(true, () => note.current?.focus());
  return (
    <div ref={note} tabIndex={-1} role="status" className="border-l-2 border-accent pl-4 outline-none">
      {children}
    </div>
  );
}

const never = () => () => {};

/** Fields nobody types into: an id for this form, where the visitor came from, and a trap for robots. */
export function HiddenFields({ withSource = false }: { withSource?: boolean }) {
  const [makeId] = useState(() => {
    let id: string | undefined;
    // Only available over https and on localhost.
    return () => (id ??= globalThis.crypto?.randomUUID?.() ?? "");
  });
  const id = useSyncExternalStore(never, makeId, () => "");
  const source = useSyncExternalStore(never, readSource, () => "");
  return (
    <>
      <input type="hidden" name="request_id" value={id} />
      {withSource && <input type="hidden" name="came_from" value={source} />}
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label>
          Leave this empty
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
    </>
  );
}

/** The site that linked here, if it was another one. */
function readSource() {
  const { referrer } = document;
  return referrer && new URL(referrer).origin !== location.origin ? referrer : "";
}
