<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import {
  systemProfileChangePwd,
  systemProfileGet,
  systemProfileUpdate,
  type UserProfile
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
defineOptions({ name: "SystemProfile" });
const profile = ref<UserProfile | null>(null);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const saving = ref(false);
const changing = ref(false);
const form = reactive({ realName: "", phone: "" });
const pwd = reactive({ old: "", next: "", confirm: "" });
const initial = computed(() =>
  (profile.value?.realName ?? profile.value?.userId ?? "?").slice(0, 1)
);
function fill(data: UserProfile) {
  profile.value = data;
  form.realName = data.realName ?? "";
  form.phone = data.phone ?? "";
}
async function load() {
  loading.value = true;
  view.value = loadingView();
  const outcome = await systemProfileGet();
  loading.value = false;
  if (isFailure(outcome)) {
    profile.value = null;
    view.value = toStateView(outcome);
    return;
  }
  if (!outcome.data) {
    profile.value = null;
    view.value = toStateView(outcome, true);
    return;
  }
  fill(outcome.data);
  view.value = toStateView(outcome);
}
async function save() {
  if (!form.realName.trim()) {
    ElMessage.warning("请填写姓名");
    return;
  }
  saving.value = true;
  const outcome = await systemProfileUpdate({
    realName: form.realName.trim(),
    phone: form.phone.trim() || null
  });
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已保存");
  await load();
}
function clearPwd() {
  pwd.old = "";
  pwd.next = "";
  pwd.confirm = "";
}
async function changePwd() {
  if (!pwd.old) {
    ElMessage.warning("请填写旧密码");
    return;
  }
  if (!pwd.next) {
    ElMessage.warning("请填写新密码");
    return;
  }
  if (!pwd.confirm) {
    ElMessage.warning("请填写确认密码");
    return;
  }
  if (pwd.next !== pwd.confirm) {
    ElMessage.warning("新密码和确认密码不一致");
    return;
  }
  changing.value = true;
  const outcome = await systemProfileChangePwd({
    userpwdOld: pwd.old,
    userpwdNew: pwd.next,
    userpwdReal: pwd.confirm
  });
  changing.value = false;
  clearPwd();
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("密码已修改，请用新密码重新登录");
}
onMounted(load);
</script>

<template>
  <div class="l3-page l3-controls system-profile">
    <L3State :view="view" min-height="220px" @retry="load">
      <div v-if="profile" class="system-profile__card">
        <div class="system-profile__avatar">
          <el-avatar :size="64" :src="profile.avatarUrl || undefined">
            {{ initial }}
          </el-avatar>
          <div>
            <div class="system-profile__name">
              {{ profile.realName || profile.userId || "—" }}
            </div>
            <div class="system-profile__meta">
              userId：{{ profile.userId || "—" }}
            </div>
            <div class="system-profile__meta">
              头像地址：{{ profile.avatarUrl || "未设置" }}
            </div>
          </div>
        </div>

        <el-form
          label-width="100px"
          label-position="right"
          style="max-width: 520px"
        >
          <el-form-item label="姓名" required>
            <el-input v-model="form.realName" placeholder="真实姓名" />
          </el-form-item>
          <el-form-item label="手机号">
            <el-input v-model="form.phone" placeholder="可留空" />
          </el-form-item>
          <el-form-item>
            <el-button :loading="saving" type="primary" @click="save"
              >保存</el-button
            >
            <el-button :loading="loading" @click="load">刷新</el-button>
          </el-form-item>
        </el-form>
      </div>
    </L3State>

    <div class="system-profile__card system-profile__pwd">
      <div class="system-profile__pwd-title">修改登录密码</div>
      <p class="system-profile__hint">
        修改后需用新密码重新登录。口令只在本次提交中使用，不会留在页面上。
      </p>
      <el-form
        label-width="100px"
        label-position="right"
        style="max-width: 520px"
        @submit.prevent
      >
        <el-form-item label="旧密码" required>
          <el-input
            v-model="pwd.old"
            type="password"
            show-password
            autocomplete="current-password"
            placeholder="当前登录密码"
          />
        </el-form-item>
        <el-form-item label="新密码" required>
          <el-input
            v-model="pwd.next"
            type="password"
            show-password
            autocomplete="new-password"
            placeholder="新密码"
          />
        </el-form-item>
        <el-form-item label="确认密码" required>
          <el-input
            v-model="pwd.confirm"
            type="password"
            show-password
            autocomplete="new-password"
            placeholder="再次输入新密码"
          />
        </el-form-item>
        <el-form-item>
          <el-button :loading="changing" type="warning" @click="changePwd"
            >修改密码</el-button
          >
          <span class="system-profile__hint">修改后请用新密码重新登录</span>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<style scoped lang="scss">
.system-profile {
  padding: 12px 16px;
}

.system-profile__legacy,
.system-profile__hint,
.system-profile__meta {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-profile__card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 16px;
}

.system-profile__avatar {
  align-items: center;
  display: flex;
  gap: 14px;
  margin-bottom: 16px;
}

.system-profile__name {
  font-size: 16px;
  font-weight: 600;
}

.system-profile__pwd {
  margin-top: 12px;
}

.system-profile__pwd-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 6px;
}
</style>
