import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { revealDirective } from './directives/reveal'
import { installGlobalErrorTracker } from './services/errorTracker'
import './style.css'

const app = createApp(App)
app.directive('reveal', revealDirective)
app.use(createPinia())
app.use(router)
installGlobalErrorTracker(app, router)
app.mount('#app')
