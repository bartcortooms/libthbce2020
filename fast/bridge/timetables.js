// The timetables of a home with a part of its zone for halls and stairs, in the form that the engine reads (`schedule::read`). The engine has the same
// ones built in for a zone without such a part (`engine/src/timetables.json`), and a test holds the two together.

const week = (workday, wednesday, weekend) => [workday, workday, wednesday, workday, workday, weekend, weekend]
/** One value for each week of the 12 months. The last week of the year is a holiday. */
const year = (last, of = () => 1) => [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4].map((weeks, month) => Array.from({ length: weeks }, (_, k) => month === 11 && k === 3 ? last : of(month, k)))

/** Hour by hour in legal time, from midnight: people sleep, are up, or are out. On Wednesday they are back at 13 h, and at weekends they stay. */
const hours = (night, up, out) => {
  const evening = [...Array(5).fill(up), night, night], morning = [...Array(6).fill(night), up, up, up]
  return week([...morning, ...out, ...evening], [...morning, ...out.slice(0, 4), up, up, up, up, ...evening], [...morning, ...Array(8).fill(up), ...evening])
}
const present = { week: hours(1, 1, Array(8).fill(0)), year: year(0) }, setpoint = { week: present.week, year: year(-1) }
const appliances = { week: hours(0.2, 1, Array(8).fill(0.2)), year: year(0) }
const nothing = Array(7).fill(0)
const hotWater = [...nothing, 0.028, 0.029, ...nothing, 0, 0.00716666666, 0.0215, 0.0215, 0.0215, 0.014, 0, 0]
const tables = {
  p_occ: present, p_ch: setpoint, p_fr: setpoint,
  p_light: { week: hours(0, 1, Array(8).fill(0)), year: year(0) },
  p_ECS: { week: week(hotWater, hotWater,
    [...nothing, 0.028, 0.029, ...nothing, 0, 0.01146666666, 0.01146666666, 0.0286666666, 0.022, 0.01146666666, 0, 0]),
  year: year(0, (month, k) => month < 3 || month > 8 ? 1.05 : month === 3 && k === 0 ? 1 : 0.95) },
  t_occ: { week: hours(0.7, 1, [0.05, 0.05, 0.1, 0.15, 0.05, 0.05, 0.05, 0.1]), year: year(0) },
  t_ch: appliances, t_w: appliances
}

/** `dwellings`: the part of the zone that the homes themselves take (Rat_hab). Nobody lives in the rest, and nothing there gives heat. */
export function timetablesOf(dwellings) {
  const one = dwellings === 1, of = home => one ? [home] : [home, 0]
  const shares = one ? {} : { Rat_loc: [dwellings, 1 - dwellings], is_hab: [1, 0] }
  return { values: { theta_iich_plus: 19, theta_iich_0: 16, theta_iich_minus: 16, theta_iifr_plus: 26, theta_iifr_0: 30, theta_iifr_minus: 30, ...shares,
    Q_max_occ: of(90), w_max_occ: of(0.055), Q_max_proc: of(5.7), w_max_proc: of(0) }, tables }
}
