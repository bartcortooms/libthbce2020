import { HOURS_PER_YEAR } from '../core/calendar/conventional-calendar.js';
import { isValidTemperature, type Celsius } from '../utils/units.js';
import type { CompactAuthoringReason, CompactResidentialConstructionInput } from './compact-residential.js';
import type { ResidentialEvaluationWeather } from './residential-evaluation-types.js';

type TankWeather =
  | { status: 'available'; outdoorAirC: Celsius }
  | { status: 'no-th-bc' }
  | { status: 'invalid'; reasons: CompactAuthoringReason[] };

/**
 * The shared heat pump's Th-C storage predecessor uses the generation ambient at UTC row 0.
 * A Bbio year supplies the same Th-BC outdoor variable even when it contains no cold water.
 * This selection grants no Th-C weather coverage. Th-D initializes its own tank in its annual
 * engine, so a Th-D year must never seed the connected Th-C machine.
 */
export function sharedTankWeather(weather: ResidentialEvaluationWeather,
  site: CompactResidentialConstructionInput['site']): TankWeather {
  const mode = weather?.thc === undefined ? 'bbio' : 'thc';
  const year = weather?.[mode];
  if (year === undefined) return { status: 'no-th-bc' };
  const path = 'weather.' + mode;
  const invalid = (inputPath: string, message: string): TankWeather =>
    ({ status: 'invalid', reasons: [{ inputPath, message, code: 'INVALID_DECLARATION' }] });
  if (year?.scenario !== 'Th-BC' || year.data?.data?.length !== HOURS_PER_YEAR ||
      typeof year.data.getHour !== 'function') {
    return invalid(path, 'Supply a loaded full Th-BC year for the shared tank start.');
  }
  const location = year.data.location;
  if (!location || location.zone !== site.climateZone || location.altitude !== site.altitude ||
      location.latitude !== site.latitude || location.longitude !== site.longitude || location.timeZone !== site.timeZone) {
    return invalid(path + '.data.location', 'Th-BC weather for the shared tank must match the authored site.');
  }
  const firstHourPath = path + '.data.data[0].temperature';
  try {
    const outdoorAirC = year.data.getHour(0)?.temperature;
    if (!Number.isFinite(outdoorAirC) || !isValidTemperature(outdoorAirC)) {
      return invalid(firstHourPath, 'The first outdoor temperature must be a finite value in the Celsius domain.');
    }
    return { status: 'available', outdoorAirC };
  } catch (error) {
    return invalid(firstHourPath, 'Cannot read the first outdoor temperature. ' + String(error));
  }
}
