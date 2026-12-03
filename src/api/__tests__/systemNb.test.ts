import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import {
  systemDeptGet,
  systemDeptSave,
  systemDeptDisable,
  systemDeptTree,
  systemGroupDelete,
  systemGroupGet,
  systemGroupList,
  systemGroupMemberAdd,
  systemGroupMemberRemove,
  systemGroupMembers,
  systemGroupMenus,
  systemGroupMenusSave,
  systemGroupSave,
  systemMenuTree,
  systemPostDisable,
  systemPostList,
  systemPostSave,
  systemProfileChangePwd,
  systemProfileGet,
  systemProfileUpdate,
  systemRoleTree,
  systemUserDisable,
  systemUserList,
  systemUserResetPwd,
  systemUserSave
} from "../system";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { isFailure } from "@/api/adapters/envelope";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item ?? {})) {
        if (method !== "parameters" && op?.operationId === opId)
          return { ...op, __method: method };
      }
    }
  }
  return undefined;
}
const ENDPOINTS = [
  {
    opId: "system.dept.tree",
    method: "get",
    path: "/vdms/system/dept/tree",
    read: true
  },
  {
    opId: "system.user.list",
    method: "get",
    path: "/vdms/system/user/list",
    read: true
  },
  {
    opId: "system.user.save",
    method: "post",
    path: "/vdms/system/user/save",
    read: false
  },
  {
    opId: "system.user.disable",
    method: "post",
    path: "/vdms/system/user/disable",
    read: false
  },
  {
    opId: "system.user.resetPwd",
    method: "post",
    path: "/vdms/system/user/resetPwd",
    read: false
  },
  {
    opId: "system.role.tree",
    method: "get",
    path: "/vdms/system/role/tree",
    read: true
  },
  {
    opId: "system.profile.get",
    method: "get",
    path: "/vdms/system/profile/get",
    read: true
  },
  {
    opId: "system.profile.update",
    method: "post",
    path: "/vdms/system/profile/update",
    read: false
  },
  {
    opId: "system.profile.changePwd",
    method: "post",
    path: "/vdms/system/profile/changePwd",
    read: false
  }
];
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("NB-SYS 九条端点钉回契约", () => {
  it("operationId / 方法 / 路径逐条一致", () => {
    for (const expected of ENDPOINTS) {
      const op = operation(expected.opId);
      expect(op, `${expected.opId} 不在契约里`).toBeTruthy();
      expect(op.__method).toBe(expected.method);
      const paths = new Set<string>();
      for (const doc of contractDocs) {
        for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
          if (item?.[expected.method]?.operationId === expected.opId)
            paths.add(path);
        }
      }
      expect([...paths]).toEqual([expected.path]);
    }
  });
  it("读接口登记只读策略，写接口登记写策略且不重试", () => {
    for (const expected of ENDPOINTS) {
      expect(registeredOperations(), `${expected.opId} 未登记`).toContain(
        expected.opId
      );
      const policy = policyFor(expected.opId);
      expect(policy.readonlyOp, expected.opId).toBe(expected.read);
      if (expected.read) {
        expect(policy.retries, expected.opId).toBeGreaterThan(0);
        expect(policy.dedupe, expected.opId).toBe(true);
      } else {
        expect(policy.retries, expected.opId).toBe(0);
      }
    }
  });
  it("写接口在契约里是 application/json，且人员/资料 schema 没有口令字段", () => {
    for (const opId of [
      "system.user.save",
      "system.profile.update",
      "system.profile.changePwd"
    ]) {
      const media = operation(opId).requestBody?.content ?? {};
      expect(Object.keys(media), opId).toEqual(["application/json"]);
    }
    const systemDoc = contractDocs.find((doc: any) =>
      String(doc?.info?.title ?? "").includes("System")
    );
    for (const schemaName of ["UserDTO", "UserProfile"]) {
      const props = Object.keys(
        systemDoc?.components?.schemas?.[schemaName]?.properties ?? {}
      );
      expect(props, schemaName).not.toEqual([]);
      expect(
        props.filter(name => /pwd|pass(word)?$/i.test(name)),
        `${schemaName} 不应有口令字段`
      ).toEqual([]);
    }
  });
});
describe("请求构建与结果归一", () => {
  it("部门树/角色树按裸数组判定", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: [], noData: false });
    await systemDeptTree();
    await systemRoleTree();
    expect(mocks.callApi.mock.calls.map(call => call[1])).toEqual([
      "array",
      "array"
    ]);
  });
  it("人员列表下发分页与去空格关键字，缺字段归一成空页", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: {},
      noData: false
    });
    const outcome = await systemUserList({
      page: 2,
      pageSize: 20,
      keyword: "  张  "
    });
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: "system.user.list",
        method: "get",
        path: "/system/user/list",
        query: { page: 2, pageSize: 20, keyword: "张" },
        signal: undefined
      },
      "object"
    );
    expect(outcome).toMatchObject({ ok: true, data: { total: 0, list: [] } });
    await systemUserList({ keyword: "   " });
    expect(mocks.callApi.mock.calls[1][0].query).toEqual({});
  });
  it("人员保存用 JSON body，userId 空缺时不发明新增语义", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { result: "success" },
      noData: false
    });
    const created = {
      username: "demo",
      realName: "张三",
      phone: null,
      deptId: null
    };
    await systemUserSave(created);
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "system.user.save",
      method: "post",
      path: "/system/user/save",
      json: created
    });
    await systemUserSave({ ...created, userId: "u1" });
    expect(mocks.callApi.mock.calls[1][0].json).toEqual({
      ...created,
      userId: "u1"
    });
    for (const call of mocks.callApi.mock.calls) {
      expect(Object.keys(call[0].json)).not.toContain("password");
      expect(Object.keys(call[0].json)).not.toContain("userpwd");
    }
  });
  it("停用走 query；重置口令的口令走 form（不拼 query，避免进访问日志）", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { result: "success" },
      noData: false
    });
    await systemUserDisable("u1");
    await systemUserResetPwd("u2", "Abc12345");
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "system.user.disable",
      method: "post",
      path: "/system/user/disable",
      query: { userId: "u1" }
    });
    expect(mocks.callApi.mock.calls[1][0]).toMatchObject({
      opId: "system.user.resetPwd",
      method: "post",
      path: "/system/user/resetPwd",
      form: { userId: "u2", newPassword: "Abc12345" }
    });
    expect(mocks.callApi.mock.calls[1][0].query).toBeUndefined();
  });
  it("资料裸对象：{} 归一成 null + noData；失败原样透传", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: true,
      data: {},
      noData: false
    });
    const empty = await systemProfileGet();
    expect(empty).toMatchObject({ ok: true, data: null, noData: true });
    mocks.callApi.mockResolvedValueOnce({
      ok: true,
      data: {
        userId: "u1",
        realName: "张三",
        phone: null,
        avatarUrl: ""
      },
      noData: false
    });
    const found = await systemProfileGet();
    expect(found).toMatchObject({ ok: true, data: { userId: "u1" } });
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "auth",
      message: "登录状态已失效",
      shape: "code_envelope",
      status: 401
    });
    const denied = await systemProfileGet();
    expect(denied).toMatchObject({ ok: false, kind: "auth" });
  });
  it("资料更新不发 userId、不带文件字段", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { result: "success" },
      noData: false
    });
    await systemProfileUpdate({ realName: "张三", phone: null });
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "system.profile.update",
      method: "post",
      path: "/system/profile/update",
      json: { realName: "张三", phone: null }
    });
    expect(mocks.callApi.mock.calls[0][0].json).not.toHaveProperty("userId");
    expect(mocks.callApi.mock.calls[0][0].json).not.toHaveProperty("avatarUrl");
  });
  it("自助改口令只发三个键，请求体必填项与契约一致", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: null,
      noData: true
    });
    await systemProfileChangePwd({
      userpwdOld: "old-secret",
      userpwdNew: "new-secret",
      userpwdReal: "new-secret"
    });
    const call = mocks.callApi.mock.calls[0][0];
    expect(call).toMatchObject({
      opId: "system.profile.changePwd",
      method: "post",
      path: "/system/profile/changePwd",
      json: {
        userpwdOld: "old-secret",
        userpwdNew: "new-secret",
        userpwdReal: "new-secret"
      }
    });
    expect(Object.keys(call.json).sort()).toEqual([
      "userpwdNew",
      "userpwdOld",
      "userpwdReal"
    ]);
    const schema =
      operation("system.profile.changePwd").requestBody?.content?.[
        "application/json"
      ]?.schema ?? {};
    expect(schema.required).toEqual([
      "userpwdOld",
      "userpwdNew",
      "userpwdReal"
    ]);
    const policy = policyFor("system.profile.changePwd");
    expect(policy).toMatchObject({ readonlyOp: false, retries: 0 });
  });
});
const ORG_ENDPOINTS = [
  {
    opId: "system.post.list",
    method: "get",
    path: "/vdms/system/post/list",
    read: true
  },
  {
    opId: "system.post.save",
    method: "post",
    path: "/vdms/system/post/save",
    read: false
  },
  {
    opId: "system.post.disable",
    method: "post",
    path: "/vdms/system/post/disable",
    read: false
  },
  {
    opId: "system.group.list",
    method: "get",
    path: "/vdms/system/group/list",
    read: true
  },
  {
    opId: "system.group.get",
    method: "get",
    path: "/vdms/system/group/get",
    read: true
  },
  {
    opId: "system.group.save",
    method: "post",
    path: "/vdms/system/group/save",
    read: false
  },
  {
    opId: "system.group.members",
    method: "get",
    path: "/vdms/system/group/members",
    read: true
  },
  {
    opId: "system.group.member.add",
    method: "post",
    path: "/vdms/system/group/member/add",
    read: false
  },
  {
    opId: "system.group.member.remove",
    method: "post",
    path: "/vdms/system/group/member/remove",
    read: false
  },
  {
    opId: "system.menu.tree",
    method: "get",
    path: "/vdms/system/menu/tree",
    read: true
  },
  {
    opId: "system.group.menus",
    method: "get",
    path: "/vdms/system/group/menus",
    read: true
  },
  {
    opId: "system.group.menus.save",
    method: "post",
    path: "/vdms/system/group/menus/save",
    read: false
  }
];
describe("NB-SYS-06/07/08 组织与权限 12 条端点", () => {
  it("operationId / 方法 / 路径逐条钉回契约", () => {
    for (const expected of ORG_ENDPOINTS) {
      const op = operation(expected.opId);
      expect(op, `${expected.opId} 不在契约里`).toBeTruthy();
      expect(op.__method).toBe(expected.method);
      const paths = new Set<string>();
      for (const doc of contractDocs) {
        for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
          if (item?.[expected.method]?.operationId === expected.opId)
            paths.add(path);
        }
      }
      expect([...paths]).toEqual([expected.path]);
    }
  });
  it("读接口可重试，写接口一律不重试", () => {
    for (const expected of ORG_ENDPOINTS) {
      expect(registeredOperations(), `${expected.opId} 未登记`).toContain(
        expected.opId
      );
      const policy = policyFor(expected.opId);
      expect(policy.readonlyOp, expected.opId).toBe(expected.read);
      expect(policy.retries, expected.opId).toBe(expected.read ? 1 : 0);
    }
  });
  it("组授权覆盖式保存保留空数组语义", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { result: "success", count: 0 },
      noData: false
    });
    await systemGroupMenusSave("g1", []);
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "system.group.menus.save",
      method: "post",
      path: "/system/group/menus/save",
      json: { groupId: "g1", menuIds: [] }
    });
    await systemGroupMenusSave("g1", ["1", "2"]);
    expect(mocks.callApi.mock.calls[1][0].json.menuIds).toEqual(["1", "2"]);
  });
  it("组/菜单/成员读接口按裸数组判定，关键字去空格", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: [], noData: false });
    await systemGroupList({ keyword: "  功能组  " });
    await systemMenuTree();
    await systemGroupMenus("g1");
    await systemGroupMembers("g1");
    expect(mocks.callApi.mock.calls.map(call => call[1])).toEqual([
      "array",
      "array",
      "array",
      "array"
    ]);
    expect(mocks.callApi.mock.calls[0][0].query).toEqual({ keyword: "功能组" });
    expect(mocks.callApi.mock.calls[2][0].query).toEqual({ groupId: "g1" });
    expect(mocks.callApi.mock.calls[3][0].query).toEqual({ groupId: "g1" });
    await systemGroupList({ keyword: "   " });
    expect(mocks.callApi.mock.calls[4][0].query).toBeUndefined();
  });
  it("groupType 是权限组管理页的过滤口径：非空才下发，空串与不传同为不过滤", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: [], noData: false });
    await systemGroupList({ groupType: "0" });
    await systemGroupList({ keyword: "  抢修  ", groupType: " 0 " });
    await systemGroupList({ groupType: "   " });
    await systemGroupList();
    const queries = mocks.callApi.mock.calls.map(call => call[0].query);
    expect(queries[0]).toEqual({ groupType: "0" });
    expect(queries[1]).toEqual({ keyword: "抢修", groupType: "0" });
    expect(queries[2]).toBeUndefined();
    expect(queries[3]).toBeUndefined();
  });
  it("组删除走 query groupIdString，多选拼逗号、空串不掺进列表", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: { result: "success" } });
    await systemGroupDelete(["a1", "  ", "b2"]);
    await systemGroupDelete([]);
    const [first, second] = mocks.callApi.mock.calls;
    expect(first[0]).toMatchObject({
      opId: "system.group.delete",
      method: "post",
      path: "/system/group/delete"
    });
    expect(first[0].query.groupIdString).toBe("a1,b2");
    expect(second[0].query.groupIdString).toBe("");
  });
  it("组详情 {} 与 null 都归一成查无", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: true,
      data: {},
      noData: false
    });
    expect(await systemGroupGet("g1")).toMatchObject({
      ok: true,
      data: null,
      noData: true
    });
    mocks.callApi.mockResolvedValueOnce({
      ok: true,
      data: null,
      noData: true
    });
    expect(await systemGroupGet("missing")).toMatchObject({
      ok: true,
      data: null,
      noData: true
    });
    mocks.callApi.mockResolvedValueOnce({
      ok: true,
      data: { groupId: "g1", groupName: "功能组" },
      noData: false
    });
    expect(await systemGroupGet("g1")).toMatchObject({
      ok: true,
      data: { groupId: "g1" },
      noData: false
    });
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "empty",
      message: "服务返回空响应",
      shape: "empty",
      status: 200
    });
    expect(await systemGroupGet("ghost")).toMatchObject({
      ok: true,
      data: null,
      noData: true
    });
  });
  it("岗位按部门取列表，不传部门时不发空 query", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: [], noData: false });
    await systemPostList();
    await systemPostList("d1");
    expect(mocks.callApi.mock.calls[0][0].query).toBeUndefined();
    expect(mocks.callApi.mock.calls[1][0].query).toEqual({ deptId: "d1" });
  });
  it("岗位/组/成员的写接口都用 JSON body，停用走 query", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { result: "success" },
      noData: false
    });
    const post = { postName: "岗位", deptId: "d1", parentPostId: null };
    await systemPostSave(post);
    await systemPostDisable("p1");
    await systemGroupSave({ groupName: "组", groupType: null });
    await systemGroupMemberAdd({
      groupId: "g1",
      memberId: "u1",
      memberType: "U"
    });
    await systemGroupMemberRemove({
      groupId: "g1",
      memberId: "u1",
      memberType: "U"
    });
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "system.post.save",
      method: "post",
      path: "/system/post/save",
      json: post
    });
    expect(mocks.callApi.mock.calls[1][0]).toMatchObject({
      opId: "system.post.disable",
      method: "post",
      path: "/system/post/disable",
      query: { postId: "p1" }
    });
    for (const call of mocks.callApi.mock.calls.slice(2)) {
      expect(call[0].json).toBeTruthy();
      expect(call[0].query).toBeUndefined();
    }
  });
});
const DEPT_WRITE_ENDPOINTS = [
  {
    opId: "system.dept.get",
    method: "get",
    path: "/vdms/system/dept/get",
    read: true
  },
  {
    opId: "system.dept.save",
    method: "post",
    path: "/vdms/system/dept/save",
    read: false
  },
  {
    opId: "system.dept.disable",
    method: "post",
    path: "/vdms/system/dept/disable",
    read: false
  }
];
describe("NB-SYS-05 部门写链 3 条端点", () => {
  it("operationId / 方法 / 路径逐条钉回契约", () => {
    for (const expected of DEPT_WRITE_ENDPOINTS) {
      const op = operation(expected.opId);
      expect(op, `${expected.opId} 不在契约里`).toBeTruthy();
      expect(op.__method).toBe(expected.method);
      const paths = new Set<string>();
      for (const doc of contractDocs) {
        for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
          if (item?.[expected.method]?.operationId === expected.opId)
            paths.add(path);
        }
      }
      expect([...paths]).toEqual([expected.path]);
    }
  });
  it("读接口可重试，写接口一律不重试", () => {
    for (const expected of DEPT_WRITE_ENDPOINTS) {
      expect(registeredOperations(), `${expected.opId} 未登记`).toContain(
        expected.opId
      );
      const policy = policyFor(expected.opId);
      expect(policy.readonlyOp, expected.opId).toBe(expected.read);
      expect(policy.retries, expected.opId).toBe(expected.read ? 1 : 0);
    }
  });
  it("DeptDTO.deptLevel 是只读字段：层级由后端推导，前端不发", () => {
    const systemDoc = contractDocs.find((doc: any) =>
      String(doc?.info?.title ?? "").includes("System")
    );
    const deptLevel =
      systemDoc?.components?.schemas?.DeptDTO?.properties?.deptLevel;
    expect(deptLevel).toMatchObject({ readOnly: true });
  });
  it("详情按 query id 取裸对象，{} 与 null 都归一成查无", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: true,
      data: { id: "dept-1", name: "一所", parentId: "0" },
      noData: false
    });
    expect(await systemDeptGet("dept-1")).toMatchObject({
      ok: true,
      data: { id: "dept-1" },
      noData: false
    });
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "system.dept.get",
      method: "get",
      path: "/system/dept/get",
      query: { id: "dept-1" }
    });
    expect(mocks.callApi.mock.calls[0][1]).toBe("object");
    mocks.callApi.mockResolvedValueOnce({ ok: true, data: {}, noData: false });
    expect(await systemDeptGet("ghost")).toMatchObject({
      ok: true,
      data: null,
      noData: true
    });
    mocks.callApi.mockResolvedValueOnce({ ok: true, data: null, noData: true });
    expect(await systemDeptGet("ghost")).toMatchObject({
      ok: true,
      data: null,
      noData: true
    });
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "auth",
      message: "登录状态已失效",
      shape: "code_envelope",
      status: 401
    });
    expect(await systemDeptGet("dept-1")).toMatchObject({
      ok: false,
      kind: "auth"
    });
  });
  it("200 + 空响应体按查无归一，其余失败不动", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "empty",
      message: "服务返回空响应",
      shape: "empty",
      status: 200
    });
    expect(await systemDeptGet("ghost")).toMatchObject({
      ok: true,
      data: null,
      noData: true,
      shape: "empty"
    });
    for (const failure of [
      {
        ok: false,
        kind: "network",
        message: "网络异常",
        shape: "transport",
        status: 0
      },
      {
        ok: false,
        kind: "http",
        message: "请求失败（HTTP 500）",
        shape: "empty",
        status: 500
      }
    ] as const) {
      mocks.callApi.mockResolvedValueOnce(failure);
      expect(await systemDeptGet("dept-1")).toMatchObject({
        ok: false,
        kind: failure.kind
      });
    }
  });
  it("保存发 JSON body（不发 deptLevel），停用走 query deptId", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { result: "success" },
      noData: false
    });
    const payload = {
      name: "二所",
      parentId: "dept-1",
      code: "BM2001",
      description: null,
      deptType: null,
      districtId: null,
      disabled: false,
      orderNo: 3
    };
    await systemDeptSave(payload);
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "system.dept.save",
      method: "post",
      path: "/system/dept/save",
      json: payload
    });
    expect(mocks.callApi.mock.calls[0][0].json).not.toHaveProperty("deptLevel");
    expect(mocks.callApi.mock.calls[0][0].query).toBeUndefined();
    await systemDeptDisable("dept-9");
    expect(mocks.callApi.mock.calls[1][0]).toMatchObject({
      opId: "system.dept.disable",
      method: "post",
      path: "/system/dept/disable",
      query: { deptId: "dept-9" }
    });
    expect(mocks.callApi.mock.calls[1][0].json).toBeUndefined();
  });
  it("后端 fail 文案原样透传，前端不改写（编码重复 / 成环 / 有启用下级）", async () => {
    for (const message of [
      "部门编码已存在，请换一个！",
      "上级部门不能是自己的下级（会形成环）！",
      "该部门下有启用的下级部门，请先停用下级！"
    ]) {
      mocks.callApi.mockResolvedValueOnce({
        ok: false,
        kind: "business",
        message,
        shape: "legacy_result",
        status: 200
      });
      const outcome = await systemDeptSave({ name: "一所", parentId: "0" });
      expect(isFailure(outcome)).toBe(true);
      expect(outcome.message).toBe(message);
    }
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "business",
      message: "该部门下有启用的下级部门，请先停用下级！",
      shape: "legacy_result",
      status: 200
    });
    const rejected = await systemDeptDisable("dept-1");
    expect(isFailure(rejected)).toBe(true);
    expect(rejected.message).toBe("该部门下有启用的下级部门，请先停用下级！");
  });
});
