import { createRouter, createWebHistory } from 'vue-router';
import ExperimentsView from '../views/ExperimentsView.vue';
import ExperimentDetailView from '../views/ExperimentDetailView.vue';
import RunInspectorView from '../views/RunInspectorView.vue';
import TasksView from '../views/TasksView.vue';
import ConfigsView from '../views/ConfigsView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: ExperimentsView },
    { path: '/tasks', component: TasksView },
    { path: '/configs', component: ConfigsView },
    { path: '/experiments/:id', component: ExperimentDetailView },
    { path: '/runs/:id', component: RunInspectorView },
  ],
});