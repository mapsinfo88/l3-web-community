import { describe, expect, it } from "vitest";
import {
  backendComponentPaths,
  resolveBackendComponent
} from "../backendComponents";
describe("backend component registry", () => {
  it("never exposes the commercial mapping console to backend routes", () => {
    expect(backendComponentPaths()).not.toContain(
      "/src/modules/lowcode/mapping/index.vue"
    );
    expect(
      resolveBackendComponent("/src/modules/lowcode/mapping/index.vue")
    ).toBeUndefined();
  });
  it("resolves a public backend component", () => {
    expect(resolveBackendComponent("/src/views/login/index.vue")).toBeTypeOf(
      "function"
    );
  });
  it("rejects empty or unknown component paths", () => {
    expect(resolveBackendComponent(undefined)).toBeUndefined();
    expect(resolveBackendComponent("/src/private/missing.vue")).toBeUndefined();
  });
});
