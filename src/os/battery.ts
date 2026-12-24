import { useEffect, useState } from "react";

interface BatteryManager extends EventTarget {
  level: number;
  charging: boolean;
}

export interface Battery {
  level: number;
  charging: boolean;
}

/** The computer's real battery, where the browser shares it (Chromium); null elsewhere. */
export function useBattery() {
  const [battery, setBattery] = useState<Battery | null>(null);
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };
    let manager: BatteryManager | undefined;
    const update = () => manager && setBattery({ level: manager.level, charging: manager.charging });
    nav
      .getBattery?.()
      .then((m) => {
        manager = m;
        update();
        m.addEventListener("levelchange", update);
        m.addEventListener("chargingchange", update);
      })
      .catch(() => undefined);
    return () => {
      manager?.removeEventListener("levelchange", update);
      manager?.removeEventListener("chargingchange", update);
    };
  }, []);
  return battery;
}
