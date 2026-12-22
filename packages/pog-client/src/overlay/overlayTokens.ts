/** Palette for the overlay stylesheet and sparklines. The only file with colour literals. */
export const domOverlayColor = {
  /** Default panel text. */
  text:             "#d6e7ff",
  /** Panel, header, tab and card outlines. */
  border:           "#1f3148",
  /** Title, headings, pills, visible-series line and cull-rate value. */
  accent:           "#7ee2ff",
  buttonBorder:     "#2a4566",
  buttonHoverBg:    "#15243a",
  /** Active button + pill background. */
  activeBg:         "#1d3656",
  activeBorder:     "#4a7fb8",
  /** Dashed row divider and count-card outline. */
  subtleBorder:     "#142235",
  valueText:        "#9fc4ff",
  mutedText:        "#6886ad",
  /** Sparkline canvas / code-block background. */
  insetBg:          "#0b1422",
  /** Sparkline canvas / code-block outline. */
  insetBorder:      "#15243a",
  /** Detail pane + cull card background. */
  detailBg:         "#0a1320",
  codeText:         "#c0d8ff",
  cullRateWarn:     "#ffb86b",
  cullRateBad:      "#ff7676",
  cullBarTrack:     "#1c2c44",
  cullBarTrackBorder: "#243d5c",
  /** Processed-but-culled bar segment + legend swatch. */
  culledSegment:    "#2c4666",
  countCardBg:      "#0d1a2c",
  /** "processed" sparkline stroke. */
  processedLine:    "#5878a8",
  /** Panel background (translucent over the game). */
  panelBg:          "rgba(8, 14, 22, 0.92)",
  panelShadow:      "rgba(0, 0, 0, 0.5)",
  rowHoverBg:       "rgba(126, 226, 255, 0.05)",
  rowSelectedBg:    "rgba(126, 226, 255, 0.12)",
  /** Fill under an accent sparkline (row and detail sizes). */
  sparkFill:        "rgba(126, 226, 255, 0.18)",
  /** Culling card: fill under the visible / processed lines. */
  visibleFill:      "rgba(126, 226, 255, 0.22)",
  processedFill:    "rgba(88, 120, 168, 0.18)",
  healthOk:         "#7be0a3",
  /** Behind a row of a server list, as wide as its share. */
  shareBar:         "rgba(126, 226, 255, 0.13)",
  hereBar:          "rgba(123, 224, 163, 0.18)",
} as const;
