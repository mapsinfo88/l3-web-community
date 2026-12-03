import type { FormField, FormSchema } from "@/api/metaForm";
export function fieldsInOrder(schema: FormSchema): FormField[] {
  return schema.fields
    .map((field, index) => ({ field, index }))
    .sort((a, b) => a.index - b.index)
    .map(entry => entry.field);
}
export function normalizeString(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}
export function encodeMultiselect(
  values: readonly unknown[] | null | undefined
): string {
  return (values ?? []).map(normalizeString).filter(Boolean).join(",");
}
export function switchValue(value: unknown): "0" | "1" {
  const normalized = normalizeString(value);
  if (value === true || normalized === "1") return "1";
  if (value === false || normalized === "0") return "0";
  throw new TypeError("Switch value must be boolean, 1 or 0");
}
export function writeSwitch(
  values: Record<string, string>,
  key: string,
  enabled: boolean
): Record<string, string> {
  return { ...values, [key]: enabled ? "1" : "0" };
}
export function optionalFieldAttributes(field: FormField) {
  return {
    required: field.required === true,
    placeholder: normalizeString(field.hint),
    multiline: field.multiline === true,
    maxLength: field.maxLength,
    options: [...(field.options ?? [])]
  };
}
export function normalizeFormValues(
  schema: FormSchema,
  input: Record<string, unknown>
): Record<string, string> {
  const output: Record<string, string> = {};
  for (const field of fieldsInOrder(schema)) {
    if (!Object.prototype.hasOwnProperty.call(input, field.key)) continue;
    const value = input[field.key];
    output[field.key] =
      field.type === "switch"
        ? switchValue(value)
        : field.type === "multiselect"
          ? encodeMultiselect(
              Array.isArray(value)
                ? value
                : normalizeString(value).split(",").filter(Boolean)
            )
          : normalizeString(value);
  }
  return output;
}
