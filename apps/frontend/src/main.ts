import './assets/main.css'
import 'primeicons/primeicons.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createHead } from '@unhead/vue/client'

import App from './App.vue'
import router from './router'
import PrimeVue from 'primevue/config'
import { definePreset } from '@primeuix/themes'
import Lara from '@primeuix/themes/lara'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import { i18n } from './i18n'

// PrimeVue 4 no longer ships precompiled theme CSS: the theme is a preset applied at runtime.
// Lara with a blue primary palette matches the former `lara-light-blue` theme.
const LaraBlue = definePreset(Lara, {
  semantic: {
    primary: {
      50: '{blue.50}',
      100: '{blue.100}',
      200: '{blue.200}',
      300: '{blue.300}',
      400: '{blue.400}',
      500: '{blue.500}',
      600: '{blue.600}',
      700: '{blue.700}',
      800: '{blue.800}',
      900: '{blue.900}',
      950: '{blue.950}',
    },
  },
})

const app = createApp(App)
const pinia = createPinia()
const head = createHead()

app.use(head)
app.use(PrimeVue, {
  theme: {
    preset: LaraBlue,
    // Dark mode follows the class toggled by useTheme, not the OS preference.
    options: { darkModeSelector: '.my-app-dark' },
  },
})
app.use(router)
app.use(pinia)
app.use(i18n)
app.use(ToastService)
app.use(ConfirmationService)
app.component('Toast', Toast)
app.component('ConfirmDialog', ConfirmDialog)

app.mount('#app')
