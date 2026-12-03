<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useUserStoreHook } from "@/store/modules/user";
import IconUser from "~icons/ep/user-filled";
defineOptions({ name: "AccountMenu" });
const userStore = useUserStoreHook();
const displayName = userStore.nickname || userStore.username || "未登录";
const open = ref(false);
function toggle() {
  open.value = !open.value;
}
function onDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  if (target?.closest(".account-menu")) return;
  open.value = false;
}
onMounted(() => document.addEventListener("click", onDocumentClick));
onBeforeUnmount(() => document.removeEventListener("click", onDocumentClick));
async function logout() {
  open.value = false;
  await userStore.logOut();
}
</script>

<template>
  <div class="account-menu">
    <button
      class="am-chip"
      type="button"
      :title="`${displayName} · 点击打开账号菜单`"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click.stop="toggle"
    >
      <component :is="IconUser" class="am-icon" aria-hidden="true" />
      <span class="am-name">{{ displayName }}</span>
      <i class="am-caret" aria-hidden="true">▾</i>
    </button>
    <div v-show="open" class="am-panel" role="menu" aria-label="账号菜单">
      <button
        type="button"
        role="menuitem"
        class="am-item danger"
        @click="logout"
      >
        退出登录
      </button>
    </div>
  </div>
</template>

<style scoped>
.account-menu {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.am-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid rgba(128, 140, 160, 0.4);
  background: rgba(128, 140, 160, 0.12);
  font-size: 12px;
  color: var(--am-text, #e2ecfa);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background 0.15s ease;
}

.am-chip:hover,
.am-chip[aria-expanded="true"] {
  border-color: rgba(57, 215, 255, 0.55);
  background: rgba(57, 215, 255, 0.12);
}

.am-icon {
  font-size: 14px;
  color: currentColor;
  opacity: 0.9;
}

.am-name {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.am-caret {
  font-style: normal;
  font-size: 10px;
  opacity: 0.65;
}

.am-panel {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  min-width: 128px;
  z-index: 30;
  padding: 5px;
  border-radius: 9px;
  border: 1px solid rgba(128, 140, 160, 0.4);
  background: rgba(12, 22, 38, 0.96);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
}

.am-item {
  appearance: none;
  display: block;
  width: 100%;
  text-align: left;
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-size: 12px;
  color: #cbe6f5;
  cursor: pointer;
}

.am-item:hover {
  background: rgba(57, 215, 255, 0.12);
  color: #d7f6ff;
}

.am-item.danger:hover {
  background: rgba(242, 90, 90, 0.14);
  color: #ffc9c9;
}
</style>
