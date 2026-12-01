export const STANDARD_STREAM_FORMAT = {
  value: "standard",
  label: "Standard live video",
  badgeLabel: "Standard",
  description: "A conventional flat live video stream.",
  immersive: false,
  projection: "none",
  stereo: "mono",
} as const;

export const STREAM_FORMATS = [
  STANDARD_STREAM_FORMAT,
  {
    value: "mono_360",
    label: "360° immersive · monoscopic",
    badgeLabel: "360° Mono",
    description: "A 360° equirectangular panorama without stereoscopic depth.",
    immersive: true,
    projection: "sphere",
    stereo: "mono",
  },
  {
    value: "vr180_sbs",
    label: "VR180 stereoscopic · side-by-side",
    badgeLabel: "VR180 3D · SBS",
    description: "A front-facing 180° stereo panorama with left/right views side by side.",
    immersive: true,
    projection: "hemisphere",
    stereo: "sbs",
  },
  {
    value: "vr180_tb",
    label: "VR180 stereoscopic · top/bottom",
    badgeLabel: "VR180 3D · TB",
    description: "A front-facing 180° stereo panorama with left/right views stacked vertically.",
    immersive: true,
    projection: "hemisphere",
    stereo: "tb",
  },
  {
    value: "360_sbs",
    label: "360° stereoscopic · side-by-side",
    badgeLabel: "360° 3D · SBS",
    description: "A full 360° stereo panorama with left/right views side by side.",
    immersive: true,
    projection: "sphere",
    stereo: "sbs",
  },
  {
    value: "360_tb",
    label: "360° stereoscopic · top/bottom",
    badgeLabel: "360° 3D · TB",
    description: "A full 360° stereo panorama with left/right views stacked vertically.",
    immersive: true,
    projection: "sphere",
    stereo: "tb",
  },
] as const;

export type StreamFormat = (typeof STREAM_FORMATS)[number]["value"];
export type StreamFormatDefinition = (typeof STREAM_FORMATS)[number];

export function getStreamFormat(value: string | null | undefined): StreamFormatDefinition {
  return STREAM_FORMATS.find((format) => format.value === value) ?? STANDARD_STREAM_FORMAT;
}