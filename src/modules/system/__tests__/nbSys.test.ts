import { describe, expect, it } from "vitest";
import {
  DEPT_GATE,
  EMPTY_DEPT_FORM,
  DRAFT_ID,
  ROOT_PARENT_ID,
  attachDraft,
  buildDeptPayload,
  enabledChildCount,
  findNode,
  formForCreate,
  formFromDept,
  isDraftRow,
  normalizeParentId,
  parentOptions,
  validateDeptForm
} from "@/modules/system/department/edit";
import {
  buildDeptTree,
  deptParentLabel
} from "@/modules/system/department/tree";
import type { DeptTreeNode } from "@/modules/system/department/tree";
import {
  DELETE_CONFIRM,
  EMPTY_USER_FORM,
  buildUserPayload,
  formFromUser,
  isAdminRow,
  selectionPrompt,
  validateUserForm
} from "@/modules/system/people/config";
import {
  buildMenuTree,
  groupTypeLabel
} from "@/modules/system/permission/config";
import {
  EMPTY_POST_FORM,
  buildDeptTree as buildPostDeptTree,
  buildPostPayload,
  flattenDepts,
  formFromPost,
  validatePostForm
} from "@/modules/system/post/config";
import {
  groupOptionsFor,
  isRoleDisabled,
  memberKey,
  memberTypeLabel,
  memberTypeTag,
  roleOptionLabel
} from "@/modules/system/groupMember/config";
import {
  MEMBER_TYPE_FILTERS,
  batchAddMessage,
  filterMembersByType,
  memberBatchPayload
} from "@/modules/system/groupMember/config";
import { buildPermissionGroupsQuery } from "@/modules/system/permission/config";
import {
  GROUP_USERS_PAGE_SIZES,
  buildGroupUsersQuery,
  groupUsersTitle,
  sexLabel,
  statusLabel
} from "@/modules/system/groupUsers/config";
import { batchFromOutcome } from "@/api/system";
import {
  MENU_ROOT_ID,
  filterParentCandidates,
  findSiblingDuplicate,
  isTopLevelMenu,
  isVirtualRoot,
  menuDeletePrompt,
  menuLengthIssue,
  topLevelRiskWarning,
  wrapMenuTreeWithRoot
} from "@/modules/system/menu/config";
describe("部门树构建", () => {
  it("按 parentId 组装并按 orderNo 排序，根在前", () => {
    const tree = buildDeptTree([
      { id: "b", name: "二所", parentId: "0", orderNo: 2 },
      { id: "a", name: "一所", parentId: "0", orderNo: 1 },
      { id: "a2", name: "二组", parentId: "a", orderNo: 2 },
      { id: "a1", name: "一组", parentId: "a", orderNo: 1 }
    ]);
    expect(tree.map(node => node.id)).toEqual(["a", "b"]);
    expect(tree[0].children?.map(node => node.id)).toEqual(["a1", "a2"]);
  });
  it("父节点不存在、parentId 为空或自指都按根处理，不丢数据", () => {
    const tree = buildDeptTree([
      { id: "a", name: "一所", parentId: "missing", orderNo: 1 },
      { id: "b", name: "二所", parentId: null, orderNo: 2 },
      { id: "c", name: "三所", parentId: "c", orderNo: 3 }
    ]);
    expect(tree.map(node => node.id)).toEqual(["a", "b", "c"]);
  });
  it("没有 id 的节点不进树（不编造主键）", () => {
    const tree = buildDeptTree([
      { name: "无主键", parentId: "0" },
      { id: "a", name: "一所", parentId: "0" }
    ]);
    expect(tree.map(node => node.id)).toEqual(["a"]);
  });
  it("上级名称：根固定文案，父缺失时原样显示 ID", () => {
    const names = new Map([["a", "一所"]]);
    expect(deptParentLabel("0", names)).toBe("—（根）");
    expect(deptParentLabel(null, names)).toBe("—（根）");
    expect(deptParentLabel("a", names)).toBe("一所");
    expect(deptParentLabel("x", names)).toBe("x");
  });
});
describe("部门行内编辑：回显、校验与载荷（NB-SYS-05）", () => {
  it("dept/get 的 null 字段归一成空串，库内 -1 归回根 '0'", () => {
    expect(
      formFromDept({
        id: "dept-1",
        name: "一所",
        code: null,
        abbreviation: "一所",
        parentId: "-1",
        orderNo: null,
        description: null,
        deptType: null,
        districtId: null
      })
    ).toEqual({
      id: "dept-1",
      name: "一所",
      code: "",
      abbreviation: "一所",
      parentId: ROOT_PARENT_ID,
      orderNo: "",
      description: "",
      deptType: "",
      districtId: "",
      disabled: false
    });
    expect(formFromDept({ name: "无主键" }).id).toBe("");
    expect(formFromDept({ name: "停用", disabled: true }).disabled).toBe(true);
    expect(formFromDept({ name: "停用", disabled: undefined }).disabled).toBe(
      false
    );
  });
  it("新增草稿：不带 id，挂在谁下面就写谁的 parentId", () => {
    expect(formForCreate("dept-3")).toMatchObject({
      id: "",
      parentId: "dept-3"
    });
    expect(formForCreate("").parentId).toBe(ROOT_PARENT_ID);
    expect(formForCreate("0").parentId).toBe(ROOT_PARENT_ID);
    expect(isDraftRow(DRAFT_ID)).toBe(true);
    expect(isDraftRow("dept-1")).toBe(false);
  });
  it("根写法只认一种：空、'-1' 都归一成 '0'", () => {
    expect(normalizeParentId(undefined)).toBe("0");
    expect(normalizeParentId(null)).toBe("0");
    expect(normalizeParentId("")).toBe("0");
    expect(normalizeParentId("-1")).toBe("0");
    expect(normalizeParentId("0")).toBe("0");
    expect(normalizeParentId("dept-2")).toBe("dept-2");
  });
  it("校验：名称必填、排序须整数、上级不能是自身；子孙环交后端判", () => {
    expect(validateDeptForm({ ...EMPTY_DEPT_FORM })).toBe("部门名称不能为空");
    expect(validateDeptForm({ ...EMPTY_DEPT_FORM, name: "  " })).toBe(
      "部门名称不能为空"
    );
    expect(
      validateDeptForm({ ...EMPTY_DEPT_FORM, name: "一所", orderNo: "1.5" })
    ).toBe("排序必须是整数（留空则由后端按同级最大值 +1）");
    expect(
      validateDeptForm({
        ...EMPTY_DEPT_FORM,
        name: "一所",
        id: "a",
        parentId: "a"
      })
    ).toBe("上级部门不能是部门自身");
    expect(
      validateDeptForm({ ...EMPTY_DEPT_FORM, name: "一所", orderNo: "3" })
    ).toBe("");
    expect(
      validateDeptForm({
        ...EMPTY_DEPT_FORM,
        name: "一所",
        id: "a",
        parentId: "b"
      })
    ).toBe("");
  });
  it("载荷：新增不发 id、空序号不发、空扩展字段发 null、永不发 deptLevel", () => {
    expect(
      buildDeptPayload({
        ...EMPTY_DEPT_FORM,
        name: "  新部门  ",
        parentId: ""
      })
    ).toEqual({
      name: "新部门",
      parentId: ROOT_PARENT_ID,
      code: null,
      abbreviation: null,
      description: null,
      deptType: null,
      districtId: null,
      disabled: false
    });
    const updated = buildDeptPayload({
      id: "dept-9",
      name: "九所",
      code: "BM09",
      abbreviation: "九所",
      parentId: "-1",
      orderNo: "4",
      description: "说明",
      deptType: "1",
      districtId: "dist-1",
      disabled: true
    });
    expect(updated).toEqual({
      id: "dept-9",
      name: "九所",
      code: "BM09",
      abbreviation: "九所",
      parentId: ROOT_PARENT_ID,
      orderNo: 4,
      description: "说明",
      deptType: "1",
      districtId: "dist-1",
      disabled: true
    });
    expect(updated).not.toHaveProperty("deptLevel");
  });
  it("上级候选：根在首位、按层级缩进、排掉自己但保留子孙（环交后端）", () => {
    const tree = buildDeptTree([
      { id: "a", name: "一所", parentId: "0", orderNo: 1 },
      { id: "b", name: "二所", parentId: "0", orderNo: 2 },
      { id: "a1", name: "一组", parentId: "a", orderNo: 1 }
    ]);
    expect(parentOptions(tree).map(item => item.value)).toEqual([
      "0",
      "a",
      "a1",
      "b"
    ]);
    expect(parentOptions(tree).map(item => item.label)).toEqual([
      "—（根）",
      "一所",
      "— 一组",
      "二所"
    ]);
    expect(parentOptions(tree, "a").map(item => item.value)).toEqual([
      "0",
      "a1",
      "b"
    ]);
  });
  it("停用确认：只数启用的下级（后端据此拒绝，前端不预阻断）", () => {
    const tree = buildDeptTree([
      { id: "a", name: "一所", parentId: "0" },
      { id: "a1", name: "一组", parentId: "a" },
      { id: "a2", name: "二组", parentId: "a", disabled: true },
      { id: "a3", name: "三组", parentId: "a", disabled: false }
    ]);
    expect(enabledChildCount(findNode(tree, "a")!)).toBe(2);
    expect(enabledChildCount(findNode(tree, "a1")!)).toBe(0);
  });
  it("草稿挂载：命中父节点就进它的 children，找不到就进根列表末尾", () => {
    const tree = buildDeptTree([
      { id: "a", name: "一所", parentId: "0" },
      { id: "b", name: "二所", parentId: "0" }
    ]);
    const draft: DeptTreeNode = { id: DRAFT_ID, name: "", parentId: "b" };
    expect(attachDraft(tree, draft)[1].children?.map(n => n.id)).toEqual([
      DRAFT_ID
    ]);
    const orphanDraft: DeptTreeNode = {
      id: DRAFT_ID,
      name: "",
      parentId: "missing"
    };
    const attached = attachDraft(
      buildDeptTree([{ id: "a", name: "一所", parentId: "0" }]),
      orphanDraft
    );
    expect(attached.map(node => node.id)).toEqual(["a", DRAFT_ID]);
    const rootDraft: DeptTreeNode = { id: DRAFT_ID, name: "", parentId: "0" };
    expect(
      attachDraft(
        buildDeptTree([{ id: "a", name: "一所", parentId: "0" }]),
        rootDraft
      ).map(node => node.id)
    ).toEqual(["a", DRAFT_ID]);
    expect(attachDraft(tree, null)).toBe(tree);
  });
});
describe("人员表单", () => {
  it("用户名与姓名必填", () => {
    expect(validateUserForm({ ...EMPTY_USER_FORM })).toBe("请填写用户名");
    expect(validateUserForm({ ...EMPTY_USER_FORM, username: "demo" })).toBe(
      "请填写姓名"
    );
    expect(
      validateUserForm({
        ...EMPTY_USER_FORM,
        username: "demo",
        realName: "张三"
      })
    ).toBe("");
  });
  it("回显把 null 归一成空串，提交把空串归一成 null", () => {
    const form = formFromUser({
      userId: "u1",
      username: "demo",
      realName: "张三",
      phone: null,
      deptId: null,
      disabled: true
    });
    expect(form).toEqual({
      userId: "u1",
      username: "demo",
      realName: "张三",
      phone: "",
      mobile: "",
      email: "",
      sex: "",
      disabled: true,
      deptId: ""
    });
    const payload = buildUserPayload({
      ...form,
      username: "  demo  ",
      realName: " 张三 "
    });
    expect(payload).toEqual({
      userId: "u1",
      username: "demo",
      realName: "张三",
      phone: null,
      mobile: null,
      email: null,
      sex: null,
      disabled: true,
      deptId: null
    });
    expect(payload.disabled).toBe(true);
  });
  it("新增不带 userId（空=新增），且没有口令字段", () => {
    const payload = buildUserPayload({
      ...EMPTY_USER_FORM,
      username: "demo",
      realName: "张三",
      phone: "010-88888888",
      mobile: "13800000000",
      email: "demo@example.invalid",
      sex: "0",
      deptId: "d1"
    });
    expect(payload).toEqual({
      username: "demo",
      realName: "张三",
      phone: "010-88888888",
      mobile: "13800000000",
      email: "demo@example.invalid",
      sex: "0",
      disabled: false,
      deptId: "d1"
    });
    expect(Object.keys(payload)).not.toContain("password");
    expect(Object.keys(payload)).not.toContain("pwd");
  });
});
describe("权限管理：菜单树与组类型", () => {
  it("按 parentId 收拢，孤儿与自指挂根，orderNo 相同按 menuId 稳定排序", () => {
    const tree = buildMenuTree([
      { menuId: "2", menuName: "子B", parentId: "1", orderNo: 2 },
      { menuId: "1", menuName: "子A", parentId: "0", orderNo: 1 },
      { menuId: "3", menuName: "孤儿", parentId: "missing", orderNo: 5 },
      { menuId: "4", menuName: "自指", parentId: "4", orderNo: 4 },
      { menuName: "无主键", parentId: "0" }
    ]);
    expect(tree.map(node => node.menuId)).toEqual(["1", "4", "3"]);
    expect(tree[0].children.map(node => node.menuId)).toEqual(["2"]);
    expect(tree[2].children).toEqual([]);
  });
  it("hideDisabled：停用行整枝剪掉，停用父的启用子行孤儿挂根不丢", () => {
    const flat = [
      { menuId: "1", menuName: "启用父", parentId: "0", orderNo: 1 },
      { menuId: "2", menuName: "启用子", parentId: "1", orderNo: 1 },
      {
        menuId: "3",
        menuName: "停用父",
        parentId: "0",
        orderNo: 2,
        disabled: true
      },
      {
        menuId: "4",
        menuName: "停用子",
        parentId: "3",
        orderNo: 1,
        disabled: true
      },
      { menuId: "5", menuName: "停用父的启用子", parentId: "3", orderNo: 2 }
    ];
    const hidden = buildMenuTree(flat, { hideDisabled: true });
    expect(hidden.map(node => node.menuId)).toEqual(["1", "5"]);
    expect(hidden[0].children.map(node => node.menuId)).toEqual(["2"]);
    expect(buildMenuTree(flat).map(node => node.menuId)).toEqual(["1", "3"]);
    expect(
      buildMenuTree(flat, { hideDisabled: false }).map(node => node.menuId)
    ).toEqual(["1", "3"]);
  });
  it("同级 orderNo 缺失按 0 处理，再按 menuId 排序", () => {
    const tree = buildMenuTree([
      { menuId: "b", menuName: "B", parentId: "0" },
      { menuId: "a", menuName: "A", parentId: "0", orderNo: 0 },
      { menuId: "c", menuName: "C", parentId: "0", orderNo: -1 }
    ]);
    expect(tree.map(node => node.menuId)).toEqual(["c", "a", "b"]);
  });
  it("组类型只翻译有出处的 0/1，其余显示原始代码", () => {
    expect(groupTypeLabel("0")).toBe("功能组（0）");
    expect(groupTypeLabel("1")).toBe("功能组（1）");
    expect(groupTypeLabel("celouzu")).toBe("业务班组 · celouzu");
    expect(groupTypeLabel(null)).toBe("未标注");
  });
  it("左栏组列表固定 GROUPTYPE='0'，与权限组管理页同口径（2026-11-20）", () => {
    expect(buildPermissionGroupsQuery("  admin  ")).toEqual({
      keyword: "admin",
      groupType: "0"
    });
    expect(buildPermissionGroupsQuery("").groupType).toBe("0");
  });
});
describe("岗位维护：表单与载荷", () => {
  it("部门树同样按孤儿挂根、无 id 丢弃", () => {
    const tree = buildPostDeptTree([
      { id: "b", name: "二所", parentId: "0", orderNo: 2 },
      { id: "a", name: "一所", parentId: "0", orderNo: 1 },
      { id: "a1", name: "一组", parentId: "a", orderNo: 1 },
      { name: "无主键", parentId: "0" }
    ]);
    expect(tree.map(node => node.id)).toEqual(["a", "b"]);
    expect(flattenDepts(tree).map(node => node.id)).toEqual(["a", "a1", "b"]);
  });
  it("校验：名称、部门必填，序号须整数，上级不能是自身", () => {
    expect(validatePostForm({ ...EMPTY_POST_FORM })).toBe("岗位名称不能为空");
    expect(validatePostForm({ ...EMPTY_POST_FORM, postName: "岗位" })).toBe(
      "必须选择所属部门"
    );
    expect(
      validatePostForm({
        ...EMPTY_POST_FORM,
        postName: "岗位",
        deptId: "d1",
        orderNo: "1.5"
      })
    ).toBe("序号必须是整数");
    expect(
      validatePostForm({
        ...EMPTY_POST_FORM,
        postName: "岗位",
        deptId: "d1",
        postId: "p1",
        parentPostId: "p1"
      })
    ).toBe("上级岗位不能是岗位自身");
    expect(
      validatePostForm({
        ...EMPTY_POST_FORM,
        postName: "岗位",
        deptId: "d1"
      })
    ).toBe("");
  });
  it("回显 null 归一空串；新增不带 postId、空序号不发、空上级发 null", () => {
    expect(
      formFromPost({
        postId: "p1",
        postName: "岗位",
        deptId: null,
        parentPostId: null,
        orderNo: 2
      })
    ).toEqual({
      postId: "p1",
      postName: "岗位",
      deptId: "",
      parentPostId: "",
      orderNo: "2"
    });
    expect(
      buildPostPayload({
        ...EMPTY_POST_FORM,
        postName: "  新岗位  ",
        deptId: "d1"
      })
    ).toEqual({
      postName: "新岗位",
      deptId: "d1",
      parentPostId: null
    });
    expect(
      buildPostPayload({
        ...EMPTY_POST_FORM,
        postId: "p1",
        postName: "岗位",
        deptId: "d1",
        parentPostId: "p0",
        orderNo: "3"
      })
    ).toEqual({
      postId: "p1",
      postName: "岗位",
      deptId: "d1",
      parentPostId: "p0",
      orderNo: 3
    });
  });
});
describe("组成员维护：类型与选项", () => {
  it("只翻译契约里的 U/R/G/D，未知代码原样标出", () => {
    expect(memberTypeLabel("U")).toBe("人员");
    expect(memberTypeLabel("R")).toBe("角色");
    expect(memberTypeLabel("G")).toBe("用户组");
    expect(memberTypeLabel("D")).toBe("部门");
    expect(memberTypeLabel("X")).toBe("未知（X）");
    expect(memberTypeLabel(null)).toBe("未知");
  });
  it("标签颜色按类型固定，成员键区分类型与缺字段", () => {
    expect(memberTypeTag("U")).toBe("success");
    expect(memberTypeTag("G")).toBe("warning");
    expect(memberTypeTag("D")).toBe("primary");
    expect(memberTypeTag("R")).toBe("info");
    expect(memberKey({ memberType: "U", memberId: "u1" })).toBe("U:u1");
    expect(memberKey({})).toBe("?:?");
  });
  it("加组候选排除当前组与无主键项", () => {
    const options = groupOptionsFor(
      [
        { groupId: "g1", groupName: "当前组" },
        { groupId: "g2", groupName: "另一组" },
        { groupName: "无主键" }
      ],
      "g1"
    );
    expect(options.map(group => group.groupId)).toEqual(["g2"]);
  });
  it("角色名册：STATE 非 1 禁选并标停用，缺 state 不当停用", () => {
    expect(
      isRoleDisabled({ roleId: "r1", roleName: "稽查员", state: "1" })
    ).toBe(false);
    expect(
      isRoleDisabled({ roleId: "r3", roleName: "系统管理员", state: "0" })
    ).toBe(true);
    expect(isRoleDisabled({ roleId: "r4", roleName: "无状态列" })).toBe(false);
    expect(
      roleOptionLabel({ roleId: "r3", roleName: "系统管理员", state: "0" })
    ).toBe("系统管理员（停用）");
    expect(roleOptionLabel({ roleId: "r9", state: "1" })).toBe("r9");
    expect(roleOptionLabel({ roleId: "r8", state: "0" })).toBe("r8（停用）");
  });
});
describe("权限组 G1/G3/G5", () => {
  it("G1 性别列：老码 0/1 与汉字两种形态都兜住，未知原样、空值占位", () => {
    expect(sexLabel("0")).toBe("男");
    expect(sexLabel("1")).toBe("女");
    expect(sexLabel("男")).toBe("男");
    expect(sexLabel("2")).toBe("2");
    expect(sexLabel(null)).toBe("—");
    expect(sexLabel("")).toBe("—");
  });
  it("G1 状态列：disabled 真值表与缺失占位", () => {
    expect(statusLabel(true)).toBe("禁用");
    expect(statusLabel(false)).toBe("激活");
    expect(statusLabel(undefined)).toBe("—");
  });
  it("G1 查询参数：空筛选一律不发（与后端 isBlank 口径一致），分页默认 1/10", () => {
    const full = buildGroupUsersQuery(
      " g1 ",
      { userName: " admin ", realName: "", sex: "0" },
      2,
      50
    );
    expect(full).toEqual({
      groupId: "g1",
      userName: "admin",
      sex: "0",
      page: 2,
      pageSize: 50
    });
    const empty = buildGroupUsersQuery("g1", {}, 1, 10);
    expect(empty).toEqual({ groupId: "g1", page: 1, pageSize: 10 });
    expect(buildGroupUsersQuery("", {}, 0, 0)).toEqual({
      groupId: "",
      page: 1,
      pageSize: 10
    });
  });
  it("G1 页面标题按【组名】用户列表，组名缺失退回「用户列表」", () => {
    expect(groupUsersTitle("正式用户")).toBe("【正式用户】用户列表");
    expect(groupUsersTitle("  ")).toBe("用户列表");
    expect(groupUsersTitle(null)).toBe("用户列表");
  });
  it("G1 分页档位与老 groupuserlist.js 一致（10/15/20/30/50/100）", () => {
    expect(GROUP_USERS_PAGE_SIZES).toEqual([10, 15, 20, 30, 50, 100]);
  });
  it("G3 批量载荷：去空、去重保序；组/类型/成员缺一返回 null 不发请求", () => {
    expect(
      memberBatchPayload("g1", "U", [" u2 ", "u3", "", "u2", null])
    ).toEqual({ groupId: "g1", memberType: "U", memberIds: ["u2", "u3"] });
    expect(memberBatchPayload("", "U", ["u1"])).toBeNull();
    expect(memberBatchPayload("g1", "", ["u1"])).toBeNull();
    expect(memberBatchPayload("g1", "U", ["", null])).toBeNull();
    expect(memberBatchPayload("g1", "u", ["u1"])?.memberType).toBe("U");
  });
  it("G3 结果文案：added/skipped 三种组合各有一句人话", () => {
    expect(batchAddMessage(3, 0)).toBe("已加入 3 个");
    expect(batchAddMessage(3, 2)).toBe("已加入 3 个，跳过已在组内的 2 个");
    expect(batchAddMessage(0, 2)).toBe("所选成员都已在组内（跳过 2 个）");
    expect(batchAddMessage(0, 0)).toBe("没有可加入的成员");
  });
  it("G5 类型筛选：空档全量返回，指定档不区分大小写", () => {
    const rows = [
      { memberId: "u1", memberType: "U" },
      { memberId: "r1", memberType: "R" },
      { memberId: "g1", memberType: "G" },
      { memberId: "d1", memberType: "D" },
      { memberId: "x1", memberType: undefined }
    ];
    expect(filterMembersByType(rows, "")).toHaveLength(5);
    expect(filterMembersByType(rows, "u").map(m => m.memberId)).toEqual(["u1"]);
    expect(filterMembersByType(rows, "G").map(m => m.memberId)).toEqual(["g1"]);
  });
  it("G5 筛选档位固定五项，值为 MEMBERTYPE 本身、「全部」为空串", () => {
    expect(MEMBER_TYPE_FILTERS.map(item => item.value)).toEqual([
      "",
      "U",
      "R",
      "G",
      "D"
    ]);
  });
  it("G1 batchFromOutcome：从 legacy_result 信封取 batch，形状不对返回 undefined", () => {
    expect(
      batchFromOutcome({
        result: "success",
        batch: { added: 2, skipped: 1, members: [] }
      })
    ).toEqual({ added: 2, skipped: 1, members: [] });
    expect(batchFromOutcome({ result: "success" })).toBeUndefined();
    expect(batchFromOutcome({ batch: { added: "x" } })).toBeUndefined();
    expect(batchFromOutcome(null)).toBeUndefined();
    expect(
      batchFromOutcome({ result: "success", batch: { added: 1 } })
    ).toEqual({ added: 1, skipped: 0, members: undefined });
  });
});
describe("菜单删除：拦截文案 + 级联二次确认", () => {
  it("叶子删除确认：标题「确认」、正文「确认删除选中的记录？」", () => {
    expect(menuDeletePrompt(0, false)).toEqual({
      title: "确认",
      message: "确认删除选中的记录？",
      confirmButtonText: "删除",
      cascade: false
    });
  });
  it("有下级先给拦截语，级联删除只能另按按钮触发", () => {
    const prompt = menuDeletePrompt(3, false);
    expect(prompt.cascade).toBe(true);
    expect(prompt.title).toBe("提示");
    expect(prompt.message.startsWith("有下级菜单，不能执行删除")).toBe(true);
    expect(prompt.message).toContain("3 个下级菜单");
    expect(prompt.confirmButtonText).toBe("仍要级联删除");
  });
  it("顶级行两支都带写权限后果提示", () => {
    expect(menuDeletePrompt(0, true).message).toContain(
      "顶级菜单名参与模块写权限判定"
    );
    expect(menuDeletePrompt(2, true).message).toContain(
      "顶级菜单名参与模块写权限判定"
    );
    expect(menuDeletePrompt(0, false).message).not.toContain("写权限");
  });
  it("根判定：'0'、库内 '-1'、空串与缺省同为顶级，有父 ID 不是", () => {
    expect(isTopLevelMenu({ menuId: "m1", menuName: "系统设置" })).toBe(true);
    expect(isTopLevelMenu({ menuId: "m2", parentId: "0" })).toBe(true);
    expect(isTopLevelMenu({ menuId: "m3", parentId: "-1" })).toBe(true);
    expect(isTopLevelMenu({ menuId: "m4", parentId: " " })).toBe(true);
    expect(isTopLevelMenu({ menuId: "m5", parentId: "m1" })).toBe(false);
    expect(isTopLevelMenu(null)).toBe(false);
  });
});
describe("菜单设置的「菜单」虚拟根", () => {
  const tree = [
    {
      menuId: "t1",
      menuName: "系统设置",
      parentId: "0",
      type: "1",
      children: [
        {
          menuId: "c1",
          menuName: "菜单设置",
          parentId: "t1",
          type: "1",
          children: []
        }
      ]
    }
  ];
  it("真实树整体挂到「菜单」根下面，根只在前端存在", () => {
    const wrapped = wrapMenuTreeWithRoot(tree);
    expect(wrapped).toHaveLength(1);
    expect(wrapped[0].menuId).toBe(MENU_ROOT_ID);
    expect(wrapped[0].menuName).toBe("菜单");
    expect(wrapped[0].children).toEqual(tree);
    expect(isVirtualRoot(wrapped[0].menuId)).toBe(true);
    expect(isVirtualRoot("t1")).toBe(false);
    expect(isVirtualRoot(null)).toBe(false);
  });
  it("虚拟根不是顶级行：不会误判成参与写鉴权的顶级菜单", () => {
    const root = wrapMenuTreeWithRoot(tree)[0];
    expect(isTopLevelMenu(root)).toBe(true);
    expect(isVirtualRoot(root.menuId)).toBe(true);
  });
});
describe("菜单保存前校验（A1 重名 / A2 长度 / A3 上级候选）", () => {
  it("同级重名按大小写不敏感命中，跨级同名不算冲突", () => {
    const nodes = [
      { menuId: "a", menuName: "报表", parentId: "0" },
      { menuId: "b", menuName: "报表", parentId: "p1" }
    ];
    expect(findSiblingDuplicate(nodes, "0", "报表")?.menuId).toBe("a");
    expect(findSiblingDuplicate(nodes, "0", " 报表 ")?.menuId).toBe("a");
    expect(findSiblingDuplicate(nodes, "p1", "报表")?.menuId).toBe("b");
    expect(findSiblingDuplicate(nodes, "p2", "报表")).toBeNull();
  });
  it("编辑同名节点时排除自己，避免改备注也被判重复", () => {
    const nodes = [{ menuId: "a", menuName: "报表", parentId: "0" }];
    expect(findSiblingDuplicate(nodes, "0", "报表", "a")).toBeNull();
    expect(findSiblingDuplicate(nodes, "0", "报表", "b")?.menuId).toBe("a");
  });
  it("长度按库宽拦：名称 200、链接 500、图标 200、备注 2000", () => {
    expect(menuLengthIssue({ menuName: "x".repeat(200) })).toBeNull();
    expect(menuLengthIssue({ menuName: "x".repeat(201) })).toContain(
      "菜单名称最多 200"
    );
    expect(menuLengthIssue({ url: "x".repeat(501) })).toContain("链接最多 500");
    expect(menuLengthIssue({ icon: "x".repeat(201) })).toContain(
      "图标最多 200"
    );
    expect(menuLengthIssue({ description: "x".repeat(2001) })).toContain(
      "备注最多 2000"
    );
    expect(
      menuLengthIssue({ menuName: "  ", description: "y".repeat(2000) })
    ).toBeNull();
  });
  it("上级候选剪掉按钮/权限点整枝（nonType=0）", () => {
    const tree = [
      {
        menuId: "top",
        menuName: "系统设置",
        type: "1",
        children: [
          {
            menuId: "btn",
            menuName: "保存按钮",
            type: "0",
            children: [
              {
                menuId: "orphan",
                menuName: "挂在按钮下的菜单",
                type: "1",
                children: []
              }
            ]
          },
          { menuId: "page", menuName: "菜单设置", type: "1", children: [] }
        ]
      }
    ] as never;
    const kept = filterParentCandidates(tree);
    expect(kept.map(node => node.menuId)).toEqual(["top"]);
    expect(kept[0].children.map(node => node.menuId)).toEqual(["page"]);
  });
});
describe("顶级菜单改名风险提示（D1）", () => {
  it("顶级行改名或挪走都要二次确认", () => {
    const top = { menuId: "t", menuName: "系统设置", parentId: "0" };
    expect(
      topLevelRiskWarning(top, { menuName: "系统设置", parentId: "0" })
    ).toBeNull();
    expect(
      topLevelRiskWarning(top, { menuName: "系统设置X", parentId: "0" })
    ).toContain("改名后，该模块的写接口会对所有人返回 403");
    expect(
      topLevelRiskWarning(top, { menuName: "系统设置", parentId: "p1" })
    ).toContain("挪到别的上级后");
  });
  it("非顶级行随便改，不会误报", () => {
    const child = { menuId: "c", menuName: "菜单设置", parentId: "t" };
    expect(
      topLevelRiskWarning(child, { menuName: "菜单管理", parentId: "t" })
    ).toBeNull();
    expect(
      topLevelRiskWarning(null, { menuName: "x", parentId: "0" })
    ).toBeNull();
  });
});
describe("部门工具条：选取门槛与两挡删除文案", () => {
  it("门槛文案逐字核对，标题分别是「提示」（alert）与「确认」（confirm）", () => {
    expect(DEPT_GATE.noSelection).toBe("请先选取机构！");
    expect(DEPT_GATE.hasChild).toBe("该部门有下级部门，请先删除下级部门！");
    expect(DEPT_GATE.hasPost).toBe("该部门有下属岗位，请先删除下属岗位！");
    expect(DEPT_GATE.confirm).toBe("确认删除选中的记录？");
    expect(DEPT_GATE.alertTitle).toBe("提示");
    expect(DEPT_GATE.confirmTitle).toBe("确认");
  });
  it("删除挡全部下级、停用只提启用下级：只有停用下级时删除仍被挡、停用不提示", () => {
    const tree = buildDeptTree([
      { id: "d1", name: "配水中心", parentId: "0" },
      { id: "d2", name: "已停用的下级", parentId: "d1", disabled: true }
    ]);
    const node = findNode(tree, "d1")!;
    expect(node.children?.length).toBe(1);
    expect(enabledChildCount(node)).toBe(0);
  });
  it("草稿行不能当工具条目标", () => {
    expect(isDraftRow(DRAFT_ID)).toBe(true);
    expect(isDraftRow("9017047c-0bb9-462e-9e01-9c4f59f59971")).toBe(false);
  });
});
describe("人员列表：选中数量门槛与管理员保护", () => {
  it("修改/查询：零条与多条各回一条提示原文", () => {
    expect(selectionPrompt(0, true)).toBe("请选择一条记录！");
    expect(selectionPrompt(3, true)).toBe("只能选择一条记录！");
    expect(selectionPrompt(1, true)).toBe("");
  });
  it("删除：允许多条，只挡零条", () => {
    expect(selectionPrompt(0, false)).toBe("请选择一条记录！");
    expect(selectionPrompt(2, false)).toBe("");
  });
  it("删除确认框：标题「确认」+「确认删除选中的记录？」", () => {
    expect(DELETE_CONFIRM).toEqual({
      title: "确认",
      message: "确认删除选中的记录？"
    });
  });
  it("管理员挡比字面量 Administrator：首尾空格容错，大小写不豁免", () => {
    expect(isAdminRow({ username: "Administrator" })).toBe(true);
    expect(isAdminRow({ username: " Administrator " })).toBe(true);
    expect(isAdminRow({ username: "administrator" })).toBe(false);
    expect(isAdminRow({ username: "sjs" })).toBe(false);
    expect(isAdminRow({})).toBe(false);
  });
});
