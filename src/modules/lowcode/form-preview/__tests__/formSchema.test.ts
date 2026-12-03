import { describe, expect, it } from "vitest";
import type { FormSchema } from "@/api/metaForm";
import {
  encodeMultiselect,
  fieldsInOrder,
  normalizeFormValues,
  normalizeString,
  optionalFieldAttributes,
  switchValue,
  writeSwitch
} from "@/modules/lowcode/form-preview/formSchema";
const schema: FormSchema = {
  formId: "example",
  title: "Example",
  fields: [
    { key: "note", type: "text", label: "Note", maxLength: 80 },
    { key: "tags", type: "multiselect", label: "Tags" },
    { key: "enabled", type: "switch", label: "Enabled" },
    {
      key: "title",
      type: "text",
      label: "Title",
      required: true,
      hint: "  Hint  "
    }
  ]
};
describe("form schema consumer", () => {
  it("preserves field declaration order without mutating the schema", () => {
    const original = [...schema.fields];
    expect(fieldsInOrder(schema).map(field => field.key)).toEqual([
      "note",
      "tags",
      "enabled",
      "title"
    ]);
    expect(schema.fields).toEqual(original);
  });
  it("normalizes strings by trimming and maps nullish values to empty", () => {
    expect(normalizeString("  value  ")).toBe("value");
    expect(normalizeString(12)).toBe("12");
    expect(normalizeString(null)).toBe("");
    expect(normalizeString(undefined)).toBe("");
  });
  it("encodes multiselect arrays as trimmed comma-separated strings", () => {
    expect(encodeMultiselect([" a ", "", "b"])).toBe("a,b");
    expect(encodeMultiselect([])).toBe("");
    expect(encodeMultiselect(null)).toBe("");
    expect(normalizeFormValues(schema, { tags: "a, b" }).tags).toBe("a,b");
  });
  it("uses only 1 and 0 for switch values", () => {
    expect(switchValue(true)).toBe("1");
    expect(switchValue("1")).toBe("1");
    expect(switchValue(false)).toBe("0");
    expect(switchValue(0)).toBe("0");
    expect(() => switchValue("yes")).toThrow(TypeError);
    expect(writeSwitch({ note: "x" }, "enabled", true)).toEqual({
      note: "x",
      enabled: "1"
    });
    expect(writeSwitch({ enabled: "1" }, "enabled", false).enabled).toBe("0");
  });
  it("omits absent values and supplies explicit defaults for optional attributes", () => {
    const attributes = optionalFieldAttributes(schema.fields[1]);
    expect(attributes).toEqual({
      required: false,
      placeholder: "",
      multiline: false,
      maxLength: undefined,
      options: []
    });
    expect(optionalFieldAttributes(schema.fields[3]).placeholder).toBe("Hint");
  });
  it("normalizes present values in schema order and leaves absent fields absent", () => {
    const output = normalizeFormValues(schema, {
      title: "  Example title ",
      enabled: true,
      tags: [" a ", "b"],
      ignored: "x"
    });
    expect(Object.keys(output)).toEqual(["tags", "enabled", "title"]);
    expect(output).toEqual({
      tags: "a,b",
      enabled: "1",
      title: "Example title"
    });
    expect(output).not.toHaveProperty("note");
    expect(output).not.toHaveProperty("ignored");
  });
});
