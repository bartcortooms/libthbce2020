/**
 * ✅ Annexe II §§1.3.1/5.2.1; Annexe III §§4.3.3/13.1.3:
 * execute complete usage parts, then aggregate their actual annual needs.
 * R172-4 post-RETEX2024 II.I/V owns the distinct surface and limit scopes.
 */
import type { Building, Location, RegulatoryReferenceSurface, Zone } from '../core/building/types.js';
import type { ClimateData } from '../core/climate/types.js';
import type { ResidentialBbioPartInput } from '../core/regulatory/calculators/bbio-max-calculator.js';
import type { BbioThresholdResult, RegulatoryInput } from '../core/regulatory/types.js';
import { decimal, report, compareIndicator, weightedBbioCeiling, BBIO_DH_PRECISION_POLICY,
  type ExactRegulatoryValue } from '../core/regulatory/bbio-dh-precision.js';
import { BbioCalculator } from '../indicators/bbio/bbio-calculator.js';
import { expressThermalBridgeRatio, type ThermalBridgeRatioResult } from '../indicators/bbio/thermal-bridge-ratio.js';
import type { BbioComponents, BbioSimulationResult } from '../indicators/bbio/types.js';
import { squareMeters, wattsPerKelvin } from '../utils/units.js';
import type { SquareMeters } from '../utils/units.js';
import { AnnualSimulation } from './annual-simulation.js';
import { finite, requireInput, preflightBuildingPartsBbio } from './building-parts-bbio-preflight.js';
import type { DiagnosticOptions, InitializationConfig, SimulationResults } from './types.js';
import type { BbioComparisonProfile } from './bbio-comparison.js';
import type { SharedZoneBbioDeclaration } from './shared-zone-bbio.js';
import type { BbioInitialHumidity } from './ordinary-bbio-moisture.js';
import { aggregateBbioNeedOutputs, type BbioNeedsOutputs } from './bbio-needs.js';
import { SimulationDiagnostics, type SimulationDiagnosticReport } from '../validation/invariants/invariant-violation-log.js';

export { BuildingPartsBbioInputError } from './building-parts-bbio-preflight.js';

export type ExistingNonresidentialBbioPartInput = Omit<
  RegulatoryInput,
  'buildingUsage' | 'climateZone' | 'altitude' | 'surfaceRef'
>;

export interface BbioBuildingPart {
  id: string;
  /** Complete authored model; its source zones are shared with the inventory below. */
  building: Building;
  /** Explicit thermal starts for every part, independent of the humidity route. */
  initialization: InitializationConfig;
  /** Required for an ordinary residential part; actual starts belong only to this part's groups. */
  initialHumidity?: BbioInitialHumidity;
  /** One for a single zone, else a list. */
  sharedZoneBbio?: SharedZoneBbioDeclaration;
  /** The same for every part. Absent for the published rules. */
  comparisonProfile?: BbioComparisonProfile;
  /** Residential parts declare filing and applicability data for their own ceiling. Without them there is no ceiling, for any part. */
  regulatoryInput?: ResidentialBbioPartInput | ExistingNonresidentialBbioPartInput;
}

export interface BuildingPartsBbioInput {
  buildingId: string;
  location: Location;
  /** Complete authored inventory, not an inferred list of the supplied parts. */
  zones: readonly Zone[];
  parts: readonly BbioBuildingPart[];
  /** Prepared annual weather for the common site, as in the ordinary annual API. */
  climateData: ClimateData;
  diagnostics?: DiagnosticOptions;
}

export interface BbioBuildingPartResult {
  partId: string;
  zoneIds: readonly string[];
  referenceSurface: RegulatoryReferenceSurface;
  simulation: SimulationResults;
  bbio: BbioSimulationResult;
  /** Absent without regulatory inputs. */
  threshold?: BbioThresholdResult;
  diagnostics: SimulationDiagnosticReport;
}

export interface BuildingPartsBbioResult {
  needsOutputs: BbioNeedsOutputs;
  buildingId: string;
  parts: readonly BbioBuildingPartResult[];
  /** Sum of each part's regulatory surface; no invented common SHAB/SU basis. */
  totalReferenceSurface: SquareMeters;
  /** Global Eq440/Th-Bat Formula1 over all complete parts; each part keeps its own ratio/scope. */
  thermalBridgeRatio: Omit<ThermalBridgeRatioResult, 'referenceSurface'> & {
    /** Sum of the separately declared SHAB/SU surfaces, without relabelling their bases. */
    totalReferenceSurface: SquareMeters;
  };
  annualEnergy: BbioSimulationResult['annualEnergy'];
  components: BbioComponents;
  weightedComponents: BbioSimulationResult['weightedComponents'];
  totalBbio: number;
  reportedBbio: number;
  precisionPolicy: typeof BBIO_DH_PRECISION_POLICY;
  /** Only when every part has a ceiling. */
  ceiling?: BuildingBbioCeiling;
}

