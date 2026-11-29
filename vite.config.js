import { defineConfig } from 'vite';

// base './' = relative asset paths, so the same build works on GitHub Pages under /<repository-name>/ (D-032)
// and from any other folder or static host.
export default defineConfig({
  base: './',
});
