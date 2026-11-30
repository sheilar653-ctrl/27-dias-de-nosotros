import { defaultChainInfo } from "tlock-js";

export const timezone = "America/Argentina/Buenos_Aires";
export const openingLabel = "00:07";
export const totalDays = 27;

export function calendarDate(index) {
  return new Date(Date.UTC(2026, 10, 29 + index));
}

export function opensAt(index) {
  // Las 00:07 de Argentina (UTC−03:00) durante el calendario de 2026.
  return Date.UTC(2026, 10, 29 + index, 3, 7);
}

export function firstRoundAt(time) {
  const { genesis_time: genesis, period } = defaultChainInfo;
  return Math.ceil((time / 1000 - genesis) / period) + 1;
}

const relays = [
  "https://api.drand.sh",
  "https://api2.drand.sh",
  "https://drand.cloudflare.com"
];

export function quicknet(fetchBeacon = fetch) {
  const chain = {
    baseUrl: relays[0] + "/" + defaultChainInfo.hash,
    info: async () => defaultChainInfo
  };

  return {
    chain: () => chain,
    options: {
      disableBeaconVerification: false,
      chainVerificationParams: {
        chainHash: defaultChainInfo.hash,
        publicKey: defaultChainInfo.public_key
      }
    },
    get(round) {
      return Promise.any(relays.map(async (relay) => {
        const response = await fetchBeacon(relay + "/" + defaultChainInfo.hash + "/public/" + round, {
          signal: AbortSignal.timeout(4500),
          referrerPolicy: "no-referrer",
          credentials: "omit",
          cache: "no-cache"
        });
        if (!response.ok) throw new Error("Clave de apertura no disponible.");
        const beacon = await response.json();
        if (beacon.round !== round || !/^[0-9a-f]{96}$/i.test(beacon.signature)) {
          throw new Error("Respuesta inválida para la ronda de apertura.");
        }
        return beacon;
      }));
    }
  };
}