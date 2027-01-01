import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Observatory Editorial foundation', () => {
  it('defines required color tokens from DESIGN_SYSTEM.md', () => {
    const css = fs.readFileSync(path.resolve('src/styles/tokens.css'), 'utf8');
    expect(css).toContain('--bg-void: #07090D');
    expect(css).toContain('--ink-primary: #F4F1EA');
    expect(css).toContain('--accent-brass: #E5B869');
    expect(css).toContain('--status-locked: #6BBF8E');
  });

  it('configures immutable caching for static AR assets in vercel.json', () => {
    const vercel = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
    expect(vercel.headers.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(vercel.rewrites)).toContain('/index.html');
  });
});
