import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Layers, Printer, X } from 'lucide-react';
import type { SignConfig } from '../types/sign';
import { calculateLayerBreakdown, COLOR_SCHEMES } from '../lib/geoFormat';
import { generateCombinedSTL, generateMultiColor3MF } from '../lib/export3mf';
import { buildShareableConfigUrl } from '../lib/shareConfig';

interface ExportModalProps {
  open: boolean;
  config: SignConfig;
  initialAction?: 'bambu' | 'download';
  onClose: () => void;
}

interface Built3MFState {
  blob: Blob;
  filename: string;
  sizeBytes: number;
  triangleCount: number;
  partCount: number;
  shareUrl: string;
  qrDataUrl: string | null;
  /** Optional HTTPS protocol URL when running on a host with /api/export-3mf backend */
  bambuProtocolUrl: string | null;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  config,
  initialAction = 'bambu',
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [built, setBuilt] = useState<Built3MFState | null>(null);
  const [flipFaceDown, setFlipFaceDown] = useState(config.printMode === 'inlay');
  const [copied, setCopied] = useState(false);
  const [launchedProtocol, setLaunchedProtocol] = useState(false);

  const scheme = COLOR_SCHEMES[config.colorScheme];
  const breakdown = calculateLayerBreakdown(config);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const launchBambuProtocol = (bambuUrl: string) => {
    setLaunchedProtocol(true);
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = bambuUrl;
    document.body.appendChild(iframe);
    window.setTimeout(() => iframe.remove(), 2000);
  };

