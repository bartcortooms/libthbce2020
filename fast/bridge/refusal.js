/** What this calculation refuses, before it begins but for STOPPED. The codes stay the same from version to version: a caller then takes the library. */
export const refusals = {
  NOT_PREPARED: 'the library has not prepared the indicator for this study',
  NO_WEATHER: 'the climate of the study has no year for the indicator',
  RULE: 'the profile of the study has a rule that this calculation does not know, or the library reads the text in a way that it does not have',
  SEVERAL_ZONES: 'the building has more than one zone or thermal group, which only the Bbio has here',
  NOT_A_HOUSE: 'the use is not one that this indicator has here: the Bbio has those of the library, and the Cep houses of one or two dwellings',
  SHARED_AIR: 'the groups of a zone share their air in a way that this calculation does not know',
  SOLARIZED_BUFFER: 'a glazed space (véranda) has something behind it that this calculation does not know',
  BUFFER_WINDOW: 'a window stands towards an unheated space with its own heat balance',
  POINT_BRIDGE: 'there are point thermal bridges',
  VENETIAN_BLIND: 'a window has a Venetian blind that is not complete, or is not vertical',
  SECOND_PROTECTION: 'a window has a screen against glare without a shutter or blind before it',
  NEAR_MASKS: 'a surface has several fins or overhangs on one edge, or of different sizes',
  SITE_WIND: 'the site is described as sheltered from the wind or exposed to it',
  NO_LEAK: 'the envelope lets no air through at all',
  SUN_WITHOUT_LOSS: 'the walls, roofs, floors and bridges together let no heat through, but the sun warms them',
  LOSS: 'the walls, roofs, floors and bridges lose more heat than the rooms can give them',
  GLASS: 'the windows are larger than all inner surfaces of the rooms',
  START: 'the first hour is not a fixed state',
  SETPOINT: 'the setpoints are not those of the conventional Bbio',
  SHUTTER: 'a shutter has a control that this calculation does not know',
  VENTILATION: 'the air is not simply extracted from the rooms, with inlets that this calculation knows',
  EQUIPMENT: 'the heating or the hot water comes from equipment that this calculation does not know',
  COOLING: 'the rooms are cooled in a way that is not in the list',
  FANS: 'the ceiling fans are described in a way that this calculation does not know',
  OPENING: 'the windows open in a way that this calculation does not know',
  UNKNOWN_FIELD: 'the study has a field that this calculation was never told about',
  INCOMPLETE: 'a number that this calculation needs is missing',
  LIBRARY: 'the library itself does not calculate this study',
  STOPPED: 'the calculation stops on a value of this house'
}

export class Refused extends Error {
  /** @param {keyof typeof refusals} code @param {string} [where] the part of the building */
  constructor(code, where) {
    super(refusals[code] + (where === undefined ? '' : ': ' + where))
    this.name = 'Refused'
    this.code = code
    if (where !== undefined) this.where = where
  }
}
export const refuse = (when, code, where) => { if (when) throw new Refused(code, where) }

/** Equipment that the library knows and this calculation does not. */
const OTHER = new Set(['towelGenerator'])
/** For a field of a study that this calculation does not read. */
export const refuseField = (when, name) => refuse(when, OTHER.has(name) ? 'EQUIPMENT' : 'UNKNOWN_FIELD', name)

/** Homes on a boiler or network that also serves another use have no year of their own. */
export const refuseWithUses = ({ kind, request }) =>
  refuse(kind === 'house' && request.installation?.components?.some(({ installation }) => installation?.servesOtherUses), 'EQUIPMENT', 'boilers or a heat network of several uses')
