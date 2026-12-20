import { defineConfig } from 'rollup';
import typescript from '@rollup/plugin-typescript';
import terser from '@rollup/plugin-terser';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

const devMode = process.env.NODE_ENV === 'development';
const external = ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'];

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
      exports: 'named'
    },
    external,
    plugins: [
      nodeResolve(),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.json',
        declaration: false,
        exclude: ['**/*.test.*', '**/__tests__/**']
      }),
      ...(devMode ? [] : [terser({ compress: { passes: 2 } })])
    ]
  }
]);