  const buildModel = async (autoLaunch: boolean, shouldFlip: boolean) => {
    setLoading(true);
    setError(null);
    setLaunchedProtocol(false);

    try {
      const result = await generateMultiColor3MF(config, {
        flipFaceDownForInlay: shouldFlip,
      });

      // Pure serverless cross-device share URL (works permanently on static Cloudflare Pages!)
      const shareUrl = buildShareableConfigUrl(config, true);
      let bambuProtocolUrl: string | null = null;
      let qrTargetUrl = shareUrl;

      // Opportunistically check if optional backend /api/export-3mf exists (e.g. local/full-stack host)
      try {
        const resp = await fetch('/api/export-3mf', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Filename': result.filename,
          },
          body: result.blob,
        });
        if (resp.ok) {
          const ct = resp.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const data = (await resp.json()) as { bambuUrl?: string };
            if (data.bambuUrl) {
              bambuProtocolUrl = data.bambuUrl;
            }
          }
        }
      } catch {
        // Pure static hosting (Cloudflare Pages): stay 100% client-side with zero error!
      }

      let qrDataUrl: string | null = null;
      try {
        qrDataUrl = await QRCode.toDataURL(qrTargetUrl, {
          width: 180,
          margin: 1,
          color: { dark: '#111318', light: '#FFFFFF' },
        });
      } catch {
        qrDataUrl = null;
      }

      setBuilt({
        blob: result.blob,
        filename: result.filename,
        sizeBytes: result.blob.size,
        triangleCount: result.triangleCount,
        partCount: result.partCount,
        shareUrl,
        qrDataUrl,
        bambuProtocolUrl,
      });

      if (autoLaunch && bambuProtocolUrl) {
        launchBambuProtocol(bambuProtocolUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成 3MF 文件时出错，请重试。');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const defaultFlip = config.printMode === 'inlay';
    setFlipFaceDown(defaultFlip);
    void buildModel(initialAction === 'bambu', defaultFlip);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    if (!built) return;
    try {
      await navigator.clipboard.writeText(built.shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadStl = () => {
    const stl = generateCombinedSTL(config);
    triggerDownload(stl.blob, stl.filename);
  };

  const handleToggleFlip = (checked: boolean) => {
    setFlipFaceDown(checked);
    void buildModel(false, checked);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl bg-white text-[#111318] rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 id="export-modal-title" className="text-base font-bold text-[#111318]">
              Bambu Studio 多色 3MF 导出与打印
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              浏览器本地生成 · 已内置 AMS 耗材颜色、多体部件映射与分层参数
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="关闭导出窗口"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Inlay Orientation Option */}
          {config.printMode === 'inlay' && (
            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={flipFaceDown}
                onChange={(e) => handleToggleFlip(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#111318]"
              />
              <div className="text-xs leading-relaxed">
                <div className="font-semibold text-slate-900">
                  平嵌模式自动翻转 180°（正面朝下贴 PEI 板打印）
                </div>
                <div className="text-slate-600 mt-0.5">
                  推荐开启：文字与黄底同步贴合纹理 PEI 板，成品正面获得磨砂质感且完全平整。
                </div>
              </div>
            </label>
          )}

          {/* Loading or Error */}
          {loading && (
            <div className="py-8 text-center text-sm text-slate-600">
              正在本地封装多色 3MF 网格与 Bambu Studio AMS 配置文件...
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {error}
            </div>
          )}

          {/* Ready State */}
          {!loading && built && (
            <>
              {/* Primary Action Buttons */}
              <div className={built.bambuProtocolUrl ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'grid grid-cols-1 gap-3'}>
                {built.bambuProtocolUrl && (
                  <button
                    type="button"
                    onClick={() => launchBambuProtocol(built.bambuProtocolUrl!)}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-[#F7C600] hover:bg-[#e5b800] text-[#111318] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>一键唤起 Bambu Studio</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => triggerDownload(built.blob, built.filename)}
                  className={`min-h-[48px] px-4 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    built.bambuProtocolUrl
                      ? 'bg-[#111318] hover:bg-slate-800 text-white'
                      : 'bg-[#F7C600] hover:bg-[#e5b800] text-[#111318]'
                  }`}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {built.bambuProtocolUrl
                      ? '下载多色 .3MF 文件'
                      : '下载多色 .3MF（双击直接导入 Bambu Studio）'}
                  </span>
                </button>
              </div>

              {launchedProtocol ? (
                <p className="text-xs text-slate-600 leading-relaxed">
                  已发送 <span className="font-mono">bambustudio://</span> 打开指令。若电脑未自动弹出切片软件，请点击下载 <span className="font-mono">.3MF</span> 后直接双击或拖入 Bambu Studio。
                </p>
              ) : (
                !built.bambuProtocolUrl && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    下载完成后直接双击 <span className="font-mono">.3MF</span> 或拖入 Bambu Studio / OrcaSlicer，软件会自动识别分色部件与 AMS 槽位耗材颜色。
                  </p>
                )
              )}

              {/* File Specs Metadata (Zero-pill clean text) */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-mono tabular-nums border-y border-slate-200 py-3">
                <span className="text-slate-900 font-semibold truncate max-w-[240px]">
                  {built.filename}
                </span>
                <span aria-hidden="true">·</span>
                <span>{(built.sizeBytes / 1024).toFixed(1)} KB</span>
                <span aria-hidden="true">·</span>
                <span>{built.partCount} 个分色部件</span>
                <span aria-hidden="true">·</span>
                <span>{built.triangleCount.toLocaleString()} 三角面</span>
              </div>

              {/* AMS Slot & Color Layer Manifest */}
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 mb-2.5">
                  <Layers className="w-4 h-4 text-slate-700" />
                  <span>AMS 耗材槽位与分层换料表（层高 {config.layerHeightMm} mm）</span>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {breakdown.layers.map((layer) => (
                    <div
                      key={`${layer.slot}-${layer.name}`}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-white"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-4 h-4 rounded-sm border border-black/15 shrink-0"
                          style={{ backgroundColor: layer.hex }}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            AMS 槽位 {layer.slot} · {layer.name}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {layer.hex} ·{' '}
                            {layer.slot === 1
                              ? scheme.base.bambuMaterial
                              : layer.slot === 2
                              ? scheme.legend.bambuMaterial
                              : scheme.accent?.bambuMaterial}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="font-semibold text-slate-900">
                          第 {layer.layerStart}–{layer.layerEnd} 层
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Z {layer.zStartMm}–{layer.zEndMm}mm · ~{layer.estimatedGrams}g
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {breakdown.pauseLayerForSingleExtruder !== null && (
                  <p className="mt-2 text-xs text-slate-600">
                    无 AMS 单色打印机提示：在切片预览滑块拖动至{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      第 {breakdown.pauseLayerForSingleExtruder} 层 (Z ={' '}
                      {config.baseThicknessMm.toFixed(2)} mm)
                    </span>{' '}
                    右键添加「暂停打印 (M600)」手动换黑色料丝即可双色打印。
                  </p>
                )}
              </div>

              {/* Serverless Mobile-to-Desktop Config Transfer QR + Link */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
                {built.qrDataUrl && (
                  <img
                    src={built.qrDataUrl}
                    alt="手机传电脑标牌配置同步二维码"
                    className="w-28 h-28 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                )}
                <div className="flex-1 min-w-0 w-full space-y-2">
                  <div className="text-xs font-semibold text-slate-900">
                    手机现场采集 → 电脑端同步导出（纯静态无过期）
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    标牌经纬度、航向与尺寸参数已编码进链接。手机采集完后，在电脑打开此链接或扫码即可直接下载同一份多色 3MF。
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={built.shareUrl}
                      className="flex-1 min-w-0 px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-700 truncate"
                    />
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copied ? '已复制' : '复制链接'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Secondary STL fallback */}
          {!loading && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
              <span>需要通用单文件网格？</span>
              <button
                type="button"
                onClick={handleDownloadStl}
                className="text-slate-700 hover:text-slate-950 font-medium underline underline-offset-4 flex items-center gap-1 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>下载合并 Binary STL</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
