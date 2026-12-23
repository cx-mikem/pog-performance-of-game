import { domOverlayColor as oc } from "./overlayTokens";

export const STYLES = `
.pog-root { position: fixed; top: 12px; left: calc(100vw - 372px); width: 360px; max-height: calc(100vh - 24px);
  background: ${oc.panelBg}; color: ${oc.text}; font: 11px/1.4 ui-monospace, Menlo, Consolas, monospace;
  border: 1px solid ${oc.border}; border-radius: 8px; box-shadow: 0 8px 30px ${oc.panelShadow};
  z-index: 2147483600; display: flex; flex-direction: column; backdrop-filter: blur(6px); }
.pog-header { display: flex; align-items: center; padding: 6px 8px; border-bottom: 1px solid ${oc.border}; gap: 6px;
  cursor: grab; user-select: none; touch-action: none; }
.pog-header.dragging { cursor: grabbing; }
.pog-title { font-weight: 600; flex: 1; letter-spacing: 0.04em; color: ${oc.accent}; pointer-events: none; }
.pog-btn { background: transparent; color: ${oc.text}; border: 1px solid ${oc.buttonBorder}; border-radius: 4px;
  padding: 2px 6px; font: inherit; cursor: pointer; }
.pog-btn:hover { background: ${oc.buttonHoverBg}; }
.pog-btn.active { background: ${oc.activeBg}; border-color: ${oc.activeBorder}; }
.pog-tabs { display: flex; flex-wrap: wrap; gap: 3px; padding: 6px 8px; border-bottom: 1px solid ${oc.border}; }
.pog-tabs .pog-btn { font-size: 10px; padding: 2px 5px; }
.pog-body { flex: 1; overflow-y: auto; padding: 6px 8px; }
.pog-row { display: flex; align-items: center; gap: 6px; padding: 3px 0; cursor: pointer;
  border-bottom: 1px dashed ${oc.subtleBorder}; }
.pog-row:hover { background: ${oc.rowHoverBg}; }
.pog-row.selected { background: ${oc.rowSelectedBg}; }
.pog-row.inactive { opacity: 0.45; }
.pog-row .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pog-row .val { color: ${oc.valueText}; font-variant-numeric: tabular-nums; min-width: 56px; text-align: right; }
.pog-row .unit { color: ${oc.mutedText}; font-size: 10px; white-space: nowrap; }
.pog-row canvas { background: ${oc.insetBg}; border: 1px solid ${oc.insetBorder}; border-radius: 2px; }
.pog-detail { border-top: 1px solid ${oc.border}; padding: 6px 8px; max-height: 45vh; overflow-y: auto;
  background: ${oc.detailBg}; }
.pog-detail h4 { margin: 6px 0 2px; font-size: 11px; color: ${oc.accent}; }
.pog-kv { display: flex; gap: 6px; }
.pog-kv .k { color: ${oc.mutedText}; min-width: 110px; }
.pog-kv .v { color: ${oc.text}; overflow-wrap: anywhere; }
.pog-stats { color: ${oc.mutedText}; font-size: 10px; font-variant-numeric: tabular-nums; }
.pog-stats b { color: ${oc.text}; font-weight: 400; margin-right: 6px; }
.pog-pill { display: inline-block; padding: 0 5px; border-radius: 8px; background: ${oc.activeBg};
  color: ${oc.accent}; margin-right: 4px; font-size: 10px; }
.pog-empty { color: ${oc.mutedText}; padding: 12px 4px; text-align: center; }
.pog-empty-card { color: ${oc.mutedText}; padding: 10px 8px; }
.pog-empty-card .title { color: ${oc.valueText}; font-weight: 600; margin-bottom: 4px; }
.pog-empty-card .desc { font-size: 10px; line-height: 1.5; margin-bottom: 6px; color: ${oc.mutedText}; }
.pog-empty-card pre { background: ${oc.insetBg}; border: 1px solid ${oc.insetBorder}; border-radius: 4px;
  padding: 6px 8px; margin: 0; color: ${oc.codeText}; font-size: 10px; line-height: 1.5;
  white-space: pre-wrap; word-break: break-word; }
/* Games style these tags for their own pages. */
.pog-root pre, .pog-root code, .pog-root h4, .pog-root b { font-family: inherit; letter-spacing: normal;
  text-transform: none; text-shadow: none; }
.pog-empty-card code { color: ${oc.accent}; font-size: inherit; background: none; padding: 0; }
.pog-cull-card { padding: 8px; border: 1px solid ${oc.border}; border-radius: 6px;
  margin-bottom: 8px; background: ${oc.detailBg}; }
.pog-cull-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 6px; }
.pog-cull-head .key { color: ${oc.accent}; font-weight: 600; }
.pog-cull-rate { font-size: 18px; font-variant-numeric: tabular-nums; color: ${oc.accent}; }
.pog-cull-rate.warn { color: ${oc.cullRateWarn}; }
.pog-cull-rate.bad { color: ${oc.cullRateBad}; }
.pog-cull-bar { position: relative; height: 14px; border-radius: 3px; overflow: hidden;
  background: ${oc.cullBarTrack}; border: 1px solid ${oc.cullBarTrackBorder}; margin: 4px 0; }
.pog-cull-bar .seg-vis { position: absolute; left: 0; top: 0; bottom: 0; background: ${oc.accent}; }
.pog-cull-bar .seg-cull { position: absolute; right: 0; top: 0; bottom: 0; background: ${oc.culledSegment}; }
.pog-cull-legend { display: flex; gap: 10px; font-size: 10px; color: ${oc.mutedText}; }
.pog-cull-legend .sw { display: inline-block; width: 8px; height: 8px; border-radius: 2px;
  margin-right: 3px; vertical-align: middle; }
.pog-cull-charts { position: relative; height: 38px; margin-top: 6px; }
.pog-cull-charts canvas { position: absolute; left: 0; top: 0; }
.pog-row .pog-cull-bar { width: 60px; margin: 0; }
.pog-cull-counts { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; margin-top: 6px; }
.pog-cull-counts > div { background: ${oc.countCardBg}; border: 1px solid ${oc.subtleBorder}; border-radius: 4px;
  padding: 4px 6px; }
.pog-cull-counts .label { font-size: 9px; color: ${oc.mutedText}; text-transform: uppercase; letter-spacing: 0.05em; }
.pog-cull-counts .num { font-size: 14px; color: ${oc.text}; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pog-server .sub { font-size: 10px; color: ${oc.mutedText}; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pog-server.lost > :not(.pog-verdict) { opacity: 0.45; }
.pog-strip { display: flex; border-bottom: 1px solid ${oc.border}; }
.pog-half { flex: 1; padding: 4px 8px; color: ${oc.mutedText}; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pog-half b { color: ${oc.text}; font-weight: 400; }
.pog-half.server { border-left: 1px solid ${oc.border}; cursor: pointer; }
.pog-half.server:hover { background: ${oc.rowHoverBg}; }
.pog-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px;
  background: ${oc.mutedText}; }
.pog-dot[data-level="ok"] { background: ${oc.healthOk}; }
.pog-dot[data-level="warn"] { background: ${oc.cullRateWarn}; }
.pog-dot[data-level="bad"] { background: ${oc.cullRateBad}; }
.pog-verdict { padding: 6px 8px; border: 1px solid ${oc.border}; border-left-width: 3px; border-radius: 4px;
  background: ${oc.detailBg}; min-height: 62px; box-sizing: border-box; }
.pog-verdict b { display: block; font-size: 13px; }
.pog-verdict span { color: ${oc.mutedText}; overflow-wrap: anywhere; }
.pog-verdict[data-level="ok"] { border-left-color: ${oc.healthOk}; }
.pog-verdict[data-level="ok"] b { color: ${oc.healthOk}; }
.pog-verdict[data-level="warn"] { border-left-color: ${oc.cullRateWarn}; }
.pog-verdict[data-level="warn"] b { color: ${oc.cullRateWarn}; }
.pog-verdict[data-level="bad"] { border-left-color: ${oc.cullRateBad}; }
.pog-verdict[data-level="bad"] b { color: ${oc.cullRateBad}; }
.pog-charts { display: flex; justify-content: space-between; margin-top: 8px; }
.pog-bars h4 { display: flex; justify-content: space-between; margin: 10px 0 2px; font-size: 11px; color: ${oc.accent}; }
.pog-bars h4 span { color: ${oc.mutedText}; font-weight: 400; font-size: 10px; }
.pog-bar-row { position: relative; display: flex; align-items: baseline; gap: 6px; padding: 2px 4px;
  border-bottom: 1px dashed ${oc.subtleBorder}; }
.pog-bar-row .fill { position: absolute; left: 0; top: 0; bottom: 0; background: ${oc.shareBar}; border-radius: 2px; }
.pog-bar-row.here .fill { background: ${oc.hereBar}; }
.pog-bar-row .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pog-bar-row .val { color: ${oc.valueText}; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pog-bar-row .unit { color: ${oc.mutedText}; font-size: 10px; white-space: nowrap; min-width: 92px; text-align: right;
  font-variant-numeric: tabular-nums; }
`;
