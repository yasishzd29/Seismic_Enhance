import type { AttributeKind } from "../../lib/seismic/processing";

export interface Settings {
  // display
  mode: "grey" | "density" | "wiggle";
  colormap: string;
  reverse: boolean;
  // scale / axes
  verticalScale: number;
  horizontalScale: number;
  showTwtAxis: boolean;
  showDistanceAxis: boolean;
  traceSpacing: number; // meters per trace; 0 = blank/unknown
  distanceUnit: "m" | "km";
  showDepthAxis: boolean;
  velocityMps: number;
  flipHorizontal: boolean;
  // seismic attributes
  attribute: AttributeKind;
  attributeColormap: string;
  attributeWindow: number;
  // gain
  agc: boolean;
  agcWindow: number;
  clipPct: number;
  brightness: number;
  contrast: number;
  // noise visibility
  noiseHighlight: boolean;
  smoothKernel: number;
  overlayOpacity: number;
  incoherent: boolean;
  incoherentFactor: number;
  freqDecomp: boolean;
  bandLowMid: number;
  bandMidHigh: number;
  envelope: boolean;
  // sampling-aware spectral tools
  fkOn: boolean;
  fkMaxSlope: number;
  fkTransition: number;
  bandpassOn: boolean;
  bandpassLow: number;
  bandpassHigh: number;
  spectralRgb: boolean;
  faultCandidate: boolean;
  // enhancement
  medianOn: boolean;
  medianSize: number;
  medianDir: "h" | "v" | "both";
  dipOn: boolean;
  dipStrength: number;
  sharpenOn: boolean;
  sharpenRadius: number;
  sharpenAmount: number;
  // interpretation
  horizonMode: boolean;
  faultMode: boolean;
  pickColor: string;
  // view
  compare: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  mode: "grey",
  colormap: "Seismic",
  reverse: false,
  verticalScale: 1,
  horizontalScale: 1,
  showTwtAxis: true,
  showDistanceAxis: true,
  traceSpacing: 0,
  distanceUnit: "km",
  showDepthAxis: false,
  velocityMps: 2500,
  flipHorizontal: false,
  attribute: "none",
  attributeColormap: "Plasma",
  attributeWindow: 50,
  agc: false,
  agcWindow: 50,
  clipPct: 1,
  brightness: 0,
  contrast: 1,
  noiseHighlight: false,
  smoothKernel: 9,
  overlayOpacity: 50,
  incoherent: false,
  incoherentFactor: 2,
  freqDecomp: false,
  bandLowMid: 25,
  bandMidHigh: 60,
  envelope: false,
  fkOn: false,
  fkMaxSlope: 8,
  fkTransition: 4,
  bandpassOn: false,
  bandpassLow: 5,
  bandpassHigh: 80,
  spectralRgb: false,
  faultCandidate: false,
  medianOn: false,
  medianSize: 3,
  medianDir: "both",
  dipOn: false,
  dipStrength: 4,
  sharpenOn: false,
  sharpenRadius: 2,
  sharpenAmount: 1,
  horizonMode: false,
  faultMode: false,
  pickColor: "#f78166",
  compare: false,
};

export const FILTER_KEYS: (keyof Settings)[] = [
  "fkOn",
  "bandpassOn",
  "spectralRgb",
  "faultCandidate",
  "agc",
  "clipPct",
  "brightness",
  "contrast",
  "noiseHighlight",
  "incoherent",
  "freqDecomp",
  "envelope",
  "medianOn",
  "dipOn",
  "sharpenOn",
];

export interface Pick {
  id: string;
  name: string;
  type: "horizon" | "fault";
  color: string;
  visible: boolean;
  points: { trace: number; time: number }[];
}

export interface Marker {
  id: string;
  label: string;
  color: string;
  trace: number;
  time: number;
}

export interface Hotkeys {
  horizonMode: string;
  faultMode: string;
  noiseHighlight: string;
  envelope: string;
  compare: string;
  resetView: string;
  help: string;
  undo: string;
  redo: string;
  shortcuts: string;
}

export const DEFAULT_HOTKEYS: Hotkeys = {
  horizonMode: "h",
  faultMode: "f",
  noiseHighlight: "n",
  envelope: "e",
  compare: "c",
  resetView: "r",
  help: "?",
  undo: "u",
  redo: "y",
  shortcuts: "k",
};
