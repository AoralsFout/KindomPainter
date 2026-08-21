<template>
    <router-view />
</template>

<script setup lang="js">
// 禁用右键菜单
document.addEventListener('contextmenu', function (event) {
    event.preventDefault();
});
</script>
