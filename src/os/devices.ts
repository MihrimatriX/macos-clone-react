/** Simulated networks and devices shared by System Settings, Control Center and the menu bar. */

export interface Network {
  name: string;
  secure: boolean;
  bars: number;
}

export const NETWORKS: Network[] = [
  { name: "Home Network", secure: true, bars: 3 },
  { name: "Kafe Misafir", secure: false, bars: 2 },
  { name: "Office-5G", secure: true, bars: 3 },
  { name: "Phone Hotspot", secure: true, bars: 1 },
];

export type DeviceKind = "Keyboard" | "Mouse" | "Headphones" | "Speaker";

export const DEVICES: { name: string; kind: DeviceKind; battery: number }[] = [
  { name: "Magic Keyboard", kind: "Keyboard", battery: 82 },
  { name: "Magic Mouse", kind: "Mouse", battery: 64 },
  { name: "AirPods Pro", kind: "Headphones", battery: 91 },
  { name: "HomePod mini", kind: "Speaker", battery: 100 },
];
