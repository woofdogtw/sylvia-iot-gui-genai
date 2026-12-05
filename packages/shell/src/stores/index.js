import { defineStore } from '#q-app'
import { createPinia } from 'pinia'

export default defineStore(function (/* { ssrContext } */) {
  const pinia = createPinia()
  return pinia
})
