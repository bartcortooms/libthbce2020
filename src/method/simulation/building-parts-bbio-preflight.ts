/** Validate complete building parts independently of annual simulation. */
import { UsageType, type Zone } from '../core/building/types.js';
import {
  getRegulatoryUsageDefinition,
  resolveBuildingRegulatoryReferenceSurface,
} from '../core/building/regulatory-reference-surface.js';
import { bbioThresholdOfUse } from '../core/regulatory/bbio-ceilings-of-uses.js';
import { hasRooms } from '../core/internal-gains/use-scenarios.js';
import { BbioMaxCalculator, type ResidentialBbioPartInput } from '../core/regulatory/calculators/bbio-max-calculator.js';
import { sharedZonesOf } from './shared-zone-bbio.js';
import { realHallZones, resolveBbioGroupReferenceSurfaces } from './bbio-needs.js';
import { initialAirByGroup } from './bbio-start.js';
import { requireOrdinaryBbioInitialHumidity } from './ordinary-bbio-moisture.js';
import type { BbioBuildingPart, BuildingPartsBbioInput,
  ExistingNonresidentialBbioPartInput } from './building-parts-bbio.js';

export class BuildingPartsBbioInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BuildingPartsBbioInputError';
  }
}

export function requireInput(condition: boolean, message: string): asserts condition {
  if (!condition) throw new BuildingPartsBbioInputError(message);
}

function identifier(value: unknown, context: string): asserts value is string {
  requireInput(
    typeof value === 'string' && value.trim().length > 0,
    `${context} needs a non-empty id.`
  );
}

export function finite(value: number, context: string): number {
  requireInput(Number.isFinite(value), `${context} must be finite; received ${String(value)}.`);
  return value;
}

/** The operands of the ceiling of a part. A part without them has no ceiling. */
function requireRegulatoryInput(part: BbioBuildingPart, residential: boolean): void {
  if (part.regulatoryInput === undefined) return;
  requireInput(
    typeof part.regulatoryInput === 'object' && part.regulatoryInput !== null,
    `Part '${part.id}' requires its regulatory inputs.`
  );
  for (const field of [
    'buildingUsage',
    'climateZone',
    'altitude',
    'surfaceRef',
    'sameUsageReferenceSurface',
  ]) {
    requireInput(
      !(field in part.regulatoryInput),
      `Part '${part.id}' regulatoryInput.${field} conflicts with the owning building/inventory operand.`
    );
  }
  if (!residential) {
    for (const field of ['applicability', 'edition', 'ceilingHeight']) {
      requireInput(!(field in part.regulatoryInput),
        `Part '${part.id}': residential Bbio declarations do not establish a nonresidential ceiling edition.`);
    }
  }
}

