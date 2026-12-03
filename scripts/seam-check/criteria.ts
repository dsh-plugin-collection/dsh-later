/**
 * 管子接缝的像素判据（issue #42 §2）。
 *
 * 纯函数、不碰 I/O、不碰浏览器 —— 因此既能被 `tests/` 用仓库里**已采集的真实帧**
 * 直接验证，也能被 capture 脚本复用。判据本身必须可证伪：本模块的测试用一对
 * 已知好/已知坏的真图（`demo-schemeB2-seam.png` 与 `demo-scheme0-seam.png`）
 * 要求它**必须区分得开**，只要求"全绿"是假安全感。
 *
 * ## 为什么判据是"相对偏离"而不是"找 border-l1 那个色值"
 *
 * #42 原文写的是「不存在一整行 `border-l1` 色像素连续横贯面板宽度」。但截图里
 * 拿不到 CSS 变量，只能拿像素；而 `border-l1` 在深/浅主题下取值不同，浅色主题下
 * 描边甚至可能**比面板背景更暗**。所以这里判「该行与接缝带中位亮度的偏离超过阈值」，
 * **方向无关**，一套判据同时覆盖两个主题。
 *
 * @module dsh-later/scripts/seam-check/criteria
 */

/**
 * 解码后的 RGB 图。
 *
 * 只声明判据要用到的三项（`png.ts` 的 `PngImage` 结构相同）。这里**不 import 那个模块**：
 * 判据要能被合成图与任意来源的 PNG 喂进来，把 `decodePngRgb` 的返回类型绑死等于要求
 * 调用方也走同一条解码路径（合成图与已入库的帧都不走它）。
 */
export interface RgbImage {
  /** 宽（图像像素）。 */
  width: number;
  /** 高（图像像素）。 */
  height: number;
  /** 通道数（恒为 3）。 */
  channels: number;
  /** 紧凑 RGB 缓冲。 */
  data: Buffer;
}

/** {@link detectSideStrokeContinuity} 的可选项。 */
export interface SideStrokeOptions {
  /** 左侧缘的列下标。 */
  x0?: number;
  /** 右侧缘的列下标。 */
  x1?: number;
  /** 管子顶部行。 */
  yTop?: number;
  /** 管子底部行。 */
  yBottom?: number;
  /** 视为"偏离"的最小亮度差，默认 12。 */
  delta?: number;
  /** 相邻行描边列的最大允许漂移，默认 1.5。 */
  tolerance?: number;
  /** 内外基准的采样窗口半宽，默认 3。 */
  window?: number;
}

/** {@link detectSideStrokeContinuity} 的结论。 */
export interface SideStrokeVerdict {
  /** 左右两侧都连续。 */
  pass: boolean;
  /** 左侧结论。 */
  left: { found: number; breaks: number; maxDrift: number };
  /** 右侧结论。 */
  right: { found: number; breaks: number; maxDrift: number };
  /** 采样总行数。 */
  total: number;
}

/** {@link assertPixelIdentical} 的结论。 */
export interface PixelIdenticalVerdict {
  /** 逐像素完全相同。 */
  pass: boolean;
  /** 判红的原因。 */
  reason?: string;
  /** 不同的像素数（尺寸不同时为 null）。 */
  diffPixels: number | null;
  /** 总像素数（尺寸不同时缺）。 */
  totalPixels?: number;
  /** 单通道最大差值。 */
  maxChannelDiff?: number;
}

/** {@link detectRoundedTopCorners} 的可选项。 */
export interface CornerOptions {
  /** 待检查的面板顶边行（图像行下标）。 */
  topY?: number;
  /** 角上探针列数，默认 16。 */
  cornerProbe?: number;
  /** 视为"偏离"的最小亮度差，默认 12。 */
  delta?: number;
  /** 缺口列数的判定阈值，默认 6。 */
  minOffsetColumns?: number;
}

/** {@link detectRoundedTopCorners} 的结论。 */
export interface CornerVerdict {
  /** 是否存在圆角（左右任一侧缺口达到阈值）。 */
  rounded: boolean;
  /** 左侧缺口列数。 */
  leftOffsetColumns: number;
  /** 右侧缺口列数。 */
  rightOffsetColumns: number;
  /** 面板内部亮度基准。 */
  innerLuminance: number;
}

