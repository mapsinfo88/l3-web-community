<script setup lang="ts">
defineProps<{
  title: string;
  counts?: string;
}>();
</script>

<template>
  <header class="wb-head">
    <div>
      <h2 class="wb-head__title">{{ title }}</h2>
      <p v-if="counts" class="wb-head__counts">{{ counts }}</p>
    </div>
    <div v-if="$slots.ops" class="wb-head__ops">
      <slot name="ops" />
    </div>
  </header>
</template>
