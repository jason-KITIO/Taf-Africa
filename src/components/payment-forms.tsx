"use client";

import { useActionState } from "react";
import { payCommissionAction } from "@/app/actions/billing";
import { SubmitButton } from "@/components/forms";
import type { ActionResult } from "@/lib/types";

const initialState: ActionResult = { ok: true, message: "" };

export function PayCommissionButton({ commissionId }: { commissionId: string }) {
  const [state, action] = useActionState(payCommissionAction, initialState);
  return (
    <form action={action} className="flex flex-col items-end gap-1.5">
      <input type="hidden" name="commissionId" value={commissionId} />
      <SubmitButton variant="secondary">Régler</SubmitButton>
      {!state.ok && state.message ? <p className="max-w-60 text-right text-[13px] text-red-700">{state.message}</p> : null}
    </form>
  );
}
