import {
  ChartNoAxesGantt,
  FileInput,
  Info,
  LayoutDashboard,
  ScanLine,
  Wrench,
} from "lucide-react";

export const home = { path: "/", label: "首页", icon: LayoutDashboard };

export const sequence = {
  path: "/sequence",
  label: "序列分析",
  icon: FileInput,
  summary: "导入 DNA / RNA，校验序列并查看碱基组成。",
};

export const features = {
  path: "/features",
  label: "功能识别",
  icon: ScanLine,
  summary: "识别开放阅读框，查看人类参考基因组中的启动子候选窗口和剪接位点。",
};

export const results = {
  path: "/results",
  label: "结果可视化",
  icon: ChartNoAxesGantt,
  summary: "在同一序列上浏览启动子、剪接位点和开放阅读框。",
};

export function resultsUrl(source: string) {
  return `${results.path}?${new URLSearchParams({ source })}`;
}

export const about = { path: "/about", label: "关于项目", icon: Info };
export const toolkit = {
  path: "/toolkit",
  label: "序列工具箱",
  icon: Wrench,
  summary: "反向互补、转录与翻译、密码子统计。",
};

export const workspaces = [sequence, features, toolkit, results];
export const navigation = [home, ...workspaces, about];
