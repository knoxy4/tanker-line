import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/** The lint rule is the only thing keeping src/core pure; prove it fires. */
describe('src/core import boundary', () => {
  const eslint = new ESLint();
  const lint = async (code: string) => {
    const [res] = await eslint.lintText(code, { filePath: 'src/core/__boundary_probe__.ts' });
    return res!.messages.map((m) => m.ruleId);
  };

  it('rejects pixi.js, react and zustand imports', async () => {
    expect(await lint(`import { Application } from 'pixi.js';\nexport const a = Application;\n`)).toContain('no-restricted-imports');
    expect(await lint(`import { useState } from 'react';\nexport const a = useState;\n`)).toContain('no-restricted-imports');
    expect(await lint(`import { create } from 'zustand';\nexport const a = create;\n`)).toContain('no-restricted-imports');
    expect(await lint(`import { x } from '../render/gridTexture';\nexport const a = x;\n`)).toContain('no-restricted-imports');
  });

  it('rejects Math.random, Date.now and DOM globals', async () => {
    expect(await lint(`export const r = Math.random();\n`)).toContain('no-restricted-properties');
    expect(await lint(`export const r = Date.now();\n`)).toContain('no-restricted-properties');
    expect(await lint(`export const r = document.title;\n`)).toContain('no-restricted-globals');
  });

  it('allows a clean core file', async () => {
    expect(await lint(`import { createRng } from './rng';\nexport const r = createRng(1).next();\n`)).toEqual([]);
  });
});
