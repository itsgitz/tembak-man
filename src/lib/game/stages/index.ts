import type { StageConfig } from './types.js';
import { stage1 } from './stage-1.js';
import { stage2 } from './stage-2.js';
import { stage3 } from './stage-3.js';

/** Every stage in play order. */
export const STAGES: readonly StageConfig[] = [stage1, stage2, stage3];
