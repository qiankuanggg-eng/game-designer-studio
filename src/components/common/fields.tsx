import { AlertCircle } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Form fields with inline validation. Errors render next to the field with an
 * icon and text (never colour alone) and are wired via aria-describedby.
 */

function FieldShell({
  id,
  label,
  hint,
  errors,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  errors: readonly string[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && errors.length === 0 && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {errors.length > 0 && (
        <ul id={`${id}-err`} className="flex flex-col gap-0.5">
          {errors.map((e) => (
            <li key={e} className="flex items-start gap-1 text-xs text-destructive">
              <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
              <span>{e}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const describedBy = (id: string, hasErr: boolean, hasHint: boolean) =>
  hasErr ? `${id}-err` : hasHint ? `${id}-hint` : undefined;

export function TextField({
  label,
  value,
  onCommit,
  errors = [],
  hint,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  errors?: readonly string[];
  hint?: ReactNode;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} errors={errors} {...(className ? { className } : {})}>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        aria-invalid={errors.length > 0 || undefined}
        aria-describedby={describedBy(id, errors.length > 0, !!hint)}
        onChange={(e) => onCommit(e.target.value)}
      />
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  value,
  onCommit,
  rows = 3,
  hint,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  rows?: number;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} errors={[]}>
      <Textarea id={id} rows={rows} value={value} aria-describedby={describedBy(id, false, !!hint)} onChange={(e) => onCommit(e.target.value)} />
    </FieldShell>
  );
}

/**
 * Number input that keeps a local draft so intermediate text ("0.", "-") can be
 * typed. Finite values are committed immediately; non-numeric text shows a
 * local error and is not committed. Range problems come from domain validation
 * via `errors`.
 */
export function NumberField({
  label,
  value,
  onCommit,
  errors = [],
  hint,
  step = "any",
  min,
  max,
  suffix,
  className,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
  errors?: readonly string[];
  hint?: ReactNode;
  step?: number | "any";
  min?: number;
  max?: number;
  suffix?: string;
  className?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(() => (Number.isFinite(value) ? String(value) : ""));
  const [localError, setLocalError] = useState<string | null>(null);

  // Sync when the stored value changes from elsewhere (undo, other field, reset).
  useEffect(() => {
    setDraft((d) => (Number(d) === value && d.trim() !== "" ? d : Number.isFinite(value) ? String(value) : ""));
    setLocalError(null);
  }, [value]);

  const all = localError ? [localError, ...errors] : errors;
  return (
    <FieldShell id={id} label={label} hint={hint} errors={all} {...(className ? { className } : {})}>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          type="text"
          value={draft}
          aria-invalid={all.length > 0 || undefined}
          aria-describedby={describedBy(id, all.length > 0, !!hint)}
          data-step={step}
          {...(min !== undefined ? { "data-min": min } : {})}
          {...(max !== undefined ? { "data-max": max } : {})}
          className={cn("tabular-nums", suffix && "pr-10")}
          onChange={(e) => {
            const text = e.target.value;
            setDraft(text);
            const n = text.trim() === "" ? Number.NaN : Number(text);
            if (Number.isFinite(n)) {
              setLocalError(null);
              onCommit(n);
            } else setLocalError(t("Enter a number."));
          }}
          onBlur={() => {
            if (localError) {
              setDraft(Number.isFinite(value) ? String(value) : "");
              setLocalError(null);
            }
          }}
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground" aria-hidden>
            {suffix}
          </span>
        )}
      </div>
    </FieldShell>
  );
}
