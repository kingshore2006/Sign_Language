import { registerSW } from 'virtual:pwa-register'

export const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    window.dispatchEvent(new Event('signspeak-update-ready'))
  },
  onOfflineReady() {
    window.dispatchEvent(new Event('signspeak-offline-ready'))
  },
})
