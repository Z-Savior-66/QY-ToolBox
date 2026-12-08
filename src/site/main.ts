import { createApp } from 'vue'
import Landing from './Landing.vue'
import '../style.css'

// 兼容旧版根路径工具链接，直接跳转到工具箱
if (location.hash.startsWith('#/tool/')) {
  location.replace(`app/${location.hash}`)
}

createApp(Landing).mount('#site')
