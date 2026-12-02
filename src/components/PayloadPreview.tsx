"use client";

import { useEffect, useRef } from "react";
import type { AiRequest } from "@/lib/ai-contract";
import { CloseIcon, LockIcon } from "./Icons";

type Props = {
  open: boolean;
  payload: AiRequest | null;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
};

export function PayloadPreview({ open, payload, onCancel, onConfirm, busy }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open || !payload) return null;

  const count = payload.findings.length;
  const json = JSON.stringify(payload, null, 2);

  return (
    <div
      className="modalOverlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="payload-title">
        <div className="modalHead">
          <div>
            <h2 className="modalTitle" id="payload-title">
              Review the AI payload
            </h2>
            <p className="modalSub">
              {count} aggregated {count === 1 ? "alert" : "alerts"} · maximum 10 · no product names
            </p>
          </div>
          <button
            type="button"
            className="modalClose"
            onClick={onCancel}
            ref={closeRef}
            aria-label="Close payload preview"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="modalBody">
          <p className="privacyNote">
            <LockIcon />
            <span>
              This is everything that will be sent. It contains an anonymous finding reference, the
              alert type, and computed numbers only — no SKU, product name, file name, or row
              number. Your CSV files stay in this tab.
            </span>
          </p>
          <pre className="payload">{json}</pre>
        </div>

        <div className="modalFoot">
          <span className="modalFootNote">
            If the AI is unavailable, the app keeps working with rule-based triage.
          </span>
          <button type="button" className="btn btnGhost btnSmall" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btnPrimary btnSmall" onClick={onConfirm} disabled={busy}>
            {busy ? "Sending…" : "Send to AI triage"}
          </button>
        </div>
      </div>
    </div>
  );
}
