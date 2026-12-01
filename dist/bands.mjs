// Conventional analog FPV channel frequencies, in MHz (CH1 through CH8).
// Reference chart: https://github.com/CapnBry/widscan58/blob/main/web/src/model/channelPlan.ts
export const BANDS = Object.freeze([
  { code: 'R', name: 'Raceband', frequencies: [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917] },
  { code: 'A', name: 'Boscam A', frequencies: [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725] },
  { code: 'B', name: 'Boscam B', frequencies: [5733, 5752, 5771, 5790, 5809, 5828, 5847, 5866] },
  { code: 'E', name: 'Boscam E', frequencies: [5705, 5685, 5665, 5645, 5885, 5905, 5925, 5945] },
  { code: 'F', name: 'Fat Shark / IRC', frequencies: [5740, 5760, 5780, 5800, 5820, 5840, 5860, 5880] },
  { code: 'L', name: 'Lowband', frequencies: [5362, 5399, 5436, 5473, 5510, 5547, 5584, 5621] },
]);

export function selectionFor(pilot) {
  if (pilot.band === 'manual') return { band: 'manual', channel: null };
  const savedBand = BANDS.find(b => b.code === pilot.band);
  if (savedBand && Number.isInteger(pilot.channel) && savedBand.frequencies[pilot.channel - 1] === pilot.frequency)
    return { band: savedBand.code, channel: pilot.channel };
  // Old browser settings only stored MHz. Prefer Raceband for overlapping values.
  for (const band of BANDS) {
    const index = band.frequencies.indexOf(pilot.frequency);
    if (index >= 0) return { band: band.code, channel: index + 1 };
  }
  return { band: 'manual', channel: null };
}

export function selectBandChannel(pilot, bandCode, channel = 1) {
  if (bandCode === 'manual') return { ...pilot, band: 'manual', channel: null };
  const band = BANDS.find(b => b.code === bandCode);
  if (!band || !Number.isInteger(channel) || channel < 1 || channel > 8) throw new Error('Banda o canal no válido.');
  return { ...pilot, band: bandCode, channel, frequency: band.frequencies[channel - 1] };
}

export function channelLabel(pilot) {
  const { band, channel } = selectionFor(pilot);
  return band === 'manual' ? 'MAN' : `${band}${channel}`;
}
