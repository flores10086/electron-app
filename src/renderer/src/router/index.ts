import { createRouter, createWebHashHistory } from 'vue-router';

const routes = [
  {
    path: '/',
    name: 'home',
    component:  () => import('@renderer/home/index.vue')
  },
  {
    path: '/viewModel',
    name: 'viewModel',
    component:  () => import('@renderer/components/viewModel.vue')
  },
    {
    path: '/insvToJpg',
    name: 'insvToJpg',
    component:  () => import('@renderer/components/insvToJpg.vue')
  },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes
});

export default router;
