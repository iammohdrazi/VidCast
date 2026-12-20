import { describe, expect, it } from 'vitest';
import {
  createDefaultProject,
  parseProject,
  serializeProject
} from '../src/renderer/services/projectIO';

describe('.vidcast project serialization', () => {
  it('round-trips a default project losslessly', () => {
    const proj = createDefaultProject();
    const json = serializeProject(proj);
    const parsed = parseProject(json);
    expect(parsed.format).toBe('vidcast');
    expect(parsed.segments.length).toBe(proj.segments.length);
    expect(parsed.aspectRatio).toBe('16:9');
  });

  it('rejects invalid format files', () => {
    expect(() => parseProject('{"format":"other","segments":[]}')).toThrow();
  });
});
