import type { Bundle, Pattern } from "./types.ts";
import { zhCN } from "./zh-CN.ts";

/** Phrase-level Traditional Chinese (Taiwan/HK amateur radio) replacements applied before character conversion. */
const PHRASES: [RegExp, string][] = [
  [/信道/g, "頻道"],
  [/设置/g, "設定"],
  [/固件/g, "韌體"],
  [/实时/g, "即時"],
  [/文件/g, "檔案"],
  [/消息/g, "訊息"],
  [/联系人/g, "聯絡人"],
  [/保存/g, "儲存"],
  [/加载/g, "載入"],
  [/载入/g, "載入"],
  [/默认/g, "預設"],
  [/搜索/g, "搜尋"],
  [/日志/g, "日誌"],
  [/硬件/g, "硬體"],
  [/软件/g, "軟體"],
  [/网络/g, "網路"],
  [/信息/g, "資訊"],
  [/内存/g, "記憶體"],
  [/闪存/g, "快閃記憶體"],
  [/屏幕/g, "螢幕"],
  [/窗口/g, "視窗"],
  [/图标/g, "圖示"],
  [/麦克风/g, "麥克風"],
  [/扬声器/g, "揚聲器"],
  [/剪贴板/g, "剪貼簿"],
  [/控制台/g, "主控台"],
  [/写频线/g, "寫頻線"],
  [/重启/g, "重新啟動"],
  [/恢复原厂/g, "還原原廠"],
  [/原厂/g, "原廠"],
  [/本地/g, "本機"],
  [/电脑/g, "電腦"],
  [/蓝牙/g, "藍牙"],
  [/菜单/g, "選單"],
  [/选项/g, "選項"],
  [/支持/g, "支援"],
  [/刷新/g, "重新整理"],
  [/升级/g, "升級"],
  [/截屏/g, "擷取螢幕"],
  [/自定义/g, "自訂"],
  [/后/g, "後"],
  [/里/g, "裡"],
  [/面/g, "面"],
];

/** Exact 2-character Simplified->Traditional pairs (alignment-safe by construction). */
const PAIRS =
  "与與 业業 东東 两兩 临臨 为為 义義 么麼 亚亞 仅僅 从從 仪儀 优優 会會 传傳 体體 侧側 储儲 关關 内內 册冊 写寫 冲衝 决決 准準 减減 凭憑 击擊 则則 刚剛 删刪 别別 制製 务務 动動 助助 协協 单單 卫衛 厂廠 历歷 压壓 参參 双雙 发發 变變 叠疊 另另 号號 听聽 启啟 响響 唤喚 器器 围圍 国國 图圖 场場 块塊 处處 备備 复複 头頭 实實 宽寬 对對 寻尋 导導 将將 尔爾 属屬 币幣 带帶 帮幫 广廣 库庫 应應 开開 异異 弃棄 张張 弹彈 强強 归歸 当當 录錄 彻徹 径徑 态態 总總 恢恢 悬懸 情情 戏戲 战戰 户戶 执執 扩擴 扫掃 扬揚 扰擾 抢搶 护護 报報 担擔 拟擬 拨撥 择擇 损損 换換 据據 捷捷 排排 接接 控控 推推 描描 提提 插插 搜搜 搭搭 携攜 撤撤 播播 撰撰 操操 效效 敏敏 教教 敬敬 数數 整整 断斷 斯斯 新新 无無 旧舊 时時 显顯 暂暫 替替 机機 权權 条條 极極 构構 标標 栏欄 校校 样樣 核核 格格 框框 案案 桌桌 桥橋 检檢 槽槽 模模 横橫 欢歡 步步 残殘 气氣 氙氙 汉漢 汇匯 汤湯 测測 浏瀏 消消 添添 清清 温溫 源源 滚滾 滤濾 演演 激激 瀑瀑 灭滅 灯燈 灵靈 灾災 点點 热熱 熄熄 独獨 率率 环環 现現 珀珀 珍珍 球球 理理 琥琥 电電 画畫 界界 留留 略略 登登 益益 监監 盖蓋 盘盤 盛盛 码碼 硬硬 确確 磁磁 离離 种種 称稱 移移 程程 稳穩 空空 窄窄 窗窗 站站 竞競 章章 端端 符符 筛篩 签簽 简簡 算算 管管 箱箱 篡篡 类類 精精 糊糊 系係 索索 纠糾 红紅 约約 级級 纬緯 线線 组組 细細 终終 经經 结結 绘繪 给給 络絡 绝絕 统統 继繼 绪緒 续續 绿綠 缀綴 缓緩 编編 缩縮 网網 置置 耗耗 联聯 脉脈 脑腦 航航 节節 芯芯 范範 荐薦 荧螢 获獲 蓝藍 藏藏 虚虛 补補 装裝 观觀 规規 视視 览覽 触觸 警警 计計 认認 议議 记記 许許 设設 访訪 证證 识識 译譯 试試 话話 询詢 该該 详詳 语語 误誤 说說 请請 读讀 调調 谐諧 谢謝 谱譜 败敗 贴貼 费費 资資 赛賽 赠贈 跃躍 距距 跨跨 踪蹤 车車 轨軌 转轉 轮輪 软軟 轻輕 载載 较較 辑輯 输輸 边邊 达達 迁遷 过過 运運 近近 返返 还還 这這 进進 远遠 连連 迹跡 追追 退退 送送 适適 选選 途途 通通 速速 遇遇 道道 遥遙 遵遵 邮郵 邻鄰 部部 都都 配配 醒醒 采采 重重 野野 量量 钟鐘 钠鈉 钮鈕 链鏈 销銷 锁鎖 错錯 键鍵 镜鏡 镭鐳 长長 门門 闪閃 闭閉 问問 闲閒 间間 阅閱 阈閾 队隊 防防 附附 际際 陈陳 降降 限限 除除 随隨 隐隱 隔隔 障障 难難 集集 需需 霓霓 静靜 非非 靠靠 音音 页頁 顶頂 项項 顺順 预預 频頻 颗顆 题題 额額 风風 馈饋 驱驅 驻駐 驾駕 验驗 骑騎 骤驟 高高 鸣鳴 麦麥 黄黃 默默 鼠鼠";

const CHAR_MAP = new Map<string, string>();
for (const pair of PAIRS.split(/\s+/)) {
  if (pair.length === 2 && pair[0] !== pair[1]) CHAR_MAP.set(pair[0], pair[1]);
}

function toTW(s: string): string {
  let out = s;
  for (const [re, rep] of PHRASES) out = out.replace(re, rep);
  let res = "";
  for (const ch of out) res += CHAR_MAP.get(ch) ?? ch;
  return res;
}

const strings: Record<string, string> = {};
for (const [k, v] of Object.entries(zhCN.strings)) {
  strings[k] = toTW(v);
}

// Explicit Traditional Chinese overrides
Object.assign(strings, {
  "Channels & Zones": "頻道與分區",
  "Radio Settings": "電台設定",
  "Live View": "即時畫面",
  "Boot picture": "開機圖片",
  "Back to stock": "還原原廠韌體",
  "User guide ↗": "使用手冊 ↗",
  "Demo radio": "示範電台",
  "Auto (follow the system)": "自動（跟隨系統）",
  "Theme": "佈景主題",
  "Language": "語言",
  "Distance": "距離",
});

const patterns: Pattern[] = (zhCN.patterns ?? []).map(([re, fn]) => [
  re,
  (...args: string[]) => toTW(fn(...args)),
]);

export const zhTW: Bundle = {
  strings,
  patterns,
};