/** {@link detectSeamLine} 的可选项（长度一律是**图像像素**，见上面「单位规则」）。 */
export interface SeamOptions {
  /** 接缝锚点行（单一，图像行下标）。 */
  seamY?: number;
  /** 更精确的形式：两个锚点 `[队列面板底边, 提醒面板顶边]`。 */
  seams?: readonly number[];
  /** 采样带半宽，默认 2。 */
  band?: number;
  /** 视为"偏离"的最小亮度差，默认 12。 */
  delta?: number;
  /** 连续段占行宽的判定阈值，默认 0.9。 */
  spanRatio?: number;
}

/** 采样带里偏离最严重的一行。 */
export interface SeamRowHit {
  /** 该行的图像行下标。 */
  y: number;
  /** 最长连续偏离段占行宽的比例。 */
  spanRatio: number;
  /** 该行平均亮度。 */
  luminance: number;
  /** 与采样带中位亮度的差。 */
  deviation: number;
}

/** {@link detectSeamLine} 的结论。 */
export interface SeamVerdict {
  /** 判定结论。 */
  pass: boolean;
  /** 采样带的中位亮度（相对偏离的基准）。 */
  baseline: number;
  /** 实际采样的行区间 `[y0, y1]`。 */
  band: [number, number];
  /** 偏离最大的那一行。 */
  worst: SeamRowHit;
  /** 判定用的阈值（写进结论便于复核）。 */
  thresholds: { delta: number; spanRatio: number; band: number };
}

/**
 * ## 单位规则（#62 的落点，先看这条再看下面的函数）
 *
 * 本模块是**逐像素**的纯函数，所有长度参数（行/列下标、带宽、探针列数、缺口列数、
 * 容差）一律是**图像像素** —— 也就是喂进来的那张 PNG 自己的行列下标。判据不知道
 * CSS 的存在，也不该知道：合成图没有 DPR 概念，真实帧的 DPR 又只有采集脚本知道。
 *
 * #62 之前的 bug 恰恰是**两个单位混用**：`capture-demo.mjs` 用 `getBoundingClientRect()`
 * 的 CSS px 算出锚点写进 manifest，本模块却拿它当图像行下标去切 `img.data`。DPR=1 时
 * 两者数值相等，所以八帧全绿是**巧合**；DPR=2 时 `page.screenshot({clip})` 仍按 CSS px
 * 收参数、PNG 却是 2 倍密度，锚点会指到真实位置上方一半的地方。
 *
 * 统一方向选「**判据吃图像像素，换算只发生在采集侧**」，而不是「全链路 CSS px、
 * 判据内部再乘 dpr」，理由有两条：
 *
 *   1. 判据要能继续吃合成图与任意来源的 PNG —— 让它们都带一个 `dpr` 参数，等于把
 *      采集细节塞进判定逻辑，而"这条线横贯了多少行宽"与 DPR 无关；
 *   2. 换算只有在**同时握着未取整的 CSS 坐标、裁图原点和 DPR** 的地方才无损，那只有
 *      采集脚本（见 `capture-demo.mjs` 的 `toCropPx()`：先减原点、再乘 dpr、最后取整）。
 *
 * 于是本模块只补一个显式换算口 `toImagePx()`：给「按 1x 定标」的长度（#42 原文的
 * ±2px 带宽、16px 圆角探针、6 列缺口阈值……）在调用侧换算成图像像素，保证 2x 帧
 * 量的是**同一段物理距离**——否则判据 1/2/3 在 2x 下用的是半宽的尺，"两档判定一致"
 * 这条验收就失去意义（实测差异见 `docs/notes/dock-alignment.md` §8 第 10 项）。
 *
 * @param cssPx 按 1x（CSS px）定标的长度
 * @param dpr   采集帧的 deviceScaleFactor，默认 1（1x 帧上恒等，既有调用点行为不变）
 * @returns 图像像素下该长度对应的整数
 */
export function toImagePx(cssPx: number, dpr = 1): number {
  if (!Number.isFinite(cssPx)) throw new Error('toImagePx: 缺 cssPx');
  if (!(dpr > 0)) throw new Error(`toImagePx: dpr 必须是正数，实得 ${dpr}`);
  return Math.round(cssPx * dpr);
}

/** 行的平均亮度（Rec.601 加权，比简单均值更贴近人眼对"线"的感知）。 */
export function rowLuminance(row: Buffer | readonly number[], width: number): number {
  const px = row as readonly number[];
  let sum = 0;
  for (let x = 0; x < width; x += 1) {
    sum += 0.299 * (px[x * 3] as number) + 0.587 * (px[x * 3 + 1] as number) + 0.114 * (px[x * 3 + 2] as number);
  }
  return sum / width;
}

