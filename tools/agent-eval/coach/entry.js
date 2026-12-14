import index from '../../../pages/index/index.ink';
import plan from '../../../pages/plan/index.ink';
import ai from '../../../pages/ai-plan/index.ink';
import history from '../../../pages/history/index.ink';
import library from '../../../pages/library/index.ink';
import train from '../../../pages/train/index.ink';
import { evaluate } from './replay.js';
export const replay = rows => evaluate(rows, {index, plan, 'ai-plan':ai, history, library, train});
export { scoreArchive } from './replay.js';
