import { defineConfig } from 'rollup';
import typescript from '@rollup/plugin-typescript';
import terser from '@rollup/plugin-terser';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

const devMode = process.env.NODE_ENV === 'development';
const external = ['react', 'react-dom'];
// Classic `React.createElement` output: React 16.14/17 have no `exports` map, so a bare
// `react/jsx-runtime` import cannot be resolved by Node ESM or webpack `.mjs` (facebook/react#20235).
// scripts/verify-dist.mjs fails the build if a jsx-runtime import ever comes back.
const jsx = 'react';

export default defineConfig([
  // ESM build + declarations
  {
    input: 'src/index.ts',
    output: {
      file: 'dist/index.mjs',
      format: 'esm',
      sourcemap: devMode
    },
    external,
    plugins: [
      nodeResolve(),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.json',
        jsx,
        declaration: true,
        declarationDir: 'dist',
        exclude: ['**/*.test.*', '**/__tests__/**']
      }),
      ...(devMode ? [] : [terser({ compress: { passes: 2 } })])
    ]
  },
  // CJS build
  {
    input: 'src/index.ts',
    output: {
      file: 'dist/index.cjs',
      format: 'cjs',
      sourcemap: devMode,
      exports: 'named',
      // `import * as React` only reads named members (createElement, hooks, useId); React's CJS
      // exports object already is that namespace, so skip Rollup's namespace-copy helper.
      interop: 'esModule'
    },
    external,
    plugins: [
      nodeResolve(),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.json',
        jsx,
        declaration: false,
        exclude: ['**/*.test.*', '**/__tests__/**']
      }),
      ...(devMode ? [] : [terser({ compress: { passes: 2 } })])
    ]
  }
]);
