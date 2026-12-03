<script setup lang="ts"></script>

<template>
  <section class="wb-filters">
    <slot />
    <div class="wb-filters__ops">
      <slot name="ops" />
    </div>
  </section>
</template>
