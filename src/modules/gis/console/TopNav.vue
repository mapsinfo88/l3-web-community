<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { usePermissionStoreHook } from "@/store/modules/permission";
import { menuManifest } from "@/router/menu/manifest";
import { menuNotice } from "@/router/menu/source";
import { moduleIcon } from "./moduleIcons";
import type { EntrySourceNode } from "@/modules/portal/overviewMetrics";
import {
  menuSourceIsBackend,
  topLevelEntries
} from "@/modules/portal/screen/topLevelMenus";
const props = defineProps<{
  current?: string;
  brand?: string;
  brandNote?: string;
}>();
const router = useRouter();
const permissionStore = usePermissionStoreHook();
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const pushError = ref("");
const gated = computed(() => permissionStore.wholeMenus ?? []);
const sourceIsBackend = computed(() =>
  menuSourceIsBackend(gated.value.length, menuNotice.fellBack)
);
const entries = computed(() =>
  topLevelEntries(
    (sourceIsBackend.value
      ? gated.value
      : menuManifest) as unknown as EntrySourceNode[],
    ""
  ).filter(entry => entry.path !== (props.current ?? "/gis"))
);
function go(target: string): void {
  pushError.value = "";
  open.value = false;
  router.push(target).catch(error => {
    pushError.value = `打开 ${target} 失败：${String(error?.message ?? error)}`;
    open.value = true;
  });
}
function onDocPointerDown(event: PointerEvent): void {
  if (!open.value) return;
  const el = root.value;
  if (el && !el.contains(event.target as Node)) open.value = false;
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") open.value = false;
}
onMounted(() => {
  document.addEventListener("pointerdown", onDocPointerDown);
  document.addEventListener("keydown", onKeydown, true);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocPointerDown);
  document.removeEventListener("keydown", onKeydown, true);
});
</script>

