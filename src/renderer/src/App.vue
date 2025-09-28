<template>
  <div id="app">
    <RouterView />
  </div>
</template>

<script setup lang="ts">
import {  RouterView } from 'vue-router'
</script>

<style>
body,
html {
  margin: 0;
  padding: 0;
}

#app{
    height: 100vh;
    width: 100vw;
}

.flex-float {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.flex {
  display: flex;
  align-items: center;
}
</style>