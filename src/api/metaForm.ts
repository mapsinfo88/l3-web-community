import { callApi } from "@/api/adapters/client";
import type { Outcome } from "@/api/adapters/envelope";
export type FormFieldType =
  | "text"
  | "number"
  | "select"
  | "multiselect"
  | "datetime"
  | "date"
  | "switch"
  | "photo"
  | "video"
  | "location";
export interface FormFieldOption {
  value: string;
  label: string;
}
export interface FormField {
  key: string;
  type: FormFieldType;
  label: string;
  required?: boolean;
  hint?: string;
  multiline?: boolean;
  maxLength?: number;
  unit?: string;
  min?: number;
  max?: number;
  decimals?: number;
  minCount?: number;
  maxCount?: number;
  autoFillFromGps?: boolean;
  options?: FormFieldOption[];
}
export interface FormSchema {
  formId: string;
  title: string;
  fields: FormField[];
}
export function metaFormIds(signal?: AbortSignal): Promise<Outcome<string[]>> {
  return callApi<string[]>(
    {
      opId: "system.meta.forms",
      method: "get",
      path: "/meta/forms",
      signal
    },
    "array"
  );
}
export function metaFormSchema(
  formId: string,
  signal?: AbortSignal
): Promise<Outcome<FormSchema>> {
  return callApi<FormSchema>(
    {
      opId: "system.meta.form.get",
      method: "get",
      path: `/meta/forms/${encodeURIComponent(formId)}`,
      signal
    },
    "object"
  );
}
