<script setup lang="ts">
withDefaults(
  defineProps<{
    total: number;
    pageNo: number;
    pageSize: number;
    layout?: string;
    pageSizes?: number[];
  }>(),
  { layout: "total, prev, pager, next", pageSizes: () => [20, 50, 100, 200] }
);
defineEmits<{
  (e: "current-change", value: number): void;
  (e: "size-change", value: number): void;
}>();
</script>

<template>
  <div class="wb-pager">
    <el-pagination
      :current-page="pageNo"
      :layout="layout"
      :page-size="pageSize"
      :page-sizes="pageSizes"
      :total="total"
      @current-change="(value: number) => $emit('current-change', value)"
      @size-change="(value: number) => $emit('size-change', value)"
    />
  </div>
</template>
