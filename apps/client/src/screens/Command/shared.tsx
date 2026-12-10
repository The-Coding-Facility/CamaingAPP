import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.js";
import { ErrorBanner } from "../../components/ErrorBanner.js";
import { errorText } from "../../state/session.js";

/** A query plus a mutation that refreshes it; errors shown in one banner. */
export function useAdminData<T>(key: QueryKey, load: () => Promise<T>) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: key, queryFn: load });
  const m = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn(), onSettled: () => qc.invalidateQueries({ queryKey: key }) });
  return { data: q.data, loading: q.isLoading, run: (fn: () => Promise<unknown>) => m.mutate(fn), busy: m.isPending, error: q.error ?? m.error };
}

export function AdminError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  return error ? <ErrorBanner message={errorText(error, t)} /> : null;
}

/** A button that asks first. */
export function ConfirmButton({ label, text, danger, disabled, onConfirm, children }: { label: string; text: string; danger?: boolean; disabled?: boolean; onConfirm(): void; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="wf-btn wf-btn-ghost" style={danger ? { color: "var(--wf-accent)" } : undefined} disabled={disabled} onClick={() => setOpen(true)}>
        {children ?? label}
      </button>
      <ConfirmDialog
        open={open}
        title={label}
        text={text}
        confirmLabel={label}
        onConfirm={() => {
          setOpen(false);
          onConfirm();
        }}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

export function Loading() {
  const { t } = useTranslation();
  return <p className="wf-kicker wf-blink">{t("common.loading")}</p>;
}