/** The ceilings of the parts, weighted by their areas (R172-4, II.V). */
export interface BuildingBbioCeiling {
  rawMaxBbio: number;
  maxBbio: number;
  exactMaxBbio: ExactRegulatoryValue;
  margin: number;
  marginPercent: number;
  /** AMB-067: raw shortest-decimal indicator <= exact weighted source ceiling. */
  isCompliant: boolean;
}

function ceilingOf(parts: readonly BbioBuildingPartResult[], totalReferenceSurface: number, totalBbio: number): BuildingBbioCeiling | undefined {
  const limits = parts.flatMap(({ threshold, referenceSurface }) => threshold ? [{ threshold, area: referenceSurface.value }] : []);
  if (limits.length !== parts.length) return undefined;
  const rawMaxBbio = finite(limits.reduce((sum, { threshold, area }) => sum + threshold.value * area, 0) / totalReferenceSurface, 'Building Bbio_max');
  const exactMaxBbio = weightedBbioCeiling(limits.map(({ threshold, area }) => ({ area, exactThreshold: threshold.exactThreshold })));
  const { threshold: maxBbio, margin, marginPercent, isCompliant } =
    compareIndicator({ representation: 'RAW_SHORTEST_DECIMAL', value: totalBbio }, exactMaxBbio);
  return { rawMaxBbio, maxBbio, exactMaxBbio, margin, marginPercent, isCompliant };
}

/** Execute each complete part; never accept externally supplied annual scalar results. */
export async function runBbioForBuildingParts(
  input: BuildingPartsBbioInput
): Promise<BuildingPartsBbioResult> {
  const prepared = preflightBuildingPartsBbio(input).map(({ part, reference, threshold }) => ({
    part, reference, threshold,
    // Preserve construction of every validated child before the first hour runs.
    simulation: new AnnualSimulation(input, part),
  }));
  const calculator = new BbioCalculator();
  const parts: BbioBuildingPartResult[] = [];
  for (const { part, reference, threshold, simulation } of prepared) {
    // Re-enter a separate synchronous scope for every child. A single
    // outer frame would be gone after the first await.
    const diagnostics = new SimulationDiagnostics();
    const result = await diagnostics.run(() => simulation.run());
    requireInput(
      result.annualVentilation.eq333.sampleCount === 8760,
      `Part '${part.id}' did not complete its annual calculation.`
    );
    requireInput(
      result.hourlyDaylightC2?.length === 8760,
      `Part '${part.id}' requires its actual full-year daylight factors.`
    );
    const bbio = diagnostics.run(() => calculator.calculateFromSimulation(result, part.building, undefined, input));
    for (const [name, value] of Object.entries(bbio.annualEnergy)) {
      requireInput(
        Number.isFinite(value) && value >= 0,
        `Part '${part.id}' ${name} energy must be finite and non-negative.`
      );
    }
    parts.push({
      partId: part.id,
      zoneIds: part.building.zones.map((zone) => zone.id),
      referenceSurface: reference.surface,
      simulation: result,
      bbio,
      threshold,
      diagnostics: diagnostics.report(),
    });
  }
  const totalReferenceSurface = squareMeters(
    finite(
      parts.reduce((sum, part) => sum + part.referenceSurface.value, 0),
      'Total SREF'
    )
  );
  const thermalBridgeRatio = {
    ...expressThermalBridgeRatio(
      wattsPerKelvin(finite(
        parts.reduce((sum, part) => sum + part.bbio.thermalBridgeRatio.linearTransmission, 0),
        'Building Ratio_psi linear transmission'
      )),
      totalReferenceSurface
    ),
    totalReferenceSurface,
  };
  const needsOutputs: BbioNeedsOutputs = {
    interpretation: 'AMB-079',
    authority: 'ENGINEERING_ASSUMPTION',
    groups: parts.flatMap(part => part.bbio.needsOutputs.groups).sort((left, right) => left.groupId.localeCompare(right.groupId)),
    zones: parts.flatMap(part => part.bbio.needsOutputs.zones).sort((left, right) => left.zoneId.localeCompare(right.zoneId)),
    building: { buildingId: input.buildingId,
      ...aggregateBbioNeedOutputs(totalReferenceSurface, parts.map(part => part.bbio.needsOutputs.building)) },
  };
  const annualEnergy = needsOutputs.building.annual.energyWh;
  const components: BbioComponents = needsOutputs.building.annual.components;
  const weightedComponents = needsOutputs.building.annual.weightedComponents;
  const totalBbio = finite(needsOutputs.building.annual.totalBbio, 'Building Bbio');
  const ceiling = ceilingOf(parts, totalReferenceSurface, totalBbio);
  return {
    buildingId: input.buildingId,
    parts,
    needsOutputs,
    totalReferenceSurface,
    thermalBridgeRatio,
    annualEnergy,
    components,
    weightedComponents,
    totalBbio,
    reportedBbio: report(decimal(totalBbio)),
    precisionPolicy: BBIO_DH_PRECISION_POLICY,
    ...(ceiling && { ceiling }),
  };
}