function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const lo = s[mid - 1] as number;
  const hi = s[mid] as number;
  return s.length % 2 === 0 ? (lo + hi) / 2 : hi;
}

/**
 * 某行内「与基准亮度偏离超过 delta 的最长连续像素段」占行宽的比例。
 *
 * 用"最长连续段"而非"偏离像素总数"，是因为缺陷形态就是**一条连续的线**；
 * 文字抗锯齿、图标边缘也会产生偏离像素，但它们是零散的，撑不到 spanRatio。
 */
export function maxDeviationSpan(
  row: Buffer | readonly number[],
  width: number,
  baseline: number,
  delta: number,
): number {
  const px = row as readonly number[];
  let best = 0;
  let cur = 0;
  for (let x = 0; x < width; x += 1) {
    const lum = 0.299 * (px[x * 3] as number) + 0.587 * (px[x * 3 + 1] as number) + 0.114 * (px[x * 3 + 2] as number);
    if (Math.abs(lum - baseline) > delta) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return best / width;
}

/**
 * 判据 1：接缝带内不得存在横贯宽度的线。
 *
 * @param img decodePngRgb 的结果
 * @param opts.seamY 接缝锚点行（单一，**图像行下标**）。采集脚本由几何算出，不是猜的。
 * @param opts.seams 更精确的形式：两个锚点 `[队列面板底边, 提醒面板顶边]`（图像行下标）。
 *   **B2 的 3px 消缝重叠让这两个值不相等**，缝线可能落在两者之间 —— 只取单点 ±2px
 *   会漏判。实测踩过：scheme0 对照组的缝线在 `ssBody.top`(171)，而按 #42 原文取
 *   `hostPanel.bottom`(174)±2 的带恰好错过它，把一个**已知有缺陷**的帧判成 PASS。
 *   所以真实采集应传 `seams`；`seamY` 保留给单锚点场景（如已裁好的固定基准图）。
 * @param opts.band 采样带半宽，默认 2（#42 原文「±2px」）——**单位是图像像素**，
 *   在 DPR=2 的帧上要判同一段物理距离就得传 `toImagePx(2, 2)`，直接用默认值等于把
 *   窗口砍半。锚点同理：`seams` 必须是图像行下标（采集脚本已按此换算好）。
 * @param opts.delta 视为"偏离"的最小亮度差，默认 12
 * @param opts.spanRatio 连续段占行宽的判定阈值，默认 0.9
 */
export function detectSeamLine(img: RgbImage, {
  seamY, seams, band = 2, delta = 12, spanRatio = 0.9,
}: SeamOptions = {}): SeamVerdict {
  if (img === undefined || img === null) throw new Error('detectSeamLine: 缺 img');
  const anchors: readonly number[] | null = seams ?? (Number.isFinite(seamY) ? [seamY as number] : null);
  if (anchors === null) throw new Error('detectSeamLine: 需要 seamY 或 seams（由几何算出，不要猜）');
  for (const a of anchors) {
    if (!Number.isFinite(a)) throw new Error(`detectSeamLine: 锚点必须是数字，收到 ${a}`);
  }
  const lo = Math.round(Math.min(...anchors));
  const hi = Math.round(Math.max(...anchors));
  const y0 = Math.max(0, lo - band);
  const y1 = Math.min(img.height - 1, hi + band);
  if (y1 <= y0) throw new Error(`detectSeamLine: 采样带越界 (anchors=${anchors}, h=${img.height})`);

  const rows: Array<{ y: number; row: Buffer }> = [];
  for (let y = y0; y <= y1; y += 1) {
    rows.push({ y, row: img.data.subarray(y * img.width * 3, (y + 1) * img.width * 3) });
  }
  const baseline = median(rows.map((r) => rowLuminance(r.row, img.width)));

  /** 采样带里偏离最大的那一行（`band` 至少 1 行，循环必跑，故最终非 null）。 */
  let worst: SeamRowHit | null = null;
  for (const r of rows) {
    const span = maxDeviationSpan(r.row, img.width, baseline, delta);
    const lum = rowLuminance(r.row, img.width);
    const hit: SeamRowHit = { y: r.y, spanRatio: span, luminance: lum, deviation: lum - baseline };
    if (worst === null || span > worst.spanRatio) worst = hit;
  }
  if (worst === null) throw new Error('detectSeamLine: 采样带为空（不该发生：y1 > y0 已校验）');

  return {
    pass: worst.spanRatio < spanRatio,
    baseline,
    band: [y0, y1],
    worst,
    /** 判定用的阈值，写进结论里便于复核，不让人去猜是不是"调参调出来的通过"。 */
    thresholds: { delta, spanRatio, band },
  };
}

/**
 * 判据 3：整根管子只允许最顶部两个圆角。
 *
 * 做法：在给定"面板顶边行"处，检查左右两端是否存在**圆角造成的背景缺口**
 * （角上若干列的亮度贴合面板背景而非描边）。顶边应当无缺口。
 *
 * @param opts.topY 待检查的面板顶边行（图像行下标；采集侧按 dpr 换算好写进 manifest 的 `panelTopInCrop`）
 * @param opts.cornerProbe 从边缘向内探测的列数（圆角半径量级）。#42 定标的 16 是 **CSS px**，
 *   2x 帧要判同一段弧就得传 `toImagePx(16, 2)`，默认值只在 1x 帧上等价。
 * @param opts.minOffsetColumns 判为圆角所需的最小缺口列数，默认 6（同样是 1x/CSS 定标，
 *   非 1x 帧请用 `toImagePx(6, dpr)`，否则 2x 下缺口列数翻倍会让阈值形同虚设）。
 *   **这个阈值是按几何真值定标的，不是拍的**：在 `docs/media/seam-matrix` 的 8 帧上，
 *   直角组（计算 `border-radius: 0px`）缺口 1–3 列，圆角组（16px）缺口 11–12 列。
 *   定成 2 会把深色直角帧的描边抗锯齿（3 列）误报成圆角 —— 实测踩过。
 */
export function detectRoundedTopCorners(img: RgbImage, {
  topY, cornerProbe = 16, delta = 12, minOffsetColumns = 6,
}: CornerOptions = {}): CornerVerdict {
  if (topY === undefined || !Number.isFinite(topY)) throw new Error('detectRoundedTopCorners: 需要 topY');
  const row = img.data.subarray(topY * img.width * 3, (topY + 1) * img.width * 3);
  const inner = rowLuminance(row, img.width);
  const probe = (from: number, to: number, step: number): number => {
    let off = 0;
    for (let x = from; x !== to; x += step) {
      const lum = 0.299 * (row[x * 3] as number)
        + 0.587 * (row[x * 3 + 1] as number)
        + 0.114 * (row[x * 3 + 2] as number);
      if (Math.abs(lum - inner) > delta) off += 1;
    }
    return off;
  };
  const left = probe(0, Math.min(cornerProbe, img.width), 1);
  const right = probe(img.width - 1, Math.max(img.width - 1 - cornerProbe, 0), -1);
  return {
    /** 有圆角时，角上会出现若干列与面板内部亮度不同（背景透出）。 */
    rounded: left >= minOffsetColumns || right >= minOffsetColumns,
    leftOffsetColumns: left,
    rightOffsetColumns: right,
    innerLuminance: inner,
  };
}

/**
 * 判据 2：管子左右缘的描边列从队列顶到提醒底连续、无 x 漂移。
 *
 * 需要**整根管子**的纵向范围（接缝裁图不足以判），由 capture 脚本传入几何。
 *
 * ## 实现要点（第一版这里是错的，别退回去）
 *
 * 第一版拿**整行平均亮度**当"面板内部"基准，逐行在 `edgeX±4` 里找偏离基准的列。
 * 那个基准是面板内(31)与面板外(16)的混合值，于是描边列(62)的偏离被算小、找不到，
 * 所有帧（包括已知良好的 B2）一律判 false —— 因为该函数**从未被任何真实输入喂过**，
 * 写成什么样都不会有人发现。
 *
 * 正确做法：**逐行在边缘内外各取一小段的中位数**作为"背景"与"内部"两个基准，
 * 描边列必须**同时**显著偏离两者（比两者都亮或都暗），且夹在两者之间。
 * 这样与主题无关（浅色下描边可能比内部暗），也不依赖整行统计。
 */
export function detectSideStrokeContinuity(img: RgbImage, {
  x0, x1, yTop, yBottom, delta = 12, tolerance = 1.5, window: w = 3,
}: SideStrokeOptions = {}): SideStrokeVerdict {
  for (const [k, v] of Object.entries({ x0, x1, yTop, yBottom })) {
    if (!Number.isFinite(v)) throw new Error(`detectSideStrokeContinuity: 缺 ${k}`);
  }
  const lumAt = (row: Buffer, x: number): number =>
    0.299 * (row[x * 3] as number) + 0.587 * (row[x * 3 + 1] as number) + 0.114 * (row[x * 3 + 2] as number);
  const medianAt = (row: Buffer, from: number, to: number): number | null => {
    const vals: number[] = [];
    for (let x = Math.max(0, from); x <= Math.min(img.width - 1, to); x += 1) vals.push(lumAt(row, x));
    if (vals.length === 0) return null;
    vals.sort((a, b) => a - b);
    const hit = vals[vals.length >> 1];
    return hit === undefined ? null : hit;
  };

  const probeEdge = (edgeX: number, outward: number): { found: number; breaks: number; maxDrift: number } => {
    let found = 0; let breaks = 0; let maxDrift = 0; let prev: number | null = null;
    const lo = Math.round(yTop as number); const hi = Math.round(yBottom as number);
    for (let y = lo; y <= hi; y += 1) {
      if (y < 0 || y >= img.height) continue;
      const row = img.data.subarray(y * img.width * 3, (y + 1) * img.width * 3);
      // 外侧（背景）与内侧（面板）各取一段中位数，窗口紧贴候选描边列
      const outer = outward < 0 ? medianAt(row, edgeX - 1 - w * 2, edgeX - 2) : medianAt(row, edgeX + 2, edgeX + 1 + w * 2);
      const inner = outward < 0 ? medianAt(row, edgeX + 2, edgeX + 1 + w * 2) : medianAt(row, edgeX - 1 - w * 2, edgeX - 2);
      if (outer === null || inner === null) { breaks += 1; continue; }
      // 描边列：显著偏离内外两个基准，且位于两者之间（夹心结构）
      let bestX: number | null = null; let bestScore = 0;
      for (let x = Math.max(0, Math.round(edgeX) - 3); x <= Math.min(img.width - 1, Math.round(edgeX) + 3); x += 1) {
        const l = lumAt(row, x);
        const dOuter = Math.abs(l - outer);
        const dInner = Math.abs(l - inner);
        const between = (l >= Math.min(outer, inner) - 1) && (l <= Math.max(outer, inner) + 1);
        if (dOuter > delta && dInner > delta && !between && Math.min(dOuter, dInner) > bestScore) {
          bestScore = Math.min(dOuter, dInner); bestX = x;
        }
      }
      if (bestX === null) { breaks += 1; continue; }
      found += 1;
      const drift = Math.abs(bestX - edgeX);
      if (drift > maxDrift) maxDrift = drift;
      if (prev !== null && Math.abs(bestX - prev) > tolerance) breaks += 1;
      prev = bestX;
    }
    return { found, breaks, maxDrift };
  };
  const left = probeEdge(x0 as number, -1);
  const right = probeEdge(x1 as number, 1);
  const total = Math.round(yBottom as number) - Math.round(yTop as number) + 1;
  return {
    pass: left.breaks === 0 && right.breaks === 0
      && left.found >= total * 0.95 && right.found >= total * 0.95,
    left, right, total,
  };
}

/**
 * 判据 4：solo（只有提醒条）与修复前基线逐像素相同。
 *
 * 两图尺寸必须一致 —— 尺寸不同直接判失败，不做"差不多就行"的缩放，
 * 否则尺寸变化本身就被糊掉了。
 */
export function assertPixelIdentical(a: RgbImage, b: RgbImage): PixelIdenticalVerdict {
  if (a.width !== b.width || a.height !== b.height) {
    return { pass: false, reason: `尺寸不同 ${a.width}x${a.height} vs ${b.width}x${b.height}`, diffPixels: null };
  }
  /**
   * `diff` 逐字节数的是**通道**，而 `totalPixels` 是**像素** —— 第一版把通道数直接
   * 当 `diffPixels` 返回，于是 3 通道下会报出 `diffPixels` 比 `totalPixels` 还大的
   * 荒谬值（实测 109613 > 36540）。改成按像素归并，并单独给出最大通道差。
   */
  let diffPixels = 0;
  let maxChannelDiff = 0;
  for (let p = 0; p < a.width * a.height; p += 1) {
    let pixelDiffers = false;
    for (let c = 0; c < 3; c += 1) {
      const d = Math.abs((a.data[p * 3 + c] as number) - (b.data[p * 3 + c] as number));
      if (d > 0) pixelDiffers = true;
      if (d > maxChannelDiff) maxChannelDiff = d;
    }
    if (pixelDiffers) diffPixels += 1;
  }
  const totalPixels = a.width * a.height;
  return { pass: diffPixels === 0, diffPixels, totalPixels, maxChannelDiff };
}
