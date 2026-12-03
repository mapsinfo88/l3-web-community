import { reactive } from "vue";
import type { FormRules } from "element-plus";
const loginRules = reactive<FormRules>({
  username: [{ required: true, message: "请输入账号", trigger: "blur" }],
  userpwd: [{ required: true, message: "请输入密码", trigger: "blur" }]
});
export { loginRules };
