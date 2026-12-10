// 页面或其他应用内调用者的只读入口；Agent 使用同一个规则入口和已有 ctx.records。
import { loadRecords } from './storage.js';
import { executeRecordAction } from '../rules/personal-records.js';

export const executePersonalRecordAction = (action, input = {}) => executeRecordAction(action, input, { records: loadRecords(), now: Date.now() });
