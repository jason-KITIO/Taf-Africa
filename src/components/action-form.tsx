"use client";

import { createContext, startTransition, useContext, useEffect, useRef } from "react";

const PendingContext = createContext(false);

/** True while the surrounding ActionForm waits for its server action. */
export function useActionPending() {
  return useContext(PendingContext);
}

/**
 * A form for useActionState that keeps what the user typed.
 *
 * React 19 resets every `<form action={…}>` after the action runs, even when the action
 * returns a validation error, so the user loses the whole form. This submits through
 * onSubmit instead, so nothing is reset unless `resetKey` changes to a truthy value
 * (pass the state on success for forms that should clear, e.g. « ajouter un élément »).
 */
export function ActionForm({
  action,
  pending,
  resetKey,
  children,
  ...props
}: Omit<React.ComponentProps<"form">, "action" | "onSubmit" | "ref"> & {
  action: (formData: FormData) => void;
  pending: boolean;
  resetKey?: unknown;
}) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetKey) ref.current?.reset();
  }, [resetKey]);

  return (
    <PendingContext value={pending}>
      <form
        {...props}
        ref={ref}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending) return;
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const formData = new FormData(event.currentTarget, submitter);
          startTransition(() => action(formData));
        }}
      >
        {children}
      </form>
    </PendingContext>
  );
}
