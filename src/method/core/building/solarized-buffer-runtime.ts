/** REQ-101: shared buffer preparation and immutable current-hour envelope projection. */
import { VRBoxConfiguration, type Building, type Envelope } from './types.js';
import { buildGroupEnvelopeTransmission, type AttributedEnvelopeTransmissionComponent } from '../thermal-model/envelope-transmission-adapter.js';
import { calculateBayTransmission, calculateOpaqueTransmission, calculateLinearBridgeTransmission } from '../thermal-model/envelope-transmission.js';
import { captureSolarizedBufferData, prepareSolarizedBuffer, sourceSolarizedBufferStart, calculateSolarizedBufferHour,
  SolarizedBufferInputError, type PreparedSolarizedBuffer, type SolarizedBufferDeclaration, type SolarizedBufferMode,
  type SolarizedBufferBesideOthers, type SolarizedBufferCoupling, type SolarizedBufferState, type SolarizedBufferGroupHour, type SolarizedBufferPlaneHour, type SolarizedBufferHourResult } from './solarized-buffer.js';

export interface SolarizedBufferForcing {
  readonly endHour: number;
  readonly results: readonly SolarizedBufferHourResult[];
}
/** What the surfaces of a building conduct to each of its spaces (Eqs. 106 and 107), also where a space touches groups that the building does not have. */
export function couplingsOfOwnGroups(building: Building): ReadonlyMap<string, readonly SolarizedBufferCoupling[]> {
  const own = new Set(building.zones.flatMap(zone => zone.groups.map(group => group.id)));
  const startOf = <T extends { readonly previousGroupOperativeC: Readonly<Record<string, number>> }>(start: T): T =>
    ({ ...start, previousGroupOperativeC: Object.fromEntries(Object.entries(start.previousGroupOperativeC).filter(([id]) => own.has(id))) });
  const solarizedBuffers = (building.solarizedBuffers ?? []).map((space): SolarizedBufferDeclaration => ({ ...space, linkedGroupIds: space.linkedGroupIds.filter(id => own.has(id)),
    startupByMode: { TH_B: startOf(space.startupByMode.TH_B), TH_C: startOf(space.startupByMode.TH_C), TH_D: startOf(space.startupByMode.TH_D) } }));
  const { prepared } = new SolarizedBufferRuntime({ ...building, solarizedBuffers } as Building, 'TH_B');
  return new Map(prepared.map(({ declaration, couplings }) => [declaration.id, couplings]));
}
/** One actual owner collection, not a generic simulation registry. */
export class SolarizedBufferRuntime {
  readonly prepared: readonly PreparedSolarizedBuffer[];
  private readonly interfaceOwner = new Map<string, string>();
  private states: ReadonlyMap<string, SolarizedBufferState>;
  private pending: SolarizedBufferForcing | undefined;
  constructor(private readonly building: Building, readonly mode: SolarizedBufferMode) {
    const descriptor = Object.getOwnPropertyDescriptor(building, 'solarizedBuffers');
    if (descriptor === undefined) { this.prepared = Object.freeze([]); this.states = new Map(); return; }
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new SolarizedBufferInputError('building.solarizedBuffers requires enumerable own data.');
    const declarations = captureSolarizedBufferData<readonly SolarizedBufferBesideOthers[]>(descriptor.value, 'building.solarizedBuffers');
    if (!Array.isArray(declarations)) throw new SolarizedBufferInputError('building.solarizedBuffers requires an explicit array.');
    const groupIds = new Set(building.zones.flatMap(z => z.groups.map(g => g.id)));
    const actualComponents = [...building.envelope.walls, ...building.envelope.windows, ...building.envelope.floors, ...building.envelope.roofs,
      ...building.envelope.linearThermalBridges];
    const bufferIds = new Set<string>();
    for (const declaration of declarations) {
      if (bufferIds.has(declaration.id) || !Array.isArray(declaration.interfaceIds) || !Array.isArray(declaration.linkedGroupIds)) throw new SolarizedBufferInputError('Actual buffers require unique identity and explicit owner arrays.');
      bufferIds.add(declaration.id);
      const owners = new Set<string>();
      for (const id of declaration.interfaceIds) {
        const matches = actualComponents.filter(c => c.id === id);
        if (matches.length !== 1 || this.interfaceOwner.has(id)) throw new SolarizedBufferInputError(`Buffer interface '${id}' must identify one actual component and one buffer.`);
        const component = matches[0];
        const groupId = 'groupId' in component ? component.groupId : component.groupIds.length === 1 ? component.groupIds[0] : undefined;
        if (groupId === undefined || !groupIds.has(groupId) || !declaration.linkedGroupIds.includes(groupId)) throw new SolarizedBufferInputError(`Buffer interface '${id}' requires its actual linked group.`);
        owners.add(groupId); this.interfaceOwner.set(id, declaration.id);
      }
      for (const { groupId } of declaration.beside ?? []) {
        if (groupIds.has(groupId)) throw new SolarizedBufferInputError(`Group '${groupId}' of this building cannot also stand beside it.`);
        owners.add(groupId);
      }
      if (owners.size !== declaration.linkedGroupIds.length || declaration.linkedGroupIds.some((id: string) => !owners.has(id))) throw new SolarizedBufferInputError('Every linked buffer group requires at least one actual interface.');
    }
    // ✅ AnnexeIV Formula15: an IN_WINDOW box inherits its actual parent bay.
    // Count its heat transfer once through the parent boundary.
    if (building.envelope.vrBoxes !== undefined) for (const box of building.envelope.vrBoxes) {
      if (box.configuration !== VRBoxConfiguration.IN_WINDOW || box.windowId === undefined) continue;
      const owner = this.interfaceOwner.get(box.windowId);
      if (owner === undefined) continue;
      if (this.interfaceOwner.has(box.id)) throw new SolarizedBufferInputError(`Compound box '${box.id}' cannot declare an independent buffer boundary.`);
      this.interfaceOwner.set(box.id, owner);
    }
    const original = this.projectEnvelope(undefined);
    this.prepared = Object.freeze(declarations.map(declaration => prepareSolarizedBuffer(declaration,
      declaration.linkedGroupIds.map((groupId: string) => {
        const other = declaration.beside?.find((coupling: SolarizedBufferCoupling) => coupling.groupId === groupId);
        if (other !== undefined) return other;
        const components = buildGroupEnvelopeTransmission(original, groupId, groupIds, building.id).filter(c => this.interfaceOwner.get(c.id) === declaration.id);
        let conductance = 0;
        for (const component of components) conductance += component.kind === 'bay' ? calculateBayTransmission(component)
          : component.kind === 'opaque' ? calculateOpaqueTransmission(component) : calculateLinearBridgeTransmission(component);
        return { groupId, wattsPerKelvin: conductance };
      }))));
    this.states = new Map(this.prepared.map(p => [p.declaration.id, sourceSolarizedBufferStart(p, mode)]));
  }
  startupOperativeForGroup(groupId: string): number | undefined {
    let value: number | undefined;
    for (const prepared of this.prepared) {
      if (!prepared.declaration.linkedGroupIds.includes(groupId)) continue;
      const declared = prepared.declaration.startupByMode[this.mode].previousGroupOperativeC[groupId];
      if (value !== undefined && value !== declared) throw new SolarizedBufferInputError(`Group '${groupId}' has contradictory operative starts across linked buffers.`);
      value = declared;
    }
    return value;
  }
  get active(): boolean { return this.prepared.length > 0; }
  ownsInterface(id: string): boolean { return this.interfaceOwner.has(id); }
  bufferForInterface(id: string): string | undefined { return this.interfaceOwner.get(id); }
  checkpoint(): readonly SolarizedBufferState[] { return captureSolarizedBufferData([...this.states.values()], 'bufferCheckpoint'); }
  restore(raw: readonly SolarizedBufferState[], endHour: number): void {
    const states = captureSolarizedBufferData(raw, 'bufferCheckpoint');
    if (!Array.isArray(states) || states.length !== this.prepared.length || new Set(states.map(s => s.bufferId)).size !== states.length ||
        states.some(s => s.mode !== this.mode || s.endHour !== endHour || !this.prepared.some(p => p.declaration.id === s.bufferId))) {
      throw new SolarizedBufferInputError('Buffer resume requires every own mode/identity/hour predecessor.');
    }
    this.states = new Map(states.map(s => [s.bufferId, s])); this.pending = undefined;
  }
  prepareHour(input: { readonly endHour: number; readonly legalHour: number; readonly exteriorTemperatureC: number;
    readonly localWindMetersPerSecond: number; readonly groups: readonly SolarizedBufferGroupHour[];
    readonly planesByBuffer: ReadonlyMap<string, readonly SolarizedBufferPlaneHour[]> }): SolarizedBufferForcing {
    const results = new Map<string, SolarizedBufferHourResult>();
    for (const prepared of this.prepared) {
      const planes = input.planesByBuffer.get(prepared.declaration.id); const previous = this.states.get(prepared.declaration.id);
      if (planes === undefined || previous === undefined) throw new SolarizedBufferInputError('Buffer hour requires complete exterior forcing and owned predecessor.');
      const groups = input.groups.filter(g => prepared.declaration.linkedGroupIds.includes(g.groupId));
      results.set(prepared.declaration.id, calculateSolarizedBufferHour(prepared, { endHour: input.endHour, legalHour: input.legalHour,
        exteriorTemperatureC: input.exteriorTemperatureC, localWindMetersPerSecond: input.localWindMetersPerSecond, groups, planes, previous }));
    }
    const forcing = Object.freeze({ endHour: input.endHour, results: Object.freeze([...results.values()]) }); this.pending = forcing; return forcing;
  }
  commit(forcing: SolarizedBufferForcing): void {
    if (forcing !== this.pending) throw new SolarizedBufferInputError('Only the completely prepared current buffer hour may commit.');
    this.states = new Map(forcing.results.map(result => [result.bufferId, result.next])); this.pending = undefined;
  }
  resultForInterface(id: string, endHour: number): SolarizedBufferHourResult | undefined {
    const bufferId = this.interfaceOwner.get(id); if (bufferId === undefined) return undefined;
    if (this.pending?.endHour !== endHour) throw new SolarizedBufferInputError(`Interface '${id}' requires complete buffer forcing for hour ${endHour}.`);
    return this.pending.results.find(result => result.bufferId === bufferId);
  }
  /** 🔧 REQ101: §5.8.3.1 actual Eq121 surventilation, before base flow, switches only the bay receiver. */
  bayThermalFactor(result: SolarizedBufferHourResult): number {
    return result.openingAirflowCubicMetersPerHour > 0 ? 1 : result.thermalFactor;
  }
  projectEnvelope(forcing: SolarizedBufferForcing | undefined): Envelope {
    if (this.interfaceOwner.size === 0) return this.building.envelope;
    const factor = (id: string): number | undefined => {
      const buffer = this.interfaceOwner.get(id); if (buffer === undefined) return undefined;
      if (forcing === undefined) return 1; // ✅ Eq106 original unreduced coupling, not an hourly fallback.
      const result = forcing.results.find(result => result.bufferId === buffer); if (result === undefined) throw new SolarizedBufferInputError(`Missing buffer forcing '${buffer}'.`);
      return result.thermalFactor;
    };
    const projectOpaque = <T extends Envelope['walls'][number] | Envelope['floors'][number] | Envelope['roofs'][number]>(c: T): T => {
      const b = factor(c.id); if (b === undefined) return c;
      if (c.declaredEffectiveBoundary !== undefined) {
        const owner = this.interfaceOwner.get(c.id)!; const result = forcing?.results.find(result => result.bufferId === owner);
        return { ...c, declaredEffectiveBoundary: { ...c.declaredEffectiveBoundary, bTherm: b, bSolar: result === undefined ? 1 : result.solarFactor, bVoute: 0 } };
      }
      return { ...c, bFactor: b };
    };
    return { ...this.building.envelope,
      walls: this.building.envelope.walls.map(projectOpaque), floors: this.building.envelope.floors.map(projectOpaque), roofs: this.building.envelope.roofs.map(projectOpaque),
      windows: this.building.envelope.windows.map(c => {
        const b = factor(c.id); if (b === undefined) return c;
        const result = forcing?.results.find(r => r.bufferId === this.interfaceOwner.get(c.id));
        return { ...c, buffered: true, bFactor: result === undefined ? b : this.bayThermalFactor(result) };
      }),
      linearThermalBridges: this.building.envelope.linearThermalBridges.map(c => { const b = factor(c.id); return b === undefined ? c : { ...c, bFactor: b }; }),
    };
  }
  groupComponents(groupId: string, forcing: SolarizedBufferForcing | undefined): readonly AttributedEnvelopeTransmissionComponent[] {
    return buildGroupEnvelopeTransmission(this.projectEnvelope(forcing), groupId,
      new Set(this.building.zones.flatMap(z => z.groups.map(g => g.id))), this.building.id);
  }
}