<template>
  <div ref="root" class="gis-topnav">
    <button
      type="button"
      class="gis-topnav__trigger"
      :class="{ 'is-brand': !!props.brand }"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="open = !open"
    >
      <template v-if="props.brand">
        <b class="gis-topnav__brand">{{ props.brand }}</b>
        <em v-if="props.brandNote" class="gis-topnav__note">{{
          props.brandNote
        }}</em>
      </template>
      <template v-else>
        <span class="gis-topnav__grid" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
            <rect
              x="3.6"
              y="3.6"
              width="7"
              height="7"
              rx="1.6"
              stroke="currentColor"
              stroke-width="1.6"
            />
            <rect
              x="13.4"
              y="3.6"
              width="7"
              height="7"
              rx="1.6"
              stroke="currentColor"
              stroke-width="1.6"
              opacity="0.7"
            />
            <rect
              x="3.6"
              y="13.4"
              width="7"
              height="7"
              rx="1.6"
              stroke="currentColor"
              stroke-width="1.6"
              opacity="0.7"
            />
            <rect
              x="13.4"
              y="13.4"
              width="7"
              height="7"
              rx="1.6"
              stroke="currentColor"
              stroke-width="1.6"
              opacity="0.45"
            />
          </svg>
        </span>
        模块
      </template>
      <span class="gis-topnav__caret" aria-hidden="true">{{
        open ? "▴" : "▾"
      }}</span>
    </button>

    <div
      v-if="open"
      class="gis-topnav__menu"
      role="menu"
      aria-label="模块转场菜单"
    >
      <button
        v-for="entry in entries"
        :key="entry.path"
        type="button"
        role="menuitem"
        class="gis-topnav__item"
        :class="{ 'is-home': entry.path === '/portal' }"
        :title="entry.title"
        @click="go(entry.target)"
      >
        <span class="gis-topnav__icon" v-html="moduleIcon(entry.path)" />
        <span class="gis-topnav__title">{{ entry.title }}</span>
        <span class="gis-topnav__count">{{ entry.childCount }} 页</span>
      </button>

      <p v-if="menuNotice.visible" class="gis-topnav__notice" role="status">
        {{ menuNotice.text }}
      </p>
      <p v-if="pushError" class="gis-topnav__error" role="alert">
        {{ pushError }}
      </p>
      <p class="gis-topnav__foot">
        共 {{ entries.length }} 个模块 · 点击即转场
      </p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.gis-topnav {
  position: relative;

  --ink: #e6eefb;
  --muted: #93a6c4;
  --line: #26365c;
  --panel: rgb(15 20 32 / 92%);
  --accent: #4d7fff;
  --fs-title: 13px;
  --fs-body: 12px;
  --fs-label: 11.5px;
  --fs-text: 11px;
  --fs-meta: 10.5px;
  --fs-code: 10px;

  font-family: var(
    --tb-font,
    -apple-system,
    "Segoe UI",
    "Microsoft YaHei",
    sans-serif
  );

  &__trigger {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 9px;
    color: var(--ink);
    font-size: var(--fs-body);
    font-weight: 600;
    line-height: 1.4;
    background: rgb(38 54 92 / 45%);
    border: 1px solid var(--line);
    border-radius: 7px;
    cursor: pointer;
    transition:
      color 0.15s ease,
      border-color 0.15s ease,
      background 0.15s ease;

    &:hover {
      color: #fff;
      border-color: var(--accent);
      background: rgb(77 127 255 / 14%);
    }

    &[aria-expanded="true"] {
      color: #06101f;
      background: var(--accent);
      border-color: var(--accent);
    }

    &.is-brand {
      align-items: baseline;
      gap: 7px;
      padding: 3px 8px;
      margin-left: -8px;
      border-radius: 8px;
      background: transparent;
      border-color: transparent;
      font-size: 14.5px;
      letter-spacing: 0.06em;

      &:hover {
        color: #c9f4ff;
        background: rgb(57 215 255 / 8%);
        border-color: rgb(57 215 255 / 30%);
      }

      &[aria-expanded="true"] {
        color: #d7f6ff;
        background: rgb(57 215 255 / 15%);
        border-color: rgb(57 215 255 / 30%);
      }

      .gis-topnav__caret {
        font-size: 9px;
        font-weight: 400;
      }
    }
  }

  &__brand {
    background: linear-gradient(90deg, #8be9ff, #39d7ff 45%, #4d7fff);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    font-size: 15px;
    font-weight: 700;
  }

  &__note {
    font-style: normal;
    font-size: 10px;
    font-weight: 400;
    padding: 1px 6px;
    border: 1px solid rgb(57 215 255 / 42%);
    border-radius: 999px;
    color: #39d7ff;
  }

  &__grid {
    display: inline-flex;
    opacity: 0.9;
  }

  &__caret {
    font-size: var(--fs-code);
    opacity: 0.75;
  }

  &__menu {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    z-index: 20;
    min-width: 272px;
    max-height: min(420px, calc(100vh - 120px));
    overflow-y: auto;
    padding: 6px;
    color: var(--ink);
    font-size: 13px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
    box-shadow: 0 14px 32px rgb(0 0 0 / 44%);
    backdrop-filter: blur(8px);
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;

    &::-webkit-scrollbar {
      width: 4px;
    }

    &::-webkit-scrollbar-thumb {
      border-radius: 2px;
      background: var(--line);
    }
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 7px 8px;
    color: var(--ink);
    font-size: 13px;
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: 7px;
    cursor: pointer;
    transition:
      background 0.12s ease,
      box-shadow 0.12s ease;

    &:hover {
      background: rgb(77 127 255 / 16%);
    }

    &:focus-visible {
      outline: 1px solid var(--accent);
      outline-offset: 1px;
    }
  }

  &__item.is-home {
    margin-bottom: 4px;
    box-shadow: inset 0 -1px 0 var(--line);

    .gis-topnav__icon {
      color: var(--accent);
      opacity: 1;
    }
  }

  &__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 16px;
    height: 16px;
    color: var(--muted);
    opacity: 0.82;

    :deep(svg) {
      display: block;
    }
  }

  &__title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__count {
    flex: none;
    padding: 1px 6px;
    color: var(--muted);
    font-size: var(--fs-code);
    border: 1px solid var(--line);
    border-radius: 999px;
  }

  &__notice {
    margin: 6px 4px 2px;
    padding: 6px 8px;
    color: #e6c07a;
    font-size: var(--fs-meta);
    line-height: 1.5;
    background: rgb(217 164 65 / 10%);
    border-left: 2px solid #d9a441;
    border-radius: 0 6px 6px 0;
  }

  &__error {
    margin: 6px 4px 2px;
    padding: 6px 8px;
    color: #ff9f87;
    font-size: var(--fs-meta);
    line-height: 1.5;
    background: rgb(255 110 90 / 10%);
    border-left: 2px solid #ff7a5c;
    border-radius: 0 6px 6px 0;
  }

  &__foot {
    margin: 6px 8px 2px;
    padding-top: 7px;
    color: var(--muted);
    font-size: var(--fs-meta);
    line-height: 1.5;
    border-top: 1px solid var(--line);
  }
}
</style>
