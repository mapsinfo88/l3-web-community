<script setup lang="ts">
import { PREREQ_OWNER_LABEL, type AnalysisMenuItem } from "./analysisMenu";
defineProps<{
  item: AnalysisMenuItem;
}>();
</script>

<template>
  <div class="gis-analysis-info">
    <p class="gis-analysis-info__lead">
      <el-tag size="small" type="info">待接入</el-tag>
      本项在当前版本尚未接入，下面是它的口径与前置条件，不是计算结果。
    </p>

    <dl>
      <div>
        <dt>算法要点</dt>
        <dd>{{ item.design }}</dd>
      </div>
      <div>
        <dt>数据现状</dt>
        <dd>{{ item.dataNeed }}</dd>
      </div>
      <div class="is-blocker">
        <dt>当前阻塞</dt>
        <dd>{{ item.blocker }}</dd>
      </div>
    </dl>

    <template v-if="item.prereq?.length">
      <p class="gis-analysis-info__sub">
        前置条件 · {{ item.prereq.length }} 项
      </p>
      <ol class="gis-analysis-info__prereq">
        <li
          v-for="(row, index) in item.prereq"
          :key="index"
          :data-prereq-owner="row.owner"
        >
          <span class="owner" :class="`is-${row.owner}`">{{
            PREREQ_OWNER_LABEL[row.owner]
          }}</span>
          <span class="text">{{ row.text }}</span>
        </li>
      </ol>
    </template>
  </div>
</template>

<style scoped lang="scss">
.gis-analysis-info {
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--muted);

  &__lead {
    margin: 0 0 10px;

    :deep(.el-tag) {
      margin-right: 5px;
      vertical-align: middle;
    }
  }

  dl {
    margin: 0;

    div {
      display: flex;
      gap: 8px;
      padding: 5px 0;
      border-top: 1px dashed var(--line);
    }

    dt {
      flex: none;
      width: 62px;
    }

    dd {
      margin: 0;
      color: var(--ink);
    }

    .is-blocker dd {
      color: #e0a34a;
    }
  }

  &__sub {
    margin: 12px 0 6px;
    font-size: 10.5px;
    letter-spacing: 0.04em;
    color: var(--ink);
  }

  &__prereq {
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      gap: 7px;
      align-items: flex-start;
      padding: 6px 0;
      border-top: 1px solid var(--line);
    }

    .owner {
      flex: none;
      margin-top: 2px;
      padding: 0 5px;
      font-size: 10px;
      line-height: 16px;
      border: 1px solid currentcolor;
      border-radius: 4px;

      &.is-backend {
        color: #6ea0ff;
      }

      &.is-decision {
        color: #f2b45c;
      }

      &.is-frontend {
        color: #4fc7b0;
      }
    }

    .text {
      color: var(--ink);
    }
  }

  &__foot {
    margin: 10px 0 0;
    font-size: 10.5px;
    opacity: 0.85;
  }
}
</style>