/** Check inventory and ownership before constructing any part's annual simulation. */
export function preflightBuildingPartsBbio(input: BuildingPartsBbioInput) {
  requireInput(
    typeof input === 'object' && input !== null,
    'A complete building-parts input is required.'
  );
  identifier(input.buildingId, 'Building');
  requireInput(
    Array.isArray(input.zones) && input.zones.length > 0,
    'A complete zone inventory is required.'
  );
  requireInput(
    Array.isArray(input.parts) && input.parts.length > 0,
    'At least one complete building part is required.'
  );
  requireInput(
    input.climateData?.data?.length === 8760,
    'Building parts require complete 8760-hour weather.'
  );
  requireInput(
    input.location !== undefined && input.location !== null,
    'A common building location is required.'
  );
  requireInput(
    input.climateData.location?.zone === input.location.climateZone,
    'Prepared weather must belong to the common building climate zone.'
  );
  for (let hour = 0; hour < 8760; hour++) {
    requireInput(
      input.climateData.data[hour]?.hour === hour,
      `Prepared weather needs its ordered record for hour ${hour}.`
    );
  }
  const zoneIds = new Set<string>();
  const groupIds = new Set<string>();
  const usages = new Set<UsageType>();
  for (const zone of input.zones) {
    requireInput(
      typeof zone === 'object' && zone !== null,
      'Every inventory zone must be present.'
    );
    identifier(zone.id, 'Inventory zone');
    requireInput(!zoneIds.has(zone.id), `Duplicate inventory zone '${zone.id}'.`);
    zoneIds.add(zone.id);
    const usage = getRegulatoryUsageDefinition(zone.usage, `Zone '${zone.id}'`).usage;
    requireInput(
      usage === UsageType.SINGLE_FAMILY_HOUSE ||
        usage === UsageType.COLLECTIVE_HOUSING ||
        hasRooms(usage),
      `Zone '${zone.id}': the parts of a building are homes, offices, teaching, a restaurant, a shop, a library, a crèche, changing rooms, the day part of a hotel or a health establishment, an airport, industry, a school canteen or a sports hall.`
    );
    // Keep whole source zones. Re-labelling groups cannot evade annual Hall state.
    // Two zones of flats of one part stay together (AMB-197, AMB-461).
    requireInput(
      !usages.has(usage) || (usage === UsageType.COLLECTIVE_HOUSING && input.parts.some(part =>
        input.zones.every(other => other.usage !== usage || part.building?.zones.includes(other)))),
      `Repeated usage ${usage}: separate copies cannot bypass complete source-zone/Hall support.`
    );
    usages.add(usage);
    requireInput(
      Array.isArray(zone.groups) && (zone.groups.length === 1 || (zone.groups.length >= 2 && input.parts.some(part =>
        sharedZonesOf(part.sharedZoneBbio).some(shared => shared.zoneId === zone.id) && part.building?.zones.includes(zone)))),
      `Zone '${zone.id}': multi-group/Hall execution requires the owning part's explicit sharedZoneBbio boundary. Do not split the zone.`
    );
    for (const group of zone.groups) {
      requireInput(
        typeof group === 'object' && group !== null,
        `Every group in zone '${zone.id}' must be present.`
      );
      identifier(group.id, `Group in '${zone.id}'`);
      requireInput(!groupIds.has(group.id), `Duplicate inventory group '${group.id}'.`);
      requireInput(
        group.zoneId === zone.id,
        `Group '${group.id}' does not belong to zone '${zone.id}'.`
      );
      groupIds.add(group.id);
    }
  }
  // ✅ Annexe III §4.2.3: decomposition cannot turn collective housing into MI.
  requireInput(
    !(usages.has(UsageType.SINGLE_FAMILY_HOUSE) && usages.has(UsageType.COLLECTIVE_HOUSING)),
    'One collective building cannot contain parts relabelled as individual housing.'
  );

  const inventory = new Set(input.zones);
  const assigned = new Set<Zone>();
  const partIds = new Set<string>();
  const components = new Set<object>();
  const buffers = new Map<string, string>();
  const atticOwners = new Map<string, string>();
  const prepared = Array.from(input.parts, (part: BbioBuildingPart) => {
    requireInput(typeof part === 'object' && part !== null, 'Every building part must be present.');
    identifier(part.id, 'Building part');
    requireInput(!partIds.has(part.id), `Duplicate part '${part.id}'.`);
    partIds.add(part.id);
    const building = part.building;
    requireInput(
      building !== undefined && building !== null,
      `Part '${part.id}' requires its complete Building.`
    );
    identifier(building.id, `Part '${part.id}' Building`);
    requireInput(
      Array.isArray(building.zones) && building.zones.length > 0,
      `Part '${part.id}' requires complete zones.`
    );
    for (const field of [
      'climateZone',
      'altitude',
      'latitude',
      'longitude',
      'department',
    ] as const) {
      requireInput(
        building.location?.[field] === input.location[field],
        `Part '${part.id}' has a different common location.${field}.`
      );
    }
    const ownedGroups = new Set<string>();
    for (const zone of building.zones) {
      requireInput(
        inventory.has(zone),
        `Part '${part.id}' has zone '${zone.id}' outside the exact authored inventory.`
      );
      requireInput(!assigned.has(zone), `Inventory zone '${zone.id}' is assigned more than once.`);
      assigned.add(zone);
      for (const group of zone.groups) ownedGroups.add(group.id);
    }
    initialAirByGroup(building, part.initialization);
    const sharedIds = sharedZonesOf(part.sharedZoneBbio).map(({ zoneId }) => zoneId);
    const ordinary = building.zones.filter(zone => !sharedIds.includes(zone.id));
    if (ordinary.length > 0) requireOrdinaryBbioInitialHumidity(ordinary, part.initialHumidity);
    const reference = resolveBuildingRegulatoryReferenceSurface(building);
    resolveBbioGroupReferenceSurfaces(building,
      realHallZones(sharedZonesOf(part.sharedZoneBbio)));
    requireInput(
      reference.surface.scope.kind === 'building-part' &&
        reference.surface.scope.partId === part.id,
      `Part '${part.id}' requires an explicit SREF scoped to that building-part id.`
    );
    requireRegulatoryInput(part, reference.usage.residential);

    const ownBuffer = (id: string) => {
      identifier(id, `Part '${part.id}' buffer`);
      const owner = buffers.get(id);
      requireInput(
        owner === undefined || owner === part.id,
        `Buffer '${id}' is shared across parts; independent partial balances are unsupported.`
      );
      buffers.set(id, part.id);
    };
    const ownComponent = (component: object, id: string, groups: readonly string[]) => {
      identifier(id, `Part '${part.id}' component`);
      requireInput(!components.has(component), `Component '${id}' is included more than once.`);
      components.add(component);
      requireInput(
        groups.length > 0 && groups.every((group) => ownedGroups.has(group)),
        `Component '${id}' has group ownership outside part '${part.id}'.`
      );
    };
    const envelope = building.envelope;
    // Transport through JSON loses object identity. Also check each
    // component collection in its owning part by the declared IDs. Distinct
    // bays can share a label and keep their original envelope indices.
    for (const entries of [envelope.walls, envelope.floors, envelope.roofs,
      envelope.linearThermalBridges, envelope.pointThermalBridges, envelope.vrBoxes]) {
      if (entries === undefined) continue;
      const ids = new Set<string>();
      for (const { id } of entries) {
        requireInput(!ids.has(id), `Component '${id}' is included more than once in part '${part.id}'.`);
        ids.add(id);
      }
    }
    for (const component of [...envelope.walls, ...envelope.floors, ...envelope.roofs]) {
      ownComponent(component, component.id, [component.groupId]);
      if (component.bufferSpaceId !== undefined) ownBuffer(component.bufferSpaceId);
    }
    for (const roof of envelope.roofs) {
      if (roof.underAttic) {
        // The attic belongs to the building and roof together, even without
        // a separate bufferSpaceId. Keep both identifiers in the key.
        const key = JSON.stringify([building.id, roof.id]);
        const owner = atticOwners.get(key);
        requireInput(
          owner === undefined || owner === part.id,
          `Attic owner '${building.id}/${roof.id}' is shared across parts; independent partial balances are unsupported.`
        );
        atticOwners.set(key, part.id);
      }
    }
    for (const window of envelope.windows) {
      ownComponent(window, window.id, [window.groupId]);
      if (window.nonSolarizedBuffer !== undefined) ownBuffer(window.nonSolarizedBuffer.id);
    }
    for (const bridge of [...envelope.linearThermalBridges, ...envelope.pointThermalBridges]) {
      ownComponent(bridge, bridge.id, bridge.groupIds);
    }
    if (envelope.vrBoxes !== undefined) {
      for (const box of envelope.vrBoxes) {
        ownComponent(box, box.id, [box.groupId]);
        if (box.bufferSpaceId !== undefined) ownBuffer(box.bufferSpaceId);
      }
    }
    if (building.bufferSpaces !== undefined) {
      for (const buffer of building.bufferSpaces) ownBuffer(buffer.id);
    }
    if (building.solarizedBuffers !== undefined) {
      for (const buffer of building.solarizedBuffers) ownBuffer(buffer.id);
    }
    return { part, reference };
  });
  requireInput(assigned.size === inventory.size, 'The supplied parts omit an inventory zone.');

  const sameUsageSurface = new Map<UsageType, number>();
  for (const usage of usages) {
    sameUsageSurface.set(
      usage,
      finite(
        prepared
          .filter((item) => item.reference.usage.usage === usage)
          .reduce((sum, item) => sum + item.reference.surface.value, 0),
        'Total same-usage SREF'
      )
    );
  }
  const limits = new BbioMaxCalculator();
  const dated = prepared.filter(({ part }) => part.regulatoryInput !== undefined).length;
  requireInput(dated === 0 || dated === prepared.length, 'Declare the regulatory inputs of every part, or of none: the ceiling of the building needs all of them.');
  const profile = prepared[0]!.part.comparisonProfile;
  requireInput(prepared.every(({ part }) => part.comparisonProfile === profile), 'Every part must use the same way of calculating (comparisonProfile).');
  const withThresholds = prepared.map(({ part, reference }) => {
    if (part.regulatoryInput === undefined) return { part, reference, threshold: undefined };
    const total = sameUsageSurface.get(reference.usage.usage);
    requireInput(total !== undefined, `Missing same-usage surface for '${part.id}'.`);
    const sameUsageAreas = prepared.filter(item => item.reference.usage.usage === reference.usage.usage)
      .map(item => item.reference.surface.value);
    // The owned usage selects the contract; the residential method checks every
    // declared claim and binds original SHAB/NL before any child is constructed.
    const { usage, thresholdUsage } = reference.usage;
    const place = { climateZone: input.location.climateZone, altitude: input.location.altitude };
    const ofUse = bbioThresholdOfUse(usage, { ...place, category: (part.regulatoryInput as ExistingNonresidentialBbioPartInput).constraintCategory },
      { surfaceRef: reference.surface.value, sameUsageReferenceSurface: total });
    if (ofUse !== undefined) return { part, reference, threshold: ofUse };
    requireInput(thresholdUsage !== undefined, `Part '${part.id}' has a usage without a maximum of Bbio in the tables of parts.`);
    const threshold = reference.usage.residential
      ? limits.calculateResidentialForBuildingPart(
        part.id, part.building, part.regulatoryInput as ResidentialBbioPartInput, sameUsageAreas)
      : limits.calculateForBuildingPart({
        ...(part.regulatoryInput as ExistingNonresidentialBbioPartInput),
        buildingUsage: thresholdUsage,
        ...place,
        surfaceRef: reference.surface.value,
      }, sameUsageAreas);
    return { part, reference, threshold };
  });
  return withThresholds;
}
