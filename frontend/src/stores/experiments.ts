import { defineStore } from 'pinia';
import { getJson } from '../api/client';

export const useExperiments = defineStore('experiments', {
  state: () => ({ list: [] as any[], loading: false }),
  actions: {
    async load() { this.loading = true; this.list = await getJson('/experiments'); this.loading = false; },
  },
});