import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { checkChunk, readsWordPressReact } from './store-app/hosts/wordpress/bundle-check';
const here = path.dirname(fileURLToPath(import.meta.url));
const shims = path.resolve(here, 'store-app/hosts/wordpress/shims');
function wordpressReactOnly() {
    return {
        name: 'rankxai-wordpress-react-only',
        generateBundle(_options, bundle) {
            const chunks = Object.values(bundle).flatMap((c) => (c.type === 'chunk' ? [{ file: c.fileName, code: c.code }] : []));
            const findings = chunks.flatMap((c) => checkChunk(c.file, c.code));
            if (findings.length)
                this.error(`the WordPress build bundles React: ${findings.map((f) => `${f.file}: ${f.marker}`).join('; ')}`);
            if (!readsWordPressReact(chunks.map((c) => c.code)))
                this.error('the WordPress build does not read window.React and window.ReactJSXRuntime (the shims are not wired)');
        },
    };
}
const SOURCE_REPO = 'https://github.com/rankxai/rankxai-wp-plugin';
function sourceNote(root, ids) {
    const own = ids.filter((id) => path.isAbsolute(id) && !id.includes('node_modules'));
    const named = own.slice(0, 3).map((id) => `admin-app/src/${path.relative(root, id).split(path.sep).join('/')}`);
    const more = own.length - named.length;
    const from = named.length ? `Built from ${named.join(', ')}${more > 0 ? ` and ${more} more` : ''}. ` : '';
    return `/*! RankX AI store app. ${from}Full source: admin-app/src in this plugin and ${SOURCE_REPO} (npm ci && npm run build). */
`;
}
function sourceNotes() {
    return {
        name: 'rankxai-source-notes',
        generateBundle: {
            order: 'post',
            handler(_options, bundle) {
                for (const file of Object.values(bundle)) {
                    if (file.type === 'chunk')
                        file.code = sourceNote(here, file.facadeModuleId ? [file.facadeModuleId] : file.moduleIds) + file.code;
                    else if (file.fileName.endsWith('.css') && typeof file.source === 'string')
                        file.source = sourceNote(here, []) + file.source;
                }
            },
        },
    };
}
export default defineConfig({
    root: here,
    base: './',
    plugins: [react(), wordpressReactOnly(), sourceNotes()],
    resolve: {
        alias: [
            { find: /^react\/jsx-runtime$/, replacement: path.join(shims, 'jsx-runtime.ts') },
            { find: /^react\/jsx-dev-runtime$/, replacement: path.join(shims, 'jsx-runtime.ts') },
            { find: /^react-dom\/client$/, replacement: path.join(shims, 'react-dom-client.ts') },
            { find: /^react-dom$/, replacement: path.join(shims, 'react-dom.ts') },
            { find: /^react$/, replacement: path.join(shims, 'react.ts') },
            { find: '@store-host', replacement: path.resolve(here, 'store-app/hosts/wordpress') },
            { find: '@', replacement: path.resolve(here) },
        ],
    },
    publicDir: false,
    build: {
        outDir: 'dist/wordpress',
        emptyOutDir: true,
        manifest: true,
        sourcemap: false,
        target: 'es2020',
        rollupOptions: { input: 'store-app/hosts/wordpress/main.tsx' },
    },
});
