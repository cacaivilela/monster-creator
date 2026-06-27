import { defineConfig } from 'vite'

// O base precisa apontar para o nome do repositório no GitHub Pages
// para que os assets sejam carregados a partir do caminho correto.
export default defineConfig({
  base: '/monster-creator/',
})
