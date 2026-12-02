// 平台接口：账号级存储，跟账号走（同一账号每家智能体存一份，30 天滚动）。
// 能不能跨设备读到还没实测（票 21）。全项目只有 platform/ 下的文件导入平台的接口模块。

import { createOpenAPI } from 'open';

const COMPANY = 'fitcoach';
let pending = null;
const open = () => (pending = pending || createOpenAPI());

// 存一段文本。返回平台的原始结果，调用方自己看 code 和 msg。
export async function saveMeta(meta) {
  const api = await open();
  return api.agent.saveThirdToken({ body: { company: COMPANY, token: 'synctest', meta } });
}

// 读刚才存的那段文本。返回平台的原始结果，文本在 data.meta 里。
export async function loadMeta() {
  const api = await open();
  return api.agent.getThirdToken();
}

// 当前登录账号的信息。返回平台的原始结果，账号标识在 data.accountId 里。
export async function profile() {
  const api = await open();
  return api.account.getProfile();
}
