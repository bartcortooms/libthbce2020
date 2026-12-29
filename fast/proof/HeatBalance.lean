/-
The heat balance of one hour and the need for heat and cold: the specification, the calculation of the fast engine, and the proof that they agree.
README.md beside this file explains it without Lean.

All numbers here are exact fractions (`Rat`). In Lean `x / 0` is 0 and no error, so the theorems under
"No division by zero" are needed besides the others.
-/

namespace HeatBalance

/-! ## What both sides are given -/

/-- The options of the readings that change these formulas and that the engine knows. -/
inductive LightWallSun | AfterAir | AllSunlight
  deriving DecidableEq, Repr
inductive EmitterSurface | NetOfWindows | AllButMass | WindowsOnly | LightWallsOnly
  deriving DecidableEq, Repr

/-- One room in one hour. The names are those of the specification. The time step is 1 h. -/
structure Data where
  light_wall_sun : LightWallSun := .AfterAir
  emitter_surface : EmitterSurface := .NetOfWindows
  A_gr : Rat
  A_mq_surf : Rat
  C_mq_surf : Rat
  H_TH_kpt : Rat
  A_baies : Rat
  H_gei : Rat
  theta_ei_eq : Rat
  theta_e : Rat
  H_ges : Rat
  phi_sl : Rat
  phi_sh : Rat
  /-- phi_mq_seq + phi_mq_ann -/
  phi_slow : Rat
  theta_mq_previous : Rat
  F_s1 : Rat
  F_s3 : Rat
  /-- the convective gains of Eq. 346 added up, and the radiant gains of Eqs. 347 and 348 -/
  conv_gains : Rat
  radiant_gains : Rat
  /-- the power of the emitters: to the air, and radiant -/
  phi_sys_conv : Rat
  phi_sys_rad : Rat

/-- The six temperatures of an hour: means, and values at its end. -/
structure Temps where
  i_mean : Rat
  s_mean : Rat
  mq_mean : Rat
  i_end : Rat
  s_end : Rat
  mq_end : Rat

/-! ## The specification

`group-exchanges` 0.1.5, `group-gains` 0.1.5 and `group-heat-balance` 0.1.3, with the chosen option of each reading. -/

namespace Spec

def h_ci : Rat := 5 / 2
def h_rs : Rat := 33 / 5
def h_is : Rat := h_ci + h_rs
def f_sa : Rat := 1 / 10
def kJ_per_Wh : Rat := 18 / 5
def dt : Rat := 1

variable (d : Data)

-- group-exchanges
def A_tparois : Rat := 9 / 2 * d.A_gr                                        -- Eq. 313
def A_mq : Rat := d.A_mq_surf * d.A_gr                                       -- Eq. 317
def C_mq : Rat := d.C_mq_surf * d.A_gr                                       -- Eq. 320
def H_gis : Rat := A_tparois d / (1 / h_ci - 1 / h_is)                       -- Eq. 323
def H_gmqs : Rat := h_is * A_mq d                                            -- Eq. 326
def H_gemq : Rat := d.H_TH_kpt * H_gmqs d / (H_gmqs d - d.H_TH_kpt)          -- Eq. 339, walls-that-conduct-nothing
def theta_es : Rat := if d.H_ges = 0 then d.theta_e else d.theta_e + d.phi_sl / d.H_ges           -- Eq. 342
def theta_em : Rat := if d.H_TH_kpt = 0 then d.theta_e else d.theta_e + d.phi_sh / d.H_TH_kpt     -- Eq. 344

-- group-gains
def f_rl_baies : Rat := d.A_baies / A_tparois d                                                    -- Eq. 349
def f_rm : Rat := A_mq d / A_tparois d                                                             -- Eq. 350
def f_rld : Rat := (A_tparois d - A_mq d - d.A_baies) / (A_tparois d - d.A_baies)                  -- Eq. 351
def f_rmd : Rat := A_mq d / (A_tparois d - d.A_baies)                                              -- Eq. 352
def f_rla : Rat := 1 - f_rl_baies d - f_rm d
def phi_i : Rat := f_sa * d.F_s1 + d.F_s3 + d.conv_gains                                           -- Eq. 346
def phi_la_sun : Rat := match d.light_wall_sun with
  | .AfterAir => f_rld d * (1 - f_sa) * d.F_s1
  | .AllSunlight => f_rld d * d.F_s1
def phi_l : Rat := f_rl_baies d * d.radiant_gains                                                  -- Eq. 347
def phi_mq : Rat := f_rmd d * (1 - f_sa) * d.F_s1 + f_rm d * d.radiant_gains                       -- Eq. 348
def phi_la : Rat := phi_la_sun d + f_rla d * d.radiant_gains
def f_rs : Rat := match d.emitter_surface with
  | .NetOfWindows => 1 - f_rm d - d.H_ges / ((h_ci + h_rs) * A_tparois d)
  | .AllButMass => 1 - f_rm d
  | .WindowsOnly => f_rl_baies d
  | .LightWallsOnly => (A_tparois d - A_mq d - d.A_baies) / A_tparois d
def phi_sys_rad_s : Rat := f_rs d * d.phi_sys_rad                                                  -- Eq. 372
def phi_sys_rad_mq : Rat := f_rm d * d.phi_sys_rad                                                 -- Eq. 372

-- group-heat-balance
def phi_s_windows : Rat := if d.A_baies = 0 then 0 else (1 - d.H_ges / (d.A_baies * (h_ci + h_rs))) * phi_l d
def phi_s : Rat := phi_s_windows d + phi_la d                                                      -- Eq. 361
def capacity_rate : Rat := C_mq d / (kJ_per_Wh * dt)

/-- **The balances of the three points**, as `properties` of `group-heat-balance` states them: what enters a point
during the hour leaves it, and the mass stores the rest. The air and the surface point also balance at the end of the hour. -/
structure Balances (t : Temps) : Prop where
  half_sum : t.mq_mean = (d.theta_mq_previous + t.mq_end) / 2
  air : phi_i d + d.phi_sys_conv + d.H_gei * (d.theta_ei_eq - t.i_mean) + H_gis d * (t.s_mean - t.i_mean) = 0
  surface : phi_s d + phi_sys_rad_s d + d.H_ges * (theta_es d - t.s_mean) + H_gis d * (t.i_mean - t.s_mean)
    + H_gmqs d * (t.mq_mean - t.s_mean) = 0
  mass : phi_mq d + phi_sys_rad_mq d + d.phi_slow + H_gemq d * (theta_em d - t.mq_mean)
    + H_gmqs d * (t.s_mean - t.mq_mean) = capacity_rate d * (t.mq_end - d.theta_mq_previous)
  air_end : phi_i d + d.phi_sys_conv + d.H_gei * (d.theta_ei_eq - t.i_end) + H_gis d * (t.s_end - t.i_end) = 0
  surface_end : phi_s d + phi_sys_rad_s d + d.H_ges * (theta_es d - t.s_end) + H_gis d * (t.i_end - t.s_end)
    + H_gmqs d * (t.mq_end - t.s_end) = 0

-- The closed formulas, Eqs. 362 to 368
def U1 : Rat := H_gis d * d.H_gei / (H_gis d + d.H_gei)
def U2 : Rat := U1 d + d.H_ges
def U3 : Rat := H_gmqs d * U2 d / (H_gmqs d + U2 d)
def share_to_mass : Rat := H_gmqs d / (H_gmqs d + U2 d)
def air_source : Rat := H_gis d / (H_gis d + d.H_gei) * (phi_i d + d.phi_sys_conv + d.H_gei * d.theta_ei_eq)
def phi_mq_tot : Rat := phi_mq d + phi_sys_rad_mq d + H_gemq d * theta_em d
  + share_to_mass d * (phi_s d + phi_sys_rad_s d + d.H_ges * theta_es d + air_source d)
def theta_mq_end : Rat :=
  (d.theta_mq_previous * (capacity_rate d - 1 / 2 * (U3 d + H_gemq d)) + phi_mq_tot d + d.phi_slow)
    / (capacity_rate d + 1 / 2 * (U3 d + H_gemq d))
def theta_s (mq : Rat) : Rat :=
  (H_gmqs d * mq + d.H_ges * theta_es d + phi_s d + phi_sys_rad_s d + air_source d) / (H_gmqs d + d.H_ges + U1 d)
def theta_i (s : Rat) : Rat :=
  (H_gis d * s + d.H_gei * d.theta_ei_eq + phi_i d + d.phi_sys_conv) / (H_gis d + d.H_gei)
def temps : Temps :=
  let mq_mean := (d.theta_mq_previous + theta_mq_end d) / 2
  { i_mean := theta_i d (theta_s d mq_mean), s_mean := theta_s d mq_mean, mq_mean
    i_end := theta_i d (theta_s d (theta_mq_end d)), s_end := theta_s d (theta_mq_end d), mq_end := theta_mq_end d }

def p_trm : Rat := 1 + h_ci / h_rs                                                                 -- Eq. 370
def theta_rm (s i : Rat) : Rat := p_trm * s + (1 - p_trm) * i                                      -- Eq. 369
def theta_op (s i : Rat) : Rat := 1 / 2 * theta_rm s i + (1 - 1 / 2) * i                           -- Eq. 371

/-- `domain` of the three components. Outside it the specification refuses. -/
structure Domain : Prop where
  floor : 0 < d.A_gr
  heavy : 0 < d.A_mq_surf
  capacity : 0 ≤ d.C_mq_surf
  air : 0 ≤ d.H_gei
  windows : 0 ≤ d.A_baies
  other_surface : d.A_baies < A_tparois d
  no_window : 0 < d.A_baies ∨ d.H_ges = 0
  walls : d.H_TH_kpt ≠ H_gmqs d
  heat_of_walls : d.H_TH_kpt ≠ 0 ∨ d.phi_sh = 0
  heat_of_windows : d.H_ges ≠ 0 ∨ d.phi_sl = 0
  surface_solution : 0 < U2 d + H_gmqs d
  mass_solution : 0 < capacity_rate d + 1 / 2 * (U3 d + H_gemq d)

/-- An ordinary room: no negative conductance, a real capacity, and walls that conduct less than the rooms can give them.
Unlike `Domain` it only speaks of what is given. -/
structure Physical : Prop where
  floor : 0 < d.A_gr
  heavy : 0 < d.A_mq_surf
  capacity : 0 < d.C_mq_surf
  air : 0 ≤ d.H_gei
  windows : 0 ≤ d.A_baies
  other_surface : d.A_baies < A_tparois d
  glass : 0 ≤ d.H_ges
  no_window : 0 < d.A_baies ∨ d.H_ges = 0
  walls : 0 ≤ d.H_TH_kpt
  walls_below : d.H_TH_kpt < H_gmqs d
  heat_of_walls : d.H_TH_kpt ≠ 0 ∨ d.phi_sh = 0
  heat_of_windows : d.H_ges ≠ 0 ∨ d.phi_sl = 0

/-! ### The need for heat and cold

`heating-and-cooling-need` 0.3.4, with the chosen options. It takes the temperatures of three runs of the balance: without
power, with a trial power of 10 W per m² to the air, and with the same power as radiation. -/

/-- One equivalent emitter, for heating or for cooling. -/
structure EmitterData where
  P_em_eq : Rat
  P_sd_eq : Rat
  delta_vs_eq : Rat
  delta_vt_eq : Rat
  /-- only for heating; 0 for cooling -/
  delta_presence_eq : Rat
  /-- The sum over the emitters of id_em * Rat_eff / (1 - P_per), of Eq. 810. -/
  asked : Rat

structure NeedData where
  /-- the setpoints with those of the restart: the higher one for heating, the lower one for cooling -/
  theta_iich : Rat
  theta_iifr : Rat
  ch : EmitterData
  fr : EmitterData
  Aut_ch_pro : Bool
  Aut_fr_pro : Bool
  i_clim : Bool

inductive Called | heating | cooling | none
  deriving DecidableEq

section
variable (d : Data) (n : NeedData)

def run (conv rad : Rat) : Temps := temps { d with phi_sys_conv := conv, phi_sys_rad := rad }
def phi_essai : Rat := 10 * d.A_gr
def theta_i_moy_0_0 : Rat := (run d 0 0).i_mean
def theta_rm_moy_0_0 : Rat := theta_rm (run d 0 0).s_mean (run d 0 0).i_mean
def theta_i_moy_10_0 : Rat := (run d (phi_essai d) 0).i_mean
def theta_rm_moy_10_0 : Rat := theta_rm (run d (phi_essai d) 0).s_mean (run d (phi_essai d) 0).i_mean
def theta_i_moy_0_10 : Rat := (run d 0 (phi_essai d)).i_mean
def theta_rm_moy_0_10 : Rat := theta_rm (run d 0 (phi_essai d)).s_mean (run d 0 (phi_essai d)).i_mean

def theta_i_eq_ch : Rat := n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq   -- Eq. 800
def theta_i_eq_fr : Rat := n.theta_iifr + n.fr.delta_vs_eq + n.fr.delta_vt_eq
def theta_sd_eq_ch : Rat := n.ch.P_sd_eq * theta_i_moy_0_0 d + (1 - n.ch.P_sd_eq) * theta_rm_moy_0_0 d    -- Eq. 801
def theta_sd_eq_fr : Rat := n.fr.P_sd_eq * theta_i_moy_0_0 d + (1 - n.fr.P_sd_eq) * theta_rm_moy_0_0 d
def sollicite : Called :=                                                                                 -- Eq. 802
  if theta_sd_eq_ch d n < theta_i_eq_ch n then .heating
  else if theta_sd_eq_fr d n > theta_i_eq_fr n then .cooling else .none
def P_sd : Rat := if sollicite d n = .heating then n.ch.P_sd_eq else n.fr.P_sd_eq
def P_em : Rat := if sollicite d n = .heating then n.ch.P_em_eq else n.fr.P_em_eq
def theta_sd_0 : Rat := P_sd d n * theta_i_moy_0_0 d + (1 - P_sd d n) * theta_rm_moy_0_0 d
def theta_i_moy_10 : Rat := P_em d n * theta_i_moy_10_0 d + (1 - P_em d n) * theta_i_moy_0_10 d           -- Eq. 804
def theta_rm_moy_10 : Rat := P_em d n * theta_rm_moy_10_0 d + (1 - P_em d n) * theta_rm_moy_0_10 d
def theta_sd_10 : Rat := P_sd d n * theta_i_moy_10 d n + (1 - P_sd d n) * theta_rm_moy_10 d n             -- Eq. 805
def a_0 : Rat := -phi_essai d / (theta_sd_10 d n - theta_sd_0 d n) * theta_sd_0 d n                       -- Eq. 806
def a_1 : Rat := phi_essai d / (theta_sd_10 d n - theta_sd_0 d n)
def theta_ic : Rat :=
  if sollicite d n = .heating then theta_i_eq_ch n else if sollicite d n = .cooling then theta_i_eq_fr n else theta_sd_0 d n
def phi_crois : Rat :=                                                                                    -- Eq. 807
  if n.i_clim then a_0 d n + a_1 d n * theta_ic d n else max (a_0 d n + a_1 d n * theta_ic d n) 0
def phi_crois_ch : Rat := max 0 (phi_crois d n)                                                           -- Eq. 808
def phi_crois_fr : Rat := min 0 (phi_crois d n)
def phi_util : Rat :=                                                   -- Eq. 809, too-cold-and-too-warm: nothing
  if (sollicite d n = .heating ∧ theta_sd_eq_ch d n < theta_i_eq_ch n ∧ n.Aut_ch_pro)
    ∨ (sollicite d n = .cooling ∧ theta_sd_eq_fr d n > theta_i_eq_fr n ∧ n.Aut_fr_pro) then phi_crois d n else 0
def id_bch : Rat := if phi_util d n ≠ 0 then phi_crois_ch d n / phi_crois d n else 0
def id_bfr : Rat := if phi_util d n ≠ 0 then phi_crois_fr d n / phi_crois d n else 0
def Q_sys_ch : Rat := n.ch.asked * max 0 (phi_util d n)                                                   -- Eqs. 810, 824
def Q_sys_fr : Rat := n.fr.asked * min 0 (phi_util d n)
def phi_conv : Rat := P_em d n * phi_util d n                                                             -- Eq. 827
def phi_rad : Rat := (1 - P_em d n) * phi_util d n
def delta_op : Rat := id_bch d n * (n.ch.delta_vt_eq + n.ch.delta_vs_eq) + id_bfr d n * (n.fr.delta_vs_eq + n.fr.delta_vt_eq)
end

/-! The same with the option `start` of the reading `moment-that-the-thermostat-sees`. Only what the option sets, and what follows
from it, is new. `x` and `y` are the air and the mean radiant temperature at the end of the hour before. -/
namespace Start
variable (d : Data) (n : NeedData) (x y : Rat)

def theta_sd_eq_ch : Rat := n.ch.P_sd_eq * x + (1 - n.ch.P_sd_eq) * y
def theta_sd_eq_fr : Rat := n.fr.P_sd_eq * x + (1 - n.fr.P_sd_eq) * y
def sollicite : Called :=
  if theta_sd_eq_ch n x y < theta_i_eq_ch n then .heating
  else if theta_sd_eq_fr n x y > theta_i_eq_fr n then .cooling else .none
def P_sd : Rat := if sollicite n x y = .heating then n.ch.P_sd_eq else n.fr.P_sd_eq
def P_em : Rat := if sollicite n x y = .heating then n.ch.P_em_eq else n.fr.P_em_eq
def theta_sd_0 : Rat := P_sd n x y * theta_i_moy_0_0 d + (1 - P_sd n x y) * theta_rm_moy_0_0 d
def theta_i_moy_10 : Rat := P_em n x y * theta_i_moy_10_0 d + (1 - P_em n x y) * theta_i_moy_0_10 d
def theta_rm_moy_10 : Rat := P_em n x y * theta_rm_moy_10_0 d + (1 - P_em n x y) * theta_rm_moy_0_10 d
def theta_sd_10 : Rat := P_sd n x y * theta_i_moy_10 d n x y + (1 - P_sd n x y) * theta_rm_moy_10 d n x y
def a_0 : Rat := -phi_essai d / (theta_sd_10 d n x y - theta_sd_0 d n x y) * theta_sd_0 d n x y
def a_1 : Rat := phi_essai d / (theta_sd_10 d n x y - theta_sd_0 d n x y)
def theta_ic : Rat :=
  if sollicite n x y = .heating then theta_i_eq_ch n
  else if sollicite n x y = .cooling then theta_i_eq_fr n else theta_sd_0 d n x y
def phi_crois : Rat :=
  if sollicite n x y = .heating then max 0 (a_0 d n x y + a_1 d n x y * theta_ic d n x y)
  else if sollicite n x y = .cooling ∧ n.i_clim = true then min 0 (a_0 d n x y + a_1 d n x y * theta_ic d n x y) else 0
def phi_crois_ch : Rat := max 0 (phi_crois d n x y)
def phi_crois_fr : Rat := min 0 (phi_crois d n x y)
def phi_util : Rat :=
  if (sollicite n x y = .heating ∧ theta_sd_eq_ch n x y < theta_i_eq_ch n ∧ n.Aut_ch_pro)
    ∨ (sollicite n x y = .cooling ∧ theta_sd_eq_fr n x y > theta_i_eq_fr n ∧ n.Aut_fr_pro) then phi_crois d n x y else 0
def id_bch : Rat := if phi_util d n x y ≠ 0 then phi_crois_ch d n x y / phi_crois d n x y else 0
def id_bfr : Rat := if phi_util d n x y ≠ 0 then phi_crois_fr d n x y / phi_crois d n x y else 0
def Q_sys_ch : Rat := n.ch.asked * max 0 (phi_util d n x y)
def Q_sys_fr : Rat := n.fr.asked * min 0 (phi_util d n x y)
def phi_conv : Rat := P_em n x y * phi_util d n x y
def phi_rad : Rat := (1 - P_em n x y) * phi_util d n x y
def delta_op : Rat :=
  id_bch d n x y * (n.ch.delta_vt_eq + n.ch.delta_vs_eq) + id_bfr d n x y * (n.fr.delta_vs_eq + n.fr.delta_vt_eq)
end Start

end Spec

/-! ## The calculation of the engine

`fast/engine/src/room.rs`, statement by statement with its names. A test in `fast/engine/tests/proof.rs` fails when
the text of these functions changes there. -/

namespace Engine

def H_CI : Rat := 5 / 2
def H_RS : Rat := 33 / 5
def H_IS : Rat := H_CI + H_RS

structure Room where
  a_gr : Rat
  a_tparois : Rat
  a_baies : Rat
  h_gis : Rat
  h_gmqs : Rat
  rate : Rat
  h_th_kpt : Rat
  h_gemq : Rat
  f_rl : Rat
  f_rm : Rat
  f_rld : Rat
  f_rmd : Rat

def Room.new (a_gr a_mq_surf c_mq_surf h_th_kpt a_baies : Rat) : Option Room :=
  let a_tparois := 9 / 2 * a_gr
  let a_mq := a_mq_surf * a_gr
  let h_gmqs := H_IS * a_mq
  if a_baies ≥ a_tparois then none
  else if h_th_kpt ≥ h_gmqs then none
  else some {
    a_gr
    a_tparois
    a_baies
    h_gis := a_tparois / (1 / H_CI - 1 / H_IS)
    h_gmqs
    rate := c_mq_surf * a_gr / (18 / 5)
    h_th_kpt
    h_gemq := h_th_kpt * h_gmqs / (h_gmqs - h_th_kpt)
    f_rl := a_baies / a_tparois
    f_rm := a_mq / a_tparois
    f_rld := (a_tparois - a_mq - a_baies) / (a_tparois - a_baies)
    f_rmd := a_mq / (a_tparois - a_baies) }

structure Gains where
  f_s1 : Rat
  f_s3 : Rat
  conv : Rat
  rad : Rat

def group_gains (light_wall_sun : LightWallSun) (r : Room) (g : Gains) : Rat × Rat × Rat × Rat :=
  let after := if light_wall_sun = .AllSunlight then 1 else 9 / 10
  (1 / 10 * g.f_s1 + g.f_s3 + g.conv,
   r.f_rl * g.rad,
   r.f_rld * after * g.f_s1 + (1 - r.f_rl - r.f_rm) * g.rad,
   r.f_rmd * (9 / 10) * g.f_s1 + r.f_rm * g.rad)

structure Temperatures where
  i_mean : Rat
  s_mean : Rat
  i_end : Rat
  s_end : Rat
  mq_end : Rat

def P_TRM : Rat := 1 + H_CI / H_RS
def Temperatures.rm_mean (t : Temperatures) : Rat := P_TRM * t.s_mean + (1 - P_TRM) * t.i_mean
def Temperatures.rm_end (t : Temperatures) : Rat := P_TRM * t.s_end + (1 - P_TRM) * t.i_end
/-- With the rule `OperativeWeight::Radiant`. -/
def Temperatures.op_mean (t : Temperatures) : Rat := 1 / 2 * t.i_mean + 1 / 2 * t.rm_mean
def Temperatures.op_end (t : Temperatures) : Rat := 1 / 2 * t.i_end + 1 / 2 * t.rm_end

structure HourBalance where
  free : Temperatures
  conv : Temperatures
  rad : Temperatures

structure HourInput where
  h_gei : Rat
  theta_ei_eq : Rat
  theta_e : Rat
  h_ges : Rat
  phi_sl : Rat
  phi_sh : Rat
  phi_slow : Rat
  theta_mq_previous : Rat

/-- The closure `temps` of `hour_balance`, with what it takes from around it as arguments. -/
def temps (r : Room) (sum_air sum_s : Rat) (mq_mean mq_end at_surface air : Rat) : Temperatures :=
  let s_mean := (r.h_gmqs * mq_mean + at_surface) / sum_s
  let s_end := (r.h_gmqs * mq_end + at_surface) / sum_s
  { i_mean := (r.h_gis * s_mean + air) / sum_air
    s_mean
    i_end := (r.h_gis * s_end + air) / sum_air
    s_end
    mq_end }

def hour_balance (emitter_surface : EmitterSurface) (r : Room) (i : HourInput) (gains : Rat × Rat × Rat × Rat) : HourBalance :=
  let (phi_i, phi_l, phi_la, phi_mq) := gains
  let phi_s := (if r.a_baies = 0 then 0 else (1 - i.h_ges / (r.a_baies * H_IS)) * phi_l) + phi_la
  let sum_air := r.h_gis + i.h_gei
  let u1 := r.h_gis * i.h_gei / sum_air
  let u2 := u1 + i.h_ges
  let sum_s := r.h_gmqs + u2
  let u3 := r.h_gmqs * u2 / sum_s
  let share := r.h_gmqs / sum_s
  let den := r.rate + 1 / 2 * (u3 + r.h_gemq)
  let to_surface := r.h_gis / sum_air
  let windows := i.h_ges * i.theta_e + i.phi_sl
  let walls := if r.h_th_kpt = 0 then 0 else r.h_gemq * (i.theta_e + i.phi_sh / r.h_th_kpt)
  let air := i.h_gei * i.theta_ei_eq + phi_i
  let at_surface := phi_s + windows + to_surface * air
  let mq_end := (i.theta_mq_previous * (r.rate - 1 / 2 * (u3 + r.h_gemq)) + phi_mq + walls + share * at_surface + i.phi_slow) / den
  let mq_mean := 1 / 2 * (i.theta_mq_previous + mq_end)
  let temps := temps r sum_air sum_s
  let free := temps mq_mean mq_end at_surface air
  let d := share * to_surface / den
  let conv := temps (1 / 2 * d) d to_surface 1
  let f_rs := match emitter_surface with
    | .NetOfWindows => 1 - r.f_rm - i.h_ges / (H_IS * r.a_tparois)
    | .AllButMass => 1 - r.f_rm
    | .WindowsOnly => r.f_rl
    | .LightWallsOnly => 1 - r.f_rl - r.f_rm
  let d := (r.f_rm + share * f_rs) / den
  let rad := temps (1 / 2 * d) d f_rs 0
  { free, conv, rad }

def HourBalance.with_power (b : HourBalance) (conv rad : Rat) : Temperatures :=
  let f := fun (a b c : Rat) => a + conv * b + rad * c
  { i_mean := f b.free.i_mean b.conv.i_mean b.rad.i_mean
    s_mean := f b.free.s_mean b.conv.s_mean b.rad.s_mean
    i_end := f b.free.i_end b.conv.i_end b.rad.i_end
    s_end := f b.free.s_end b.conv.s_end b.rad.s_end
    mq_end := f b.free.mq_end b.conv.mq_end b.rad.mq_end }

structure Emitter where
  p_em : Rat
  p_sd : Rat
  delta_vs : Rat
  delta_vt : Rat
  delta_presence : Rat
  asked : Rat

structure NeedInput where
  theta_iich : Rat
  theta_iifr : Rat
  aut_ch : Bool
  aut_fr : Bool
  i_clim : Bool
  theta_i_fin : Rat
  theta_rm_fin : Rat

structure Need where
  ch_brut : Rat := 0
  fr_brut : Rat := 0
  q_sys_ch : Rat := 0
  q_sys_fr : Rat := 0
  conv : Rat := 0
  rad : Rat := 0
  delta_op : Rat := 0

/-- `at_start` is the rule `ThermostatMoment::Start`. The chosen option is `Mean`. -/
def need (at_start : Bool) (b : HourBalance) (i : NeedInput) (heat cold : Emitter) : Need :=
  let set_ch := i.theta_iich + heat.delta_vs + heat.delta_vt + heat.delta_presence
  let set_fr := i.theta_iifr + cold.delta_vs + cold.delta_vt
  let air := b.free.i_mean
  let rm := b.free.rm_mean
  let sees := fun (p : Rat) => p * air + (1 - p) * rm
  let test := fun (p : Rat) => if at_start then p * i.theta_i_fin + (1 - p) * i.theta_rm_fin else sees p
  let heating : Bool := test heat.p_sd < set_ch
  let cooling : Bool := !heating && test cold.p_sd > set_fr
  if !heating && !cooling then {}
  else
    let e := if heating then heat else cold
    let set := if heating then set_ch else set_fr
    let answer := fun (t : Temperatures) => e.p_sd * t.i_mean + (1 - e.p_sd) * t.rm_mean
    let per_watt := e.p_em * answer b.conv + (1 - e.p_em) * answer b.rad
    let phi := (set - sees e.p_sd) / per_watt
    let phi := if !i.i_clim || (at_start && heating) then max phi 0 else phi
    let phi := if at_start && cooling then min phi 0 else phi
    let n : Need := { ch_brut := max phi 0, fr_brut := min phi 0 }
    if (heating && i.aut_ch) || (cooling && i.aut_fr) then
      let n := { n with conv := e.p_em * phi, rad := (1 - e.p_em) * phi }
      if phi > 0 then { n with q_sys_ch := phi * heat.asked, delta_op := heat.delta_vt + heat.delta_vs }
      else if phi < 0 then { n with q_sys_fr := phi * cold.asked, delta_op := cold.delta_vs + cold.delta_vt }
      else n
    else n

/-- The hour as `year.rs` puts it together. -/
def room (d : Data) : Option Room := Room.new d.A_gr d.A_mq_surf d.C_mq_surf d.H_TH_kpt d.A_baies
def balance (d : Data) (r : Room) : HourBalance :=
  hour_balance d.emitter_surface r
    { h_gei := d.H_gei, theta_ei_eq := d.theta_ei_eq, theta_e := d.theta_e, h_ges := d.H_ges, phi_sl := d.phi_sl
      phi_sh := d.phi_sh, phi_slow := d.phi_slow, theta_mq_previous := d.theta_mq_previous }
    (group_gains d.light_wall_sun r { f_s1 := d.F_s1, f_s3 := d.F_s3, conv := d.conv_gains, rad := d.radiant_gains })

def emitter (e : Spec.EmitterData) : Emitter :=
  { p_em := e.P_em_eq, p_sd := e.P_sd_eq, delta_vs := e.delta_vs_eq, delta_vt := e.delta_vt_eq
    delta_presence := e.delta_presence_eq, asked := e.asked }
/-- The need with the chosen option of the thermostat, which does not look at the hour before. -/
def needOf (b : HourBalance) (n : Spec.NeedData) (theta_i_fin theta_rm_fin : Rat) : Need :=
  need false b { theta_iich := n.theta_iich, theta_iifr := n.theta_iifr, aut_ch := n.Aut_ch_pro, aut_fr := n.Aut_fr_pro
                 i_clim := n.i_clim, theta_i_fin, theta_rm_fin } (emitter n.ch) (emitter n.fr)
/-- The need with the option `start`. -/
def needAtStart (b : HourBalance) (n : Spec.NeedData) (theta_i_fin theta_rm_fin : Rat) : Need :=
  need true b { theta_iich := n.theta_iich, theta_iifr := n.theta_iifr, aut_ch := n.Aut_ch_pro, aut_fr := n.Aut_fr_pro
                i_clim := n.i_clim, theta_i_fin, theta_rm_fin } (emitter n.ch) (emitter n.fr)

end Engine

/-! ## Proofs -/

/-- The three balances with plain names: conductances, what reaches the air (`a`), the surface (`σ`) and the mass (`μ`). -/
structure Nodes (G M gei ges W rate prev a σ μ : Rat) (t : Temps) : Prop where
  half : t.mq_mean = (prev + t.mq_end) / 2
  air : a - gei * t.i_mean + G * (t.s_mean - t.i_mean) = 0
  surface : σ - ges * t.s_mean + G * (t.i_mean - t.s_mean) + M * (t.mq_mean - t.s_mean) = 0
  mass : μ - W * t.mq_mean + M * (t.s_mean - t.mq_mean) = rate * (t.mq_end - prev)
  air_end : a - gei * t.i_end + G * (t.s_end - t.i_end) = 0
  surface_end : σ - ges * t.s_end + G * (t.i_end - t.s_end) + M * (t.mq_end - t.s_end) = 0

/-- The solution of `Nodes`, by eliminating the air and then the surface. -/
def solution (G M gei ges W rate prev a σ μ : Rat) : Temps :=
  let sum_air := G + gei
  let sum_s := M + (G * gei / sum_air + ges)
  let u3 := M * (G * gei / sum_air + ges) / sum_s
  let S := σ + G / sum_air * a
  let mq_end := (prev * (rate - 1 / 2 * (u3 + W)) + μ + M / sum_s * S) / (rate + 1 / 2 * (u3 + W))
  let mq_mean := (prev + mq_end) / 2
  let s := fun mq => (M * mq + S) / sum_s
  let i := fun s => (G * s + a) / sum_air
  { i_mean := i (s mq_mean), s_mean := s mq_mean, mq_mean, i_end := i (s mq_end), s_end := s mq_end, mq_end }

theorem air_surface {G M gei ges a σ mq s i sum_air sum_s to_surface : Rat}
    (e1 : sum_air = G + gei) (e2 : sum_s = M + (G * gei / sum_air + ges)) (e3 : to_surface = G / sum_air)
    (h1 : sum_air ≠ 0) (h2 : sum_s ≠ 0) :
    (a - gei * i + G * (s - i) = 0 ∧ σ - ges * s + G * (i - s) + M * (mq - s) = 0)
    ↔ (s = (M * mq + (σ + to_surface * a)) / sum_s ∧ i = (G * s + a) / sum_air) := by
  constructor
  · intro ⟨h, k⟩
    have hi : i = (G * s + a) / sum_air := by grind
    have : s * sum_s = M * mq + (σ + to_surface * a) := by grind
    exact ⟨by grind, hi⟩
  · intro ⟨h, k⟩
    have h' : s * sum_s = M * mq + (σ + to_surface * a) := by grind
    have k' : i * sum_air = G * s + a := by grind
    constructor <;> grind

theorem mass_node {M W rate prev μ S s mq me u2 sum_s u3 share den : Rat}
    (e1 : sum_s = M + u2) (e2 : u3 = M * u2 / sum_s) (e3 : share = M / sum_s)
    (e4 : den = rate + 1 / 2 * (u3 + W)) (h2 : sum_s ≠ 0) (h3 : den ≠ 0)
    (hs : s = (M * mq + S) / sum_s) (hm : mq = (prev + me) / 2) :
    (μ - W * mq + M * (s - mq) = rate * (me - prev))
    ↔ me = (prev * (rate - 1 / 2 * (u3 + W)) + μ + share * S) / den := by
  have a : M * (s - mq) = share * S - u3 * mq := by grind
  rw [a]
  constructor
  · intro h
    have : me * den = prev * (rate - 1 / 2 * (u3 + W)) + μ + share * S := by grind
    grind
  · intro h
    have : me * den = prev * (rate - 1 / 2 * (u3 + W)) + μ + share * S := by grind
    grind

/-- The balances have exactly one solution. -/
theorem nodes_iff {G M gei ges W rate prev a σ μ : Rat} {t : Temps} (h1 : G + gei ≠ 0)
    (h2 : M + (G * gei / (G + gei) + ges) ≠ 0)
    (h3 : rate + 1 / 2 * (M * (G * gei / (G + gei) + ges) / (M + (G * gei / (G + gei) + ges)) + W) ≠ 0) :
    Nodes G M gei ges W rate prev a σ μ t ↔ t = solution G M gei ges W rate prev a σ μ := by
  constructor
  · intro n
    obtain ⟨s1, i1⟩ := (air_surface rfl rfl rfl h1 h2).1 ⟨n.air, n.surface⟩
    obtain ⟨s2, i2⟩ := (air_surface rfl rfl rfl h1 h2).1 ⟨n.air_end, n.surface_end⟩
    have m := (mass_node rfl rfl rfl rfl h2 h3 s1 n.half).1 n.mass
    have half := n.half
    cases t
    simp only [solution, Temps.mk.injEq] at *
    subst m half s1 s2 i1 i2
    simp
  · intro e
    subst e
    have p := fun mq => (air_surface (a := a) (σ := σ) (mq := mq) rfl rfl rfl h1 h2).2 ⟨rfl, rfl⟩
    exact ⟨rfl, (p _).1, (p _).2, (mass_node rfl rfl rfl rfl h2 h3 rfl rfl).2 rfl, (p _).1, (p _).2⟩

/-- Sources add up, and so do the temperatures that they give. -/
theorem nodes_add {G M gei ges W rate prev a σ μ a₁ σ₁ μ₁ a₂ σ₂ μ₂ x y : Rat} {t t₁ t₂ : Temps}
    (h : Nodes G M gei ges W rate prev a σ μ t) (h₁ : Nodes G M gei ges W rate 0 a₁ σ₁ μ₁ t₁)
    (h₂ : Nodes G M gei ges W rate 0 a₂ σ₂ μ₂ t₂) :
    Nodes G M gei ges W rate prev (a + x * a₁ + y * a₂) (σ + x * σ₁ + y * σ₂) (μ + x * μ₁ + y * μ₂)
      { i_mean := t.i_mean + x * t₁.i_mean + y * t₂.i_mean, s_mean := t.s_mean + x * t₁.s_mean + y * t₂.s_mean
        mq_mean := t.mq_mean + x * t₁.mq_mean + y * t₂.mq_mean, i_end := t.i_end + x * t₁.i_end + y * t₂.i_end
        s_end := t.s_end + x * t₁.s_end + y * t₂.s_end, mq_end := t.mq_end + x * t₁.mq_end + y * t₂.mq_end } := by
  obtain ⟨a1, a2, a3, a4, a5, a6⟩ := h
  obtain ⟨b1, b2, b3, b4, b5, b6⟩ := h₁
  obtain ⟨c1, c2, c3, c4, c5, c6⟩ := h₂
  constructor <;> dsimp only <;> grind

section
variable (d : Data)

-- What reaches the three points, for the specification.
def to_air : Rat := Spec.phi_i d + d.phi_sys_conv + d.H_gei * d.theta_ei_eq
def to_surface : Rat := Spec.phi_s d + Spec.phi_sys_rad_s d + d.H_ges * Spec.theta_es d
def to_mass : Rat := Spec.phi_mq d + Spec.phi_sys_rad_mq d + d.phi_slow + Spec.H_gemq d * Spec.theta_em d

theorem balances_iff_nodes (t : Temps) : Spec.Balances d t ↔
    Nodes (Spec.H_gis d) (Spec.H_gmqs d) d.H_gei d.H_ges (Spec.H_gemq d) (Spec.capacity_rate d) d.theta_mq_previous
      (to_air d) (to_surface d) (to_mass d) t := by
  constructor <;> intro ⟨h1, h2, h3, h4, h5, h6⟩ <;> constructor <;> (try simp only [to_air, to_surface, to_mass] at *) <;> grind

theorem temps_eq_solution : Spec.temps d =
    solution (Spec.H_gis d) (Spec.H_gmqs d) d.H_gei d.H_ges (Spec.H_gemq d) (Spec.capacity_rate d) d.theta_mq_previous
      (to_air d) (to_surface d) (to_mass d) := by
  have e : Spec.theta_mq_end d = (solution (Spec.H_gis d) (Spec.H_gmqs d) d.H_gei d.H_ges (Spec.H_gemq d)
      (Spec.capacity_rate d) d.theta_mq_previous (to_air d) (to_surface d) (to_mass d)).mq_end := by
    simp only [solution, Spec.theta_mq_end, Spec.phi_mq_tot, Spec.share_to_mass, Spec.air_source, Spec.U3, Spec.U2,
      Spec.U1, to_air, to_surface, to_mass]
    grind
  have f : ∀ mq, Spec.theta_s d mq = (Spec.H_gmqs d * mq + (to_surface d + Spec.H_gis d / (Spec.H_gis d + d.H_gei) * to_air d))
      / (Spec.H_gmqs d + (Spec.H_gis d * d.H_gei / (Spec.H_gis d + d.H_gei) + d.H_ges)) := by
    intro mq
    simp only [Spec.theta_s, Spec.air_source, Spec.U1, to_air, to_surface]
    grind
  have g : ∀ s, Spec.theta_i d s = (Spec.H_gis d * s + to_air d) / (Spec.H_gis d + d.H_gei) := by
    intro s
    simp only [Spec.theta_i, to_air]
    grind
  simp only [Spec.temps, e, f, g]
  rfl

/-- The conductance of the air to the surface point is positive. -/
theorem H_gis_pos (h : 0 < d.A_gr) : 0 < Spec.H_gis d := by
  simp only [Spec.H_gis, Spec.A_tparois, Spec.h_ci, Spec.h_is, Spec.h_rs]
  grind

theorem div_nonneg {a b : Rat} (ha : 0 ≤ a) (hb : 0 ≤ b) : 0 ≤ a / b := by
  rw [Rat.div_def]
  rcases Rat.le_iff_lt_or_eq.1 hb with h | h
  · exact Rat.mul_nonneg ha (Rat.le_of_lt (Rat.inv_pos.2 h))
  · subst h; simp
theorem div_pos {a b : Rat} (ha : 0 < a) (hb : 0 < b) : 0 < a / b := by
  rw [Rat.div_def]; exact Rat.mul_pos ha (Rat.inv_pos.2 hb)

theorem positive (h : Spec.Physical d) :
    0 < Spec.H_gis d ∧ 0 < Spec.H_gmqs d ∧ 0 < Spec.capacity_rate d ∧ 0 ≤ Spec.H_gemq d := by
  have m : 0 < Spec.H_gmqs d :=
    Rat.mul_pos (by simp only [Spec.h_is, Spec.h_ci, Spec.h_rs]; grind) (Rat.mul_pos h.heavy h.floor)
  refine ⟨H_gis_pos d h.floor, m, ?_, ?_⟩
  · exact div_pos (Rat.mul_pos h.capacity h.floor) (by simp only [Spec.kJ_per_Wh, Spec.dt]; grind)
  · exact div_nonneg (Rat.mul_nonneg h.walls (by grind)) (by have := h.walls_below; grind)

theorem _root_.HeatBalance.Spec.Domain.solvable {d : Data} (h : Spec.Domain d) :
    Spec.H_gis d + d.H_gei ≠ 0 ∧
    Spec.H_gmqs d + (Spec.H_gis d * d.H_gei / (Spec.H_gis d + d.H_gei) + d.H_ges) ≠ 0 ∧
    Spec.capacity_rate d + 1 / 2 * (Spec.H_gmqs d * (Spec.H_gis d * d.H_gei / (Spec.H_gis d + d.H_gei) + d.H_ges)
      / (Spec.H_gmqs d + (Spec.H_gis d * d.H_gei / (Spec.H_gis d + d.H_gei) + d.H_ges)) + Spec.H_gemq d) ≠ 0 := by
  have h1 := H_gis_pos d h.floor
  have h2 := h.air
  have h3 := h.surface_solution
  have h4 := h.mass_solution
  simp only [Spec.U3, Spec.U2, Spec.U1] at h3 h4
  refine ⟨by grind, by grind, by grind⟩

/-- What `Room.new` returns, in the words of the specification, and what it refuses. -/
theorem room_eq {r : Engine.Room} (hr : Engine.room d = some r) :
    d.A_baies < Spec.A_tparois d ∧ d.H_TH_kpt < Spec.H_gmqs d ∧
    r = { a_gr := d.A_gr, a_tparois := Spec.A_tparois d, a_baies := d.A_baies, h_gis := Spec.H_gis d
          h_gmqs := Spec.H_gmqs d, rate := Spec.capacity_rate d, h_th_kpt := d.H_TH_kpt, h_gemq := Spec.H_gemq d
          f_rl := Spec.f_rl_baies d, f_rm := Spec.f_rm d, f_rld := Spec.f_rld d, f_rmd := Spec.f_rmd d } := by
  simp only [Engine.room, Engine.Room.new] at hr
  split at hr
  · contradiction
  · split at hr
    · contradiction
    · rename_i h1 h2
      refine ⟨Rat.not_le.1 h1, Rat.not_le.1 h2, ?_⟩
      injection hr with hr
      subst hr
      simp only [Engine.Room.mk.injEq]
      have : d.C_mq_surf * d.A_gr / (18 / 5) = Spec.capacity_rate d := by
        simp only [Spec.capacity_rate, Spec.C_mq, Spec.kJ_per_Wh, Spec.dt]
        grind
      repeat' apply And.intro
      all_goals first | trivial | exact this | rfl

/-- The engine does not return the mean temperature of the mass. -/
def shown (t : Temps) : Engine.Temperatures :=
  { i_mean := t.i_mean, s_mean := t.s_mean, i_end := t.i_end, s_end := t.s_end, mq_end := t.mq_end }

theorem engine_temps {r : Engine.Room} {gei ges prev a σ μ mm me S : Rat}
    (e : me = (solution r.h_gis r.h_gmqs gei ges r.h_gemq r.rate prev a σ μ).mq_end) (m : mm = (prev + me) / 2)
    (hS : S = σ + r.h_gis / (r.h_gis + gei) * a) :
    Engine.temps r (r.h_gis + gei) (r.h_gmqs + (r.h_gis * gei / (r.h_gis + gei) + ges)) mm me S a
      = shown (solution r.h_gis r.h_gmqs gei ges r.h_gemq r.rate prev a σ μ) := by
  subst m hS e
  rfl

/-- The shares of the heat are those of `group-gains`. -/
theorem gains_eq {r : Engine.Room} (hr : Engine.room d = some r) :
    Engine.group_gains d.light_wall_sun r { f_s1 := d.F_s1, f_s3 := d.F_s3, conv := d.conv_gains, rad := d.radiant_gains }
      = (Spec.phi_i d, Spec.phi_l d, Spec.phi_la d, Spec.phi_mq d) := by
  obtain ⟨_, _, rfl⟩ := room_eq d hr
  simp only [Engine.group_gains, Prod.mk.injEq]
  refine ⟨rfl, rfl, ?_, ?_⟩
  · simp only [Spec.phi_la, Spec.phi_la_sun, Spec.f_rla, Spec.f_sa]
    cases d.light_wall_sun <;> simp <;> grind
  · simp only [Spec.phi_mq, Spec.f_sa]
    grind

-- The order of the terms differs between the two texts.
theorem free_sum {p k m w S x : Rat} : p * k + m + w + S + x = p * k + (m + x + w) + S := by grind
theorem conv_sum {k sh ts : Rat} : sh * ts = 0 * k + 0 + sh * (0 + ts * 1) := by grind
theorem rad_sum {k sh ts m s : Rat} : m + sh * s = 0 * k + m + sh * (s + ts * 0) := by grind
theorem half_sum {p e : Rat} : 1 / 2 * (p + e) = (p + e) / 2 := by grind
theorem half_zero {e : Rat} : 1 / 2 * e = (0 + e) / 2 := by grind

theorem walls_eq : (if d.H_TH_kpt = 0 then 0 else Spec.H_gemq d * (d.theta_e + d.phi_sh / d.H_TH_kpt)) = Spec.H_gemq d * Spec.theta_em d := by
  simp only [Spec.theta_em]
  split
  · rename_i h
    have : Spec.H_gemq d = 0 := by simp only [Spec.H_gemq, h]; grind
    grind
  · rfl

theorem windows_eq (glass : d.H_ges ≠ 0 ∨ d.phi_sl = 0) :
    d.H_ges * d.theta_e + d.phi_sl = d.H_ges * Spec.theta_es d := by
  simp only [Spec.theta_es]
  split <;> grind

theorem phi_s_eq : (if d.A_baies = 0 then 0 else (1 - d.H_ges / (d.A_baies * Engine.H_IS)) * Spec.phi_l d) + Spec.phi_la d
    = Spec.phi_s d := rfl

theorem f_rs_eq (hA : Spec.A_tparois d ≠ 0) : (match d.emitter_surface with
      | .NetOfWindows => 1 - Spec.f_rm d - d.H_ges / (Engine.H_IS * Spec.A_tparois d)
      | .AllButMass => 1 - Spec.f_rm d
      | .WindowsOnly => Spec.f_rl_baies d
      | .LightWallsOnly => 1 - Spec.f_rl_baies d - Spec.f_rm d) = Spec.f_rs d := by
  simp only [Spec.f_rs, Spec.f_rl_baies, Spec.f_rm]
  split
  · rfl
  · rfl
  · rfl
  · grind

/-- The three answers of `hour_balance` are three solutions of the balances: of the hour without power, of 1 W to the air
and of 1 W of radiant heat. -/
theorem balance_eq {r : Engine.Room} (hr : Engine.room d = some r)
    (glass : d.H_ges ≠ 0 ∨ d.phi_sl = 0) (hA : Spec.A_tparois d ≠ 0) :
    let sol := solution (Spec.H_gis d) (Spec.H_gmqs d) d.H_gei d.H_ges (Spec.H_gemq d) (Spec.capacity_rate d)
    Engine.balance d r =
      { free := shown (sol d.theta_mq_previous (d.H_gei * d.theta_ei_eq + Spec.phi_i d) (Spec.phi_s d + d.H_ges * Spec.theta_es d)
          (Spec.phi_mq d + d.phi_slow + Spec.H_gemq d * Spec.theta_em d))
        conv := shown (sol 0 1 0 0)
        rad := shown (sol 0 0 (Spec.f_rs d) (Spec.f_rm d)) } := by
  intro sol
  have hg := gains_eq d hr
  obtain ⟨_, _, rfl⟩ := room_eq d hr
  simp only [Engine.balance, hg, Engine.hour_balance, windows_eq d glass, walls_eq d, f_rs_eq d hA, phi_s_eq d, Engine.HourBalance.mk.injEq]
  refine ⟨engine_temps ?_ ?_ ?_, engine_temps ?_ ?_ ?_, engine_temps ?_ ?_ ?_⟩
  · exact congrArg (· / _) free_sum
  · exact half_sum
  · rfl
  · exact congrArg (· / _) conv_sum
  · exact half_zero
  · grind
  · exact congrArg (· / _) rad_sum
  · exact half_zero
  · grind

/-- **The engine gives the temperatures of the specification**, in every hour that the specification allows and for
which the engine does not refuse the room. -/
theorem engine_eq_spec {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) :
    (Engine.balance d r).with_power d.phi_sys_conv d.phi_sys_rad = shown (Spec.temps d) := by
  have hA : Spec.A_tparois d ≠ 0 := by have := h.floor; simp only [Spec.A_tparois]; grind
  obtain ⟨h1, h2, h3⟩ := h.solvable
  have n := balance_eq d hr h.heat_of_windows hA
  have free := (nodes_iff (prev := d.theta_mq_previous) (a := d.H_gei * d.theta_ei_eq + Spec.phi_i d)
    (σ := Spec.phi_s d + d.H_ges * Spec.theta_es d) (μ := Spec.phi_mq d + d.phi_slow + Spec.H_gemq d * Spec.theta_em d)
    h1 h2 h3).2 rfl
  have conv := (nodes_iff (prev := 0) (a := 1) (σ := 0) (μ := 0) h1 h2 h3).2 rfl
  have rad := (nodes_iff (prev := 0) (a := 0) (σ := Spec.f_rs d) (μ := Spec.f_rm d) h1 h2 h3).2 rfl
  have sum := nodes_add (x := d.phi_sys_conv) (y := d.phi_sys_rad) free conv rad
  have ea : d.H_gei * d.theta_ei_eq + Spec.phi_i d + d.phi_sys_conv * 1 + d.phi_sys_rad * 0 = to_air d := by
    simp only [to_air]; grind
  have es : Spec.phi_s d + d.H_ges * Spec.theta_es d + d.phi_sys_conv * 0 + d.phi_sys_rad * Spec.f_rs d = to_surface d := by
    simp only [to_surface, Spec.phi_sys_rad_s]; grind
  have em : Spec.phi_mq d + d.phi_slow + Spec.H_gemq d * Spec.theta_em d + d.phi_sys_conv * 0 + d.phi_sys_rad * Spec.f_rm d
      = to_mass d := by
    simp only [to_mass, Spec.phi_sys_rad_mq]; grind
  rw [ea, es, em] at sum
  rw [n, temps_eq_solution, ← (nodes_iff h1 h2 h3).1 sum]
  rfl

/-- A room with the conditions of `Physical` is in the domain of the specification. -/
theorem physical_domain (h : Spec.Physical d) : Spec.Domain d := by
  obtain ⟨G, M, C, W⟩ := positive d h
  have u1 : 0 ≤ Spec.U1 d := div_nonneg (Rat.mul_nonneg (by grind) h.air) (by have := h.air; grind)
  have u2 : 0 ≤ Spec.U2 d := by have := h.glass; simp only [Spec.U2]; grind
  have u3 : 0 ≤ Spec.U3 d := div_nonneg (Rat.mul_nonneg (by grind) u2) (by grind)
  exact { h with
    capacity := by have := h.capacity; grind
    walls := by have := h.walls_below; grind
    surface_solution := by grind
    mass_solution := by grind }

/-! ## The results -/

/-- **(a) The closed formulas of the specification solve its balances, and nothing else does.** -/
theorem spec_solves_balances (h : Spec.Domain d) (t : Temps) : Spec.Balances d t ↔ t = Spec.temps d := by
  obtain ⟨h1, h2, h3⟩ := h.solvable
  rw [balances_iff_nodes, temps_eq_solution]
  exact nodes_iff h1 h2 h3

/-- **(a) What the engine returns solves the balances of the specification.** The engine does not return the mean
temperature of the mass, so this says: with the mean that belongs to its end value. -/
theorem engine_solves_balances {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) :
    let e := (Engine.balance d r).with_power d.phi_sys_conv d.phi_sys_rad
    Spec.Balances d { i_mean := e.i_mean, s_mean := e.s_mean, mq_mean := (d.theta_mq_previous + e.mq_end) / 2
                      i_end := e.i_end, s_end := e.s_end, mq_end := e.mq_end } := by
  intro e
  have he : e = shown (Spec.temps d) := engine_eq_spec d h hr
  rw [spec_solves_balances d h, he]
  rfl

/-- **(b) Whatever solves the balances is what the engine returns.** -/
theorem engine_is_the_only_solution {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r)
    {t : Temps} (ht : Spec.Balances d t) :
    (Engine.balance d r).with_power d.phi_sys_conv d.phi_sys_rad = shown t := by
  rw [(spec_solves_balances d h t).1 ht]
  exact engine_eq_spec d h hr

/-- The radiant and the operative temperatures are those of Eqs. 369 to 371 too. -/
theorem engine_radiant_and_operative {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) :
    let e := (Engine.balance d r).with_power d.phi_sys_conv d.phi_sys_rad
    let t := Spec.temps d
    e.rm_mean = Spec.theta_rm t.s_mean t.i_mean ∧ e.rm_end = Spec.theta_rm t.s_end t.i_end ∧
    e.op_mean = Spec.theta_op t.s_mean t.i_mean ∧ e.op_end = Spec.theta_op t.s_end t.i_end := by
  intro e t
  have he : e = shown t := engine_eq_spec d h hr
  rw [he]
  refine ⟨rfl, rfl, ?_, ?_⟩ <;>
    simp only [Engine.Temperatures.op_mean, Engine.Temperatures.op_end, Engine.Temperatures.rm_mean,
      Engine.Temperatures.rm_end, Spec.theta_op, Spec.theta_rm, shown, Engine.P_TRM, Spec.p_trm, Engine.H_CI, Engine.H_RS,
      Spec.h_ci, Spec.h_rs] <;> grind

/-- The engine does not refuse an ordinary room. -/
theorem engine_accepts (h : Spec.Physical d) : ∃ r, Engine.room d = some r := by
  have h1 : ¬ d.A_baies ≥ 9 / 2 * d.A_gr := Rat.not_le.2 h.other_surface
  have h2 : ¬ d.H_TH_kpt ≥ Engine.H_IS * (d.A_mq_surf * d.A_gr) := Rat.not_le.2 h.walls_below
  simp only [Engine.room, Engine.Room.new, h1, h2, ite_false]
  exact ⟨_, rfl⟩

/-- **(c) No division by zero.** Every divisor in `Room::new`, `hour_balance` and `P_TRM`, in the order of the text.
`a_baies` and `h_th_kpt` divide only where the text has tested that they are not 0. -/
theorem no_division_by_zero {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) :
    -- Room::new
    Engine.H_CI ≠ 0 ∧ Engine.H_IS ≠ 0 ∧ 1 / Engine.H_CI - 1 / Engine.H_IS ≠ 0 ∧ (18 / 5 : Rat) ≠ 0 ∧
    r.h_gmqs - r.h_th_kpt ≠ 0 ∧ r.a_tparois ≠ 0 ∧ r.a_tparois - r.a_baies ≠ 0 ∧ Engine.H_RS ≠ 0 ∧
    -- hour_balance
    (let sum_air := r.h_gis + d.H_gei
     let u2 := r.h_gis * d.H_gei / sum_air + d.H_ges
     let sum_s := r.h_gmqs + u2
     (r.a_baies ≠ 0 → r.a_baies * Engine.H_IS ≠ 0) ∧ sum_air ≠ 0 ∧ sum_s ≠ 0 ∧
     r.rate + 1 / 2 * (r.h_gmqs * u2 / sum_s + r.h_gemq) ≠ 0 ∧ Engine.H_IS * r.a_tparois ≠ 0) := by
  obtain ⟨h1, h2, h3⟩ := h.solvable
  obtain ⟨b1, b2, rfl⟩ := room_eq d hr
  have a : 0 < Spec.A_tparois d := by have := h.floor; simp only [Spec.A_tparois]; grind
  simp only [Engine.H_IS, Engine.H_CI, Engine.H_RS]
  refine ⟨by grind, by grind, by grind, by grind, by grind, by grind, by grind, by grind, by grind, h1, h2, h3, by grind⟩

/-- **(d) Heat in = heat stored + heat lost**, in Wh over the hour, with the chosen options of the readings. All the heat of the
sun, the people, the lamps and the emitters is in the mass, or left with the air, through the windows or through the walls.
The last loss is the radiant heat that lands on the windows and goes out at once. -/
theorem energy (h : Spec.Domain d) (sun : d.light_wall_sun = .AfterAir) (net : d.emitter_surface = .NetOfWindows)
    {t : Temps} (ht : Spec.Balances d t) :
    d.F_s1 + d.F_s3 + d.conv_gains + d.radiant_gains + d.phi_sys_conv + d.phi_sys_rad + d.phi_slow
    = Spec.capacity_rate d * (t.mq_end - d.theta_mq_previous)
      + d.H_gei * (t.i_mean - d.theta_ei_eq)
      + d.H_ges * (t.s_mean - Spec.theta_es d)
      + Spec.H_gemq d * (t.mq_mean - Spec.theta_em d)
      + d.H_ges * (d.radiant_gains + d.phi_sys_rad) / (Spec.h_is * Spec.A_tparois d) := by
  have a : 0 < Spec.A_tparois d := by have := h.floor; simp only [Spec.A_tparois]; grind
  have b : Spec.A_tparois d - d.A_baies ≠ 0 := by have := h.other_surface; grind
  -- every gain arrives once
  have shares : Spec.f_rld d + Spec.f_rmd d = 1 := by simp only [Spec.f_rld, Spec.f_rmd]; grind
  have gains : Spec.phi_i d + Spec.phi_l d + Spec.phi_la d + Spec.phi_mq d
      = d.F_s1 + d.F_s3 + d.conv_gains + d.radiant_gains := by
    simp only [Spec.phi_i, Spec.phi_l, Spec.phi_la, Spec.phi_la_sun, sun, Spec.phi_mq, Spec.f_rla, Spec.f_sa]
    grind
  have glass : Spec.phi_s_windows d = Spec.phi_l d - d.H_ges * d.radiant_gains / (Spec.h_is * Spec.A_tparois d) := by
    simp only [Spec.phi_s_windows, Spec.phi_l, Spec.f_rl_baies, Spec.h_is, Spec.h_ci, Spec.h_rs]
    have := h.no_window
    split <;> grind
  have emitters : Spec.phi_sys_rad_s d + Spec.phi_sys_rad_mq d
      = d.phi_sys_rad - d.H_ges * d.phi_sys_rad / (Spec.h_is * Spec.A_tparois d) := by
    simp only [Spec.phi_sys_rad_s, Spec.phi_sys_rad_mq, Spec.f_rs, net, Spec.h_is, Spec.h_ci, Spec.h_rs]
    grind
  have h2 := ht.air
  have h3 := ht.surface
  have h4 := ht.mass
  simp only [Spec.phi_s] at h3
  grind

/-- The windows and the heavy surface leave room for the radiant heat of the emitters: their share for the surface point
is not negative. True when heavy surface and windows fit in the room and the windows conduct at most 9.1 W/(m²·K). -/
def Spec.Roomy : Prop := Spec.H_gmqs d + d.H_ges ≤ Spec.h_is * Spec.A_tparois d

/-- What 1 W from a source changes. No temperature falls; the air and the surface point get warmer. -/
theorem answer_rises (h : Spec.Physical d) (roomy : Spec.Roomy d) {a σ μ : Rat} (ha : 0 ≤ a) (hσ : 0 ≤ σ) (hμ : 0 ≤ μ) :
    let e := shown (solution (Spec.H_gis d) (Spec.H_gmqs d) d.H_gei d.H_ges (Spec.H_gemq d) (Spec.capacity_rate d) 0 a σ μ)
    0 ≤ e.i_mean ∧ 0 ≤ e.s_mean ∧ 0 ≤ e.i_end ∧ 0 ≤ e.s_end ∧ 0 ≤ e.mq_end ∧ 0 ≤ e.rm_mean ∧ 0 ≤ e.rm_end ∧
    (0 < a ∨ 0 < μ → 0 < e.i_mean) := by
  obtain ⟨hG, hM, hC, hW⟩ := positive d h
  have hgei := h.air
  have hges := h.glass
  -- The convection of the light walls carries at least what the mass and the windows take.
  have key : Spec.h_ci * (Spec.H_gmqs d + d.H_ges) ≤ Spec.h_rs * Spec.H_gis d := by
    simp only [Spec.Roomy, Spec.h_is] at roomy
    simp only [Spec.H_gis, Spec.h_is, Spec.h_ci, Spec.h_rs] at *
    grind
  revert key
  generalize Spec.H_gis d = G at *
  generalize Spec.H_gmqs d = M at *
  generalize Spec.H_gemq d = W at *
  generalize Spec.capacity_rate d = C at *
  generalize d.H_gei = gei at *
  generalize d.H_ges = ges at *
  intro key
  have A : 0 < G + gei := by grind
  have u1 : 0 ≤ G * gei / (G + gei) := div_nonneg (Rat.mul_nonneg (by grind) hgei) (by grind)
  have S : 0 < M + (G * gei / (G + gei) + ges) := by grind
  have share : 0 < M / (M + (G * gei / (G + gei) + ges)) := div_pos hM S
  have ts : 0 < G / (G + gei) := div_pos hG A
  have u3 : 0 ≤ M * (G * gei / (G + gei) + ges) / (M + (G * gei / (G + gei) + ges)) :=
    div_nonneg (Rat.mul_nonneg (by grind) (by grind)) (by grind)
  have D : 0 < C + 1 / 2 * (M * (G * gei / (G + gei) + ges) / (M + (G * gei / (G + gei) + ges)) + W) := by grind
  have src : 0 ≤ σ + G / (G + gei) * a := by have := Rat.mul_nonneg (Rat.le_of_lt ts) ha; grind
  -- the radiant temperature of a point, given that of the mass
  have rm : ∀ s, 0 ≤ s → G / (G + gei) * a ≤ s * (M + (G * gei / (G + gei) + ges)) →
      0 ≤ Engine.P_TRM * s + (1 - Engine.P_TRM) * ((G * s + a) / (G + gei)) := by
    intro s hs hb
    have b1 : G * a ≤ s * ((M + ges) * (G + gei) + G * gei) := by
      have e1 : (G / (G + gei) * a) * (G + gei) = G * a := by grind
      have e2 : s * (M + (G * gei / (G + gei) + ges)) * (G + gei) = s * ((M + ges) * (G + gei) + G * gei) := by grind
      have := Rat.mul_le_mul_of_nonneg_right hb (Rat.le_of_lt A)
      rw [e1, e2] at this
      exact this
    have b2 : 0 ≤ (s * (G + gei)) * (Spec.h_rs * G - Spec.h_ci * (M + ges)) :=
      Rat.mul_nonneg (Rat.mul_nonneg hs (by grind)) (by grind)
    have b3 : 0 ≤ G * (s * (Spec.h_rs * G + (Spec.h_ci + Spec.h_rs) * gei) - Spec.h_ci * a) := by
      simp only [Spec.h_ci, Spec.h_rs] at *
      grind
    have b4 : 0 ≤ s * (Spec.h_rs * G + (Spec.h_ci + Spec.h_rs) * gei) - Spec.h_ci * a := by
      have := div_nonneg b3 (Rat.le_of_lt hG)
      grind
    have e : Engine.P_TRM * s + (1 - Engine.P_TRM) * ((G * s + a) / (G + gei))
        = (s * (Spec.h_rs * G + (Spec.h_ci + Spec.h_rs) * gei) - Spec.h_ci * a) / (Spec.h_rs * (G + gei)) := by
      simp only [Engine.P_TRM, Engine.H_CI, Engine.H_RS, Spec.h_ci, Spec.h_rs]
      grind
    rw [e]
    exact div_nonneg b4 (by simp only [Spec.h_rs]; grind)
  -- the surface point, given the mass
  have sf : ∀ mq, 0 ≤ mq → 0 ≤ (M * mq + (σ + G / (G + gei) * a)) / (M + (G * gei / (G + gei) + ges)) ∧
      G / (G + gei) * a ≤ (M * mq + (σ + G / (G + gei) * a)) / (M + (G * gei / (G + gei) + ges)) * (M + (G * gei / (G + gei) + ges)) := by
    intro mq h
    have p := Rat.mul_nonneg (Rat.le_of_lt hM) h
    refine ⟨div_nonneg (by grind) (Rat.le_of_lt S), ?_⟩
    rw [Rat.div_mul_cancel (by grind)]
    grind
  have air : ∀ s, 0 ≤ s → 0 ≤ (G * s + a) / (G + gei) := by
    intro s h
    have := Rat.mul_nonneg (Rat.le_of_lt hG) h
    exact div_nonneg (by grind) (Rat.le_of_lt A)
  have air_warm : ∀ s, 0 ≤ s → (0 < a ∨ 0 < s) → 0 < (G * s + a) / (G + gei) := by
    intro s h w
    have := Rat.mul_nonneg (Rat.le_of_lt hG) h
    refine div_pos ?_ A
    rcases w with w | w
    · grind
    · have := Rat.mul_pos hG w
      grind
  have sf_warm : ∀ mq, 0 < mq → 0 < (M * mq + (σ + G / (G + gei) * a)) / (M + (G * gei / (G + gei) + ges)) := by
    intro mq h
    have := Rat.mul_pos hM h
    exact div_pos (by grind) S
  have top := Rat.mul_nonneg (Rat.le_of_lt share) src
  -- the mass at the end of the hour, and half of it as the mean
  have me : ∀ k, 0 ≤ (0 * k + μ + M / (M + (G * gei / (G + gei) + ges)) * (σ + G / (G + gei) * a))
      / (C + 1 / 2 * (M * (G * gei / (G + gei) + ges) / (M + (G * gei / (G + gei) + ges)) + W)) := by
    intro k
    exact div_nonneg (by grind) (Rat.le_of_lt D)
  have me_warm : 0 < μ → ∀ k, 0 < (0 * k + μ + M / (M + (G * gei / (G + gei) + ges)) * (σ + G / (G + gei) * a))
      / (C + 1 / 2 * (M * (G * gei / (G + gei) + ges) / (M + (G * gei / (G + gei) + ges)) + W)) := by
    intro h k
    exact div_pos (by grind) D
  have half : ∀ x : Rat, 0 ≤ x → 0 ≤ (0 + x) / 2 := by intro x h; grind
  have half_warm : ∀ x : Rat, 0 < x → 0 < (0 + x) / 2 := by intro x h; grind
  obtain ⟨s1, s2⟩ := sf _ (me _)
  obtain ⟨s3, s4⟩ := sf _ (half _ (me _))
  exact ⟨air _ s3, s3, air _ s1, s1, me _, rm _ s3 s4, rm _ s1 s2, fun source =>
    air_warm _ s3 (source.imp id fun h => sf_warm _ (half_warm _ (me_warm h _)))⟩

/-- `answer` in `need`: what the thermostat sees, a mean of the air (share `p_sd`) and the radiant temperature. -/
def sees (p_sd : Rat) (t : Engine.Temperatures) : Rat := p_sd * t.i_mean + (1 - p_sd) * t.rm_mean

theorem f_rs_nonneg (h : Spec.Physical d) (net : d.emitter_surface = .NetOfWindows) (roomy : Spec.Roomy d) :
    0 ≤ Spec.f_rs d ∧ 0 < Spec.f_rm d := by
  have a : 0 < Spec.A_tparois d := by have := h.floor; simp only [Spec.A_tparois]; grind
  constructor
  · have e : Spec.f_rs d = (Spec.h_is * Spec.A_tparois d - (Spec.H_gmqs d + d.H_ges)) / (Spec.h_is * Spec.A_tparois d) := by
      simp only [Spec.f_rs, net, Spec.f_rm, Spec.H_gmqs, Spec.h_is, Spec.h_ci, Spec.h_rs]
      grind
    rw [e]
    simp only [Spec.Roomy] at roomy
    exact div_nonneg (by grind) (by simp only [Spec.h_is, Spec.h_ci, Spec.h_rs]; grind)
  · exact div_pos (Rat.mul_pos h.heavy h.floor) a

/-- **(d) More heating never gives a lower temperature**, of the air, the surfaces or the mass, nor a lower radiant or
operative temperature. `conv` and `rad` are the powers before, `more_conv` and `more_rad` what is added. -/
theorem more_heating_never_colder {r : Engine.Room} (h : Spec.Physical d) (roomy : Spec.Roomy d)
    (net : d.emitter_surface = .NetOfWindows) (hr : Engine.room d = some r)
    (conv rad : Rat) {more_conv more_rad : Rat} (hc : 0 ≤ more_conv) (hd : 0 ≤ more_rad) :
    let before := (Engine.balance d r).with_power conv rad
    let after := (Engine.balance d r).with_power (conv + more_conv) (rad + more_rad)
    before.i_mean ≤ after.i_mean ∧ before.s_mean ≤ after.s_mean ∧ before.i_end ≤ after.i_end ∧
    before.s_end ≤ after.s_end ∧ before.mq_end ≤ after.mq_end ∧ before.rm_mean ≤ after.rm_mean ∧
    before.rm_end ≤ after.rm_end ∧ before.op_mean ≤ after.op_mean ∧ before.op_end ≤ after.op_end := by
  have a : Spec.A_tparois d ≠ 0 := by have := h.floor; simp only [Spec.A_tparois]; grind
  obtain ⟨f1, f2⟩ := f_rs_nonneg d h net roomy
  obtain ⟨c1, c2, c3, c4, c5, c6, c7, _⟩ := answer_rises d h roomy (a := 1) (σ := 0) (μ := 0) (by grind) (by grind) (by grind)
  obtain ⟨d1, d2, d3, d4, d5, d6, d7, _⟩ := answer_rises d h roomy (a := 0) (by grind) f1 (Rat.le_of_lt f2)
  rw [balance_eq d hr h.heat_of_windows a]
  revert c1 c2 c3 c4 c5 c6 c7 d1 d2 d3 d4 d5 d6 d7
  generalize shown (solution _ _ _ _ _ _ 0 1 0 0) = C
  generalize shown (solution _ _ _ _ _ _ 0 0 _ _) = R
  generalize shown _ = F
  intro c1 c2 c3 c4 c5 c6 c7 d1 d2 d3 d4 d5 d6 d7
  have add : ∀ {f x y : Rat}, 0 ≤ x → 0 ≤ y →
      f + conv * x + rad * y ≤ f + (conv + more_conv) * x + (rad + more_rad) * y := by
    intro f x y hx hy
    have := Rat.mul_nonneg hc hx
    have := Rat.mul_nonneg hd hy
    grind
  have g1 := add (f := F.i_mean) c1 d1
  have g2 := add (f := F.rm_mean) c6 d6
  have g3 := add (f := F.i_end) c3 d3
  have g4 := add (f := F.rm_end) c7 d7
  simp only [Engine.Temperatures.rm_mean, Engine.Temperatures.rm_end] at g2 g4
  simp only [Engine.HourBalance.with_power, Engine.Temperatures.op_mean, Engine.Temperatures.op_end,
    Engine.Temperatures.rm_mean, Engine.Temperatures.rm_end]
  exact ⟨g1, add c2 d2, g3, add c4 d4, add c5 d5, by grind, by grind, by grind, by grind⟩

/-- **(d) The heating need divides by a positive number**: `per_watt` in `need`, what 1 W changes at the thermostat. `p_em` is
the share of the power that goes to the air. The Bbio has 0.5 for both shares. -/
theorem per_watt_positive {r : Engine.Room} (h : Spec.Physical d) (roomy : Spec.Roomy d)
    (net : d.emitter_surface = .NetOfWindows) (hr : Engine.room d = some r)
    {p_em p_sd : Rat} (e0 : 0 ≤ p_em) (e1 : p_em ≤ 1) (s0 : 0 < p_sd) (s1 : p_sd ≤ 1) :
    0 < p_em * sees p_sd (Engine.balance d r).conv + (1 - p_em) * sees p_sd (Engine.balance d r).rad := by
  have a : Spec.A_tparois d ≠ 0 := by have := h.floor; simp only [Spec.A_tparois]; grind
  obtain ⟨f1, f2⟩ := f_rs_nonneg d h net roomy
  obtain ⟨_, _, _, _, _, c6, _, c8⟩ := answer_rises d h roomy (a := 1) (σ := 0) (μ := 0) (by grind) (by grind) (by grind)
  obtain ⟨_, _, _, _, _, d6, _, d8⟩ := answer_rises d h roomy (a := 0) (by grind) f1 (Rat.le_of_lt f2)
  have positive : ∀ t : Engine.Temperatures, 0 < t.i_mean → 0 ≤ t.rm_mean → 0 < sees p_sd t := by
    intro t h1 h2
    have := Rat.mul_pos s0 h1
    have := Rat.mul_nonneg (show 0 ≤ 1 - p_sd by grind) h2
    simp only [sees]
    grind
  have x := positive _ (c8 (Or.inl (by grind))) c6
  have y := positive _ (d8 (Or.inr f2)) d6
  rw [balance_eq d hr h.heat_of_windows a]
  dsimp only
  rcases Rat.le_iff_lt_or_eq.1 e0 with p | p
  · have := Rat.mul_pos p x
    have := Rat.mul_nonneg (show 0 ≤ 1 - p_em by grind) (Rat.le_of_lt y)
    grind
  · subst p
    grind

/-! ### The need for heat and cold -/

/-- What 1 W from an emitter changes at its thermostat: `per_watt` in `need`. -/
def perWatt (b : Engine.HourBalance) (e : Spec.EmitterData) : Rat :=
  e.P_em_eq * sees e.P_sd_eq b.conv + (1 - e.P_em_eq) * sees e.P_sd_eq b.rad

/-- What the thermostat sees if an emitter gives `p` W, a negative number for cold. -/
def thermostat (b : Engine.HourBalance) (e : Spec.EmitterData) (p : Rat) : Rat :=
  sees e.P_sd_eq (b.with_power (e.P_em_eq * p) ((1 - e.P_em_eq) * p))

theorem thermostat_line (b : Engine.HourBalance) (e : Spec.EmitterData) (p : Rat) :
    thermostat b e p = sees e.P_sd_eq b.free + p * perWatt b e := by
  simp only [thermostat, perWatt, sees, Engine.HourBalance.with_power, Engine.Temperatures.rm_mean]
  grind

theorem reaches {s w set p : Rat} (hw : 0 < w) : (set ≤ s + p * w ↔ (set - s) / w ≤ p) ∧ (s + p * w ≤ set ↔ p ≤ (set - s) / w) := by
  have e : (set - s) / w * w = set - s := Rat.div_mul_cancel (by grind)
  constructor <;> constructor <;> intro h
  · exact Rat.le_of_mul_le_mul_right (by grind) hw
  · have := Rat.mul_le_mul_of_nonneg_right h (Rat.le_of_lt hw); grind
  · exact Rat.le_of_mul_le_mul_right (by grind) hw
  · have := Rat.mul_le_mul_of_nonneg_right h (Rat.le_of_lt hw); grind

/-- The power that brings the thermostat of an emitter to a setpoint. -/
def toReach (b : Engine.HourBalance) (e : Spec.EmitterData) (set : Rat) : Rat := (set - sees e.P_sd_eq b.free) / perWatt b e

/-- `need` in cases: heating first, then cooling, otherwise nothing. -/
theorem need_heating {b : Engine.HourBalance} {n : Spec.NeedData} {x y : Rat} (w : 0 < perWatt b n.ch)
    (cold : sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n) :
    let phi := toReach b n.ch (Spec.theta_i_eq_ch n)
    0 < phi ∧ Engine.needOf b n x y = {
      ch_brut := phi, fr_brut := 0,
      q_sys_ch := if n.Aut_ch_pro then phi * n.ch.asked else 0, q_sys_fr := 0,
      conv := if n.Aut_ch_pro then n.ch.P_em_eq * phi else 0, rad := if n.Aut_ch_pro then (1 - n.ch.P_em_eq) * phi else 0,
      delta_op := if n.Aut_ch_pro then n.ch.delta_vt_eq + n.ch.delta_vs_eq else 0 } := by
  intro phi
  have p : 0 < phi := div_pos (by grind) w
  refine ⟨p, ?_⟩
  have c : decide (n.ch.P_sd_eq * b.free.i_mean + (1 - n.ch.P_sd_eq) * b.free.rm_mean
      < n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq) = true := decide_eq_true cold
  have e : (n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq
      - (n.ch.P_sd_eq * b.free.i_mean + (1 - n.ch.P_sd_eq) * b.free.rm_mean))
      / (n.ch.P_em_eq * (n.ch.P_sd_eq * b.conv.i_mean + (1 - n.ch.P_sd_eq) * b.conv.rm_mean)
        + (1 - n.ch.P_em_eq) * (n.ch.P_sd_eq * b.rad.i_mean + (1 - n.ch.P_sd_eq) * b.rad.rm_mean)) = phi := rfl
  have m1 : max phi 0 = phi := by grind
  have m2 : min phi 0 = 0 := by grind
  simp [Engine.needOf, Engine.need, Engine.emitter, c, e, m1, m2, p]
  cases n.Aut_ch_pro <;> simp

theorem need_cooling {b : Engine.HourBalance} {n : Spec.NeedData} {x y : Rat} (w : 0 < perWatt b n.fr)
    (warm : ¬ sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n) (hot : sees n.fr.P_sd_eq b.free > Spec.theta_i_eq_fr n) :
    let phi := if n.i_clim then toReach b n.fr (Spec.theta_i_eq_fr n) else 0
    toReach b n.fr (Spec.theta_i_eq_fr n) < 0 ∧ Engine.needOf b n x y = {
      ch_brut := 0, fr_brut := phi, q_sys_ch := 0,
      q_sys_fr := if n.Aut_fr_pro then phi * n.fr.asked else 0,
      conv := if n.Aut_fr_pro then n.fr.P_em_eq * phi else 0, rad := if n.Aut_fr_pro then (1 - n.fr.P_em_eq) * phi else 0,
      delta_op := if n.Aut_fr_pro ∧ n.i_clim then n.fr.delta_vs_eq + n.fr.delta_vt_eq else 0 } := by
  dsimp only
  have p : toReach b n.fr (Spec.theta_i_eq_fr n) < 0 := by
    have : 0 < (sees n.fr.P_sd_eq b.free - Spec.theta_i_eq_fr n) / perWatt b n.fr := div_pos (by grind) w
    simp only [toReach]
    grind
  refine ⟨p, ?_⟩
  have c : decide (n.ch.P_sd_eq * b.free.i_mean + (1 - n.ch.P_sd_eq) * b.free.rm_mean
      < n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq) = false := decide_eq_false warm
  have c' : decide (n.theta_iifr + n.fr.delta_vs_eq + n.fr.delta_vt_eq
      < n.fr.P_sd_eq * b.free.i_mean + (1 - n.fr.P_sd_eq) * b.free.rm_mean) = true := decide_eq_true hot
  have e : (n.theta_iifr + n.fr.delta_vs_eq + n.fr.delta_vt_eq
      - (n.fr.P_sd_eq * b.free.i_mean + (1 - n.fr.P_sd_eq) * b.free.rm_mean))
      / (n.fr.P_em_eq * (n.fr.P_sd_eq * b.conv.i_mean + (1 - n.fr.P_sd_eq) * b.conv.rm_mean)
        + (1 - n.fr.P_em_eq) * (n.fr.P_sd_eq * b.rad.i_mean + (1 - n.fr.P_sd_eq) * b.rad.rm_mean))
      = toReach b n.fr (Spec.theta_i_eq_fr n) := rfl
  revert p e
  generalize toReach b n.fr (Spec.theta_i_eq_fr n) = q at *
  intro p e
  have m1 : max q 0 = 0 := by grind
  have m2 : min q 0 = q := by grind
  have m3 : ¬ 0 < q := by grind
  have m4 : max (0 : Rat) 0 = 0 := by grind
  have m5 : min (0 : Rat) 0 = 0 := by grind
  cases h : n.i_clim <;> cases h' : n.Aut_fr_pro <;>
    simp [Engine.needOf, Engine.need, Engine.emitter, c, c', e, h, h', m1, m2, m3, m4, m5, p]

theorem need_nothing {b : Engine.HourBalance} {n : Spec.NeedData} {x y : Rat}
    (warm : ¬ sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n) (mild : ¬ sees n.fr.P_sd_eq b.free > Spec.theta_i_eq_fr n) :
    Engine.needOf b n x y = {} := by
  have c : decide (n.ch.P_sd_eq * b.free.i_mean + (1 - n.ch.P_sd_eq) * b.free.rm_mean
      < n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq) = false := decide_eq_false warm
  have c' : decide (n.theta_iifr + n.fr.delta_vs_eq + n.fr.delta_vt_eq
      < n.fr.P_sd_eq * b.free.i_mean + (1 - n.fr.P_sd_eq) * b.free.rm_mean) = false := decide_eq_false mild
  simp [Engine.needOf, Engine.need, Engine.emitter, c, c']

/-- **The need for heat is the smallest power, zero or more, with which the thermostat is at its setpoint or above.** -/
theorem heating_need_is_smallest (b : Engine.HourBalance) (n : Spec.NeedData) (x y : Rat)
    (wh : 0 < perWatt b n.ch) (wc : 0 < perWatt b n.fr) :
    let need := (Engine.needOf b n x y).ch_brut
    0 ≤ need ∧ Spec.theta_i_eq_ch n ≤ thermostat b n.ch need ∧
    ∀ p, 0 ≤ p → Spec.theta_i_eq_ch n ≤ thermostat b n.ch p → need ≤ p := by
  by_cases c : sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n
  · obtain ⟨p, e⟩ := need_heating (x := x) (y := y) wh c
    simp only [e, thermostat_line]
    exact ⟨Rat.le_of_lt p, (reaches wh).1.2 Rat.le_refl, fun _ _ h => (reaches wh).1.1 h⟩
  · have z : (Engine.needOf b n x y).ch_brut = 0 := by
      by_cases h : sees n.fr.P_sd_eq b.free > Spec.theta_i_eq_fr n
      · rw [(need_cooling wc c h).2]
      · rw [need_nothing c h]
    simp only [z, thermostat_line]
    refine ⟨Rat.le_refl, by grind, fun _ h _ => h⟩

/-- **It is zero exactly when the room is warm enough without heating**, and otherwise it reaches the setpoint exactly. -/
theorem heating_need_zero_iff (b : Engine.HourBalance) (n : Spec.NeedData) (x y : Rat)
    (wh : 0 < perWatt b n.ch) (wc : 0 < perWatt b n.fr) :
    let need := (Engine.needOf b n x y).ch_brut
    (need = 0 ↔ Spec.theta_i_eq_ch n ≤ thermostat b n.ch 0) ∧ (need ≠ 0 → thermostat b n.ch need = Spec.theta_i_eq_ch n) := by
  intro need
  obtain ⟨h1, h2, h3⟩ := heating_need_is_smallest b n x y wh wc
  refine ⟨⟨fun h => h ▸ h2, fun h => ?_⟩, fun h => ?_⟩
  · have := h3 0 Rat.le_refl h; grind
  · by_cases c : sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n
    · have e : need = toReach b n.ch (Spec.theta_i_eq_ch n) := by simp only [need]; rw [(need_heating wh c).2]
      rw [e, thermostat_line, toReach, Rat.div_mul_cancel (by grind)]
      grind
    · exact absurd (by have := h3 0 Rat.le_refl (by rw [thermostat_line]; grind); grind) h

/-- **The same for cold**, with negative numbers, in a room with cooling that does not call for heat: the need is the power
nearest to zero with which the thermostat is at its setpoint or below. In every other room it is zero. -/
theorem cooling_need_is_smallest (b : Engine.HourBalance) (n : Spec.NeedData) (x y : Rat)
    (wh : 0 < perWatt b n.ch) (wc : 0 < perWatt b n.fr) :
    let need := (Engine.needOf b n x y).fr_brut
    need ≤ 0 ∧
    (n.i_clim = true → Spec.theta_i_eq_ch n ≤ thermostat b n.ch 0 →
      thermostat b n.fr need ≤ Spec.theta_i_eq_fr n ∧ (∀ p, p ≤ 0 → thermostat b n.fr p ≤ Spec.theta_i_eq_fr n → p ≤ need) ∧
      (need = 0 ↔ thermostat b n.fr 0 ≤ Spec.theta_i_eq_fr n)) ∧
    (n.i_clim = false ∨ thermostat b n.ch 0 < Spec.theta_i_eq_ch n → need = 0) := by
  have t : ∀ e, thermostat b e 0 = sees e.P_sd_eq b.free := by intro e; rw [thermostat_line]; grind
  simp only [t]
  by_cases c : sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n
  · rw [(need_heating wh c).2]
    refine ⟨Rat.le_refl, fun _ h => by grind, fun _ => rfl⟩
  · by_cases h : sees n.fr.P_sd_eq b.free > Spec.theta_i_eq_fr n
    · obtain ⟨p, e⟩ := need_cooling (x := x) (y := y) wc c h
      rw [e]
      cases k : n.i_clim
      · simp
      · simp only [ite_true, thermostat_line]
        refine ⟨Rat.le_of_lt p, fun _ _ => ⟨(reaches wc).2.2 Rat.le_refl, fun _ _ h => (reaches wc).2.1 h, by grind⟩, by grind⟩
    · rw [need_nothing c h]
      simp only [thermostat_line]
      refine ⟨Rat.le_refl, fun _ _ => ⟨by grind, fun _ h _ => h, by grind⟩, fun _ => trivial⟩

/-- What the emitters give is the need in a permitted hour and nothing in another one. Heat and cold never come together. -/
theorem given_power (b : Engine.HourBalance) (n : Spec.NeedData) (x y : Rat)
    (wh : 0 < perWatt b n.ch) (wc : 0 < perWatt b n.fr) :
    let need := Engine.needOf b n x y
    need.conv + need.rad = (if n.Aut_ch_pro then need.ch_brut else 0) + (if n.Aut_fr_pro then need.fr_brut else 0) ∧
    (need.ch_brut = 0 ∨ need.fr_brut = 0) := by
  by_cases c : sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n
  · rw [(need_heating wh c).2]
    cases n.Aut_ch_pro <;> cases n.Aut_fr_pro <;> simp <;> grind
  · by_cases h : sees n.fr.P_sd_eq b.free > Spec.theta_i_eq_fr n
    · rw [(need_cooling wc c h).2]
      cases n.Aut_ch_pro <;> cases n.Aut_fr_pro <;> simp <;> grind
    · rw [need_nothing c h]
      cases n.Aut_ch_pro <;> cases n.Aut_fr_pro <;> simp <;> grind

theorem run_eq {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) (conv rad : Rat) :
    shown (Spec.run d conv rad) = (Engine.balance d r).with_power conv rad :=
  (engine_eq_spec { d with phi_sys_conv := conv, phi_sys_rad := rad } { h with } hr).symm

/-- The line through the trial runs, Eqs. 804 to 807, is the division in `need`. -/
theorem line_eq {E s w set : Rat} (hE : E ≠ 0) (hw : w ≠ 0) :
    -E / (s + E * w - s) * s + E / (s + E * w - s) * set = (set - s) / w := by grind

/-- **The need of the engine is that of the specification**, with all that it hands on. The conditions are those of the
specification: the trial power warms what each thermostat senses. -/
theorem need_eq_spec {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) (n : Spec.NeedData) (x y : Rat)
    (wh : 0 < perWatt (Engine.balance d r) n.ch) (wc : 0 < perWatt (Engine.balance d r) n.fr) :
    Engine.needOf (Engine.balance d r) n x y =
      { ch_brut := Spec.phi_crois_ch d n, fr_brut := Spec.phi_crois_fr d n
        q_sys_ch := Spec.Q_sys_ch d n, q_sys_fr := Spec.Q_sys_fr d n
        conv := Spec.phi_conv d n, rad := Spec.phi_rad d n, delta_op := Spec.delta_op d n } := by
  have hE : Spec.phi_essai d ≠ 0 := by have := h.floor; simp only [Spec.phi_essai]; grind
  have r0 := run_eq d h hr 0 0
  have r1 := run_eq d h hr (Spec.phi_essai d) 0
  have r2 := run_eq d h hr 0 (Spec.phi_essai d)
  generalize Engine.balance d r = b at *
  -- the temperatures of the three runs, by those of the engine
  have i0 : Spec.theta_i_moy_0_0 d = b.free.i_mean := by
    have := congrArg Engine.Temperatures.i_mean r0
    simp only [shown, Engine.HourBalance.with_power] at this; simp only [Spec.theta_i_moy_0_0]; grind
  have i1 : Spec.theta_i_moy_10_0 d = b.free.i_mean + Spec.phi_essai d * b.conv.i_mean := by
    have := congrArg Engine.Temperatures.i_mean r1
    simp only [shown, Engine.HourBalance.with_power] at this; simp only [Spec.theta_i_moy_10_0]; grind
  have i2 : Spec.theta_i_moy_0_10 d = b.free.i_mean + Spec.phi_essai d * b.rad.i_mean := by
    have := congrArg Engine.Temperatures.i_mean r2
    simp only [shown, Engine.HourBalance.with_power] at this; simp only [Spec.theta_i_moy_0_10]; grind
  have rm : ∀ t : Temps, Spec.theta_rm t.s_mean t.i_mean = (shown t).rm_mean := fun _ => rfl
  have m0 : Spec.theta_rm_moy_0_0 d = b.free.rm_mean := by
    simp only [Spec.theta_rm_moy_0_0, rm, r0, Engine.HourBalance.with_power, Engine.Temperatures.rm_mean]; grind
  have m1 : Spec.theta_rm_moy_10_0 d = b.free.rm_mean + Spec.phi_essai d * b.conv.rm_mean := by
    simp only [Spec.theta_rm_moy_10_0, rm, r1, Engine.HourBalance.with_power, Engine.Temperatures.rm_mean]; grind
  have m2 : Spec.theta_rm_moy_0_10 d = b.free.rm_mean + Spec.phi_essai d * b.rad.rm_mean := by
    simp only [Spec.theta_rm_moy_0_10, rm, r2, Engine.HourBalance.with_power, Engine.Temperatures.rm_mean]; grind
  have sh : Spec.theta_sd_eq_ch d n = sees n.ch.P_sd_eq b.free := by simp only [Spec.theta_sd_eq_ch, i0, m0, sees]
  have sc : Spec.theta_sd_eq_fr d n = sees n.fr.P_sd_eq b.free := by simp only [Spec.theta_sd_eq_fr, i0, m0, sees]
  by_cases c : sees n.ch.P_sd_eq b.free < Spec.theta_i_eq_ch n
  · have so : Spec.sollicite d n = .heating := by simp [Spec.sollicite, sh, c]
    obtain ⟨p, e⟩ := need_heating (x := x) (y := y) wh c
    have phi : Spec.phi_crois d n = toReach b n.ch (Spec.theta_i_eq_ch n) := by
      have s0 : Spec.theta_sd_0 d n = sees n.ch.P_sd_eq b.free := by simp [Spec.theta_sd_0, Spec.P_sd, so, i0, m0, sees]
      have s1 : Spec.theta_sd_10 d n = sees n.ch.P_sd_eq b.free + Spec.phi_essai d * perWatt b n.ch := by
        simp [Spec.theta_sd_10, Spec.theta_i_moy_10, Spec.theta_rm_moy_10, Spec.P_sd, Spec.P_em, so, i1, i2, m1, m2, sees, perWatt]
        grind
      have l : Spec.a_0 d n + Spec.a_1 d n * Spec.theta_ic d n = toReach b n.ch (Spec.theta_i_eq_ch n) := by
        simp only [Spec.a_0, Spec.a_1, s0, s1, Spec.theta_ic, so, ite_true, toReach]
        exact line_eq hE (by grind)
      have m : max (toReach b n.ch (Spec.theta_i_eq_ch n)) 0 = toReach b n.ch (Spec.theta_i_eq_ch n) := by grind
      simp only [Spec.phi_crois, l, m, ite_self]
    rw [e]
    revert p phi
    generalize toReach b n.ch (Spec.theta_i_eq_ch n) = q
    intro p phi
    have a1 : max 0 q = q := by grind
    have a2 : min 0 q = 0 := by grind
    have a3 : max (0 : Rat) 0 = 0 := by grind
    have a4 : min (0 : Rat) 0 = 0 := by grind
    have a5 : q ≠ 0 := by grind
    have a6 : q / q = 1 := by grind
    have a7 : (0 : Rat) / q = 0 := by grind
    cases h' : n.Aut_ch_pro <;>
      simp [Spec.phi_crois_ch, Spec.phi_crois_fr, Spec.Q_sys_ch, Spec.Q_sys_fr, Spec.phi_conv, Spec.phi_rad, Spec.delta_op,
        Spec.id_bch, Spec.id_bfr, Spec.phi_util, Spec.P_em, so, sh, c, phi, h', a1, a2, a3, a4, a5, a6, a7, Rat.mul_comm, Rat.add_zero]
  · by_cases k : sees n.fr.P_sd_eq b.free > Spec.theta_i_eq_fr n
    · have so : Spec.sollicite d n = .cooling := by simp [Spec.sollicite, sh, sc, c, k]
      obtain ⟨p, e⟩ := need_cooling (x := x) (y := y) wc c k
      have l : Spec.a_0 d n + Spec.a_1 d n * Spec.theta_ic d n = toReach b n.fr (Spec.theta_i_eq_fr n) := by
        have s0 : Spec.theta_sd_0 d n = sees n.fr.P_sd_eq b.free := by simp [Spec.theta_sd_0, Spec.P_sd, so, i0, m0, sees]
        have s1 : Spec.theta_sd_10 d n = sees n.fr.P_sd_eq b.free + Spec.phi_essai d * perWatt b n.fr := by
          simp [Spec.theta_sd_10, Spec.theta_i_moy_10, Spec.theta_rm_moy_10, Spec.P_sd, Spec.P_em, so, i1, i2, m1, m2, sees, perWatt]
          grind
        have ic : Spec.theta_ic d n = Spec.theta_i_eq_fr n := by simp [Spec.theta_ic, so]
        simp only [Spec.a_0, Spec.a_1, s0, s1, ic, toReach]
        exact line_eq hE (by grind)
      rw [e]
      revert p l
      generalize toReach b n.fr (Spec.theta_i_eq_fr n) = q
      intro p l
      have a1 : max 0 q = 0 := by grind
      have a2 : min 0 q = q := by grind
      have a3 : max (0 : Rat) 0 = 0 := by grind
      have a4 : min (0 : Rat) 0 = 0 := by grind
      have a5 : q ≠ 0 := by grind
      have a6 : q / q = 1 := by grind
      have a7 : (0 : Rat) / q = 0 := by grind
      have a8 : max q 0 = 0 := by grind
      cases h' : n.Aut_fr_pro <;> cases h'' : n.i_clim <;>
        simp [Spec.phi_crois_ch, Spec.phi_crois_fr, Spec.Q_sys_ch, Spec.Q_sys_fr, Spec.phi_conv, Spec.phi_rad, Spec.delta_op,
          Spec.id_bch, Spec.id_bfr, Spec.phi_util, Spec.P_em, Spec.phi_crois, l, so, sc, k, h', h'', a1, a2, a3, a4, a5, a6, a7, a8,
          Rat.mul_comm, Rat.add_zero, Rat.zero_add]
    · have so : Spec.sollicite d n = .none := by simp [Spec.sollicite, sh, sc, c, k]
      have l : Spec.a_0 d n + Spec.a_1 d n * Spec.theta_ic d n = 0 := by
        have ic : Spec.theta_ic d n = Spec.theta_sd_0 d n := by simp [Spec.theta_ic, so]
        simp only [Spec.a_0, Spec.a_1, ic]
        grind
      have a3 : max (0 : Rat) 0 = 0 := by grind
      have a4 : min (0 : Rat) 0 = 0 := by grind
      rw [need_nothing c k]
      simp [Spec.phi_crois_ch, Spec.phi_crois_fr, Spec.Q_sys_ch, Spec.Q_sys_fr, Spec.phi_conv, Spec.phi_rad, Spec.delta_op,
        Spec.id_bch, Spec.id_bfr, Spec.phi_util, Spec.phi_crois, l, so, a3, a4, Rat.add_zero]

/-! ### The option `start` of the thermostat -/

/-- The line through the trial runs for one emitter, with the temperatures of the engine. -/
theorem trial_line {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) (e : Spec.EmitterData) (set : Rat)
    (w : 0 < perWatt (Engine.balance d r) e) :
    let s0 : Rat := e.P_sd_eq * Spec.theta_i_moy_0_0 d + (1 - e.P_sd_eq) * Spec.theta_rm_moy_0_0 d;
    let s10 : Rat := e.P_sd_eq * (e.P_em_eq * Spec.theta_i_moy_10_0 d + (1 - e.P_em_eq) * Spec.theta_i_moy_0_10 d)
      + (1 - e.P_sd_eq) * (e.P_em_eq * Spec.theta_rm_moy_10_0 d + (1 - e.P_em_eq) * Spec.theta_rm_moy_0_10 d);
    -Spec.phi_essai d / (s10 - s0) * s0 + Spec.phi_essai d / (s10 - s0) * set = toReach (Engine.balance d r) e set := by
  have hE : Spec.phi_essai d ≠ 0 := by have := h.floor; simp only [Spec.phi_essai]; grind
  have r0 := run_eq d h hr 0 0
  have r1 := run_eq d h hr (Spec.phi_essai d) 0
  have r2 := run_eq d h hr 0 (Spec.phi_essai d)
  generalize Engine.balance d r = b at *
  have i0 := congrArg Engine.Temperatures.i_mean r0
  have i1 := congrArg Engine.Temperatures.i_mean r1
  have i2 := congrArg Engine.Temperatures.i_mean r2
  have m0 := congrArg Engine.Temperatures.rm_mean r0
  have m1 := congrArg Engine.Temperatures.rm_mean r1
  have m2 := congrArg Engine.Temperatures.rm_mean r2
  have rm : ∀ t : Temps, (shown t).rm_mean = Spec.theta_rm t.s_mean t.i_mean := fun _ => rfl
  rw [rm] at m0 m1 m2
  simp only [shown, Engine.HourBalance.with_power, Engine.Temperatures.rm_mean] at i0 i1 i2 m0 m1 m2
  intro s0 s10
  have e0 : s0 = sees e.P_sd_eq b.free := by
    simp only [s0, Spec.theta_i_moy_0_0, Spec.theta_rm_moy_0_0, sees, Engine.Temperatures.rm_mean, i0]; grind
  have e1 : s10 = sees e.P_sd_eq b.free + Spec.phi_essai d * perWatt b e := by
    simp only [s10, Spec.theta_i_moy_10_0, Spec.theta_rm_moy_10_0, Spec.theta_i_moy_0_10, Spec.theta_rm_moy_0_10, perWatt, sees,
      Engine.Temperatures.rm_mean, i1, i2]
    grind
  rw [e0, e1]
  exact line_eq hE (by grind)

theorem none_of_it {q : Rat} (p : ¬ 0 < q) : max 0 q = 0 ∧ max q 0 = 0 := by constructor <;> grind

/-- **With the option `start` the need of the engine is that of the specification too**, for every state of the hour before. -/
theorem need_at_start_eq_spec {r : Engine.Room} (h : Spec.Domain d) (hr : Engine.room d = some r) (n : Spec.NeedData) (x y : Rat)
    (wh : 0 < perWatt (Engine.balance d r) n.ch) (wc : 0 < perWatt (Engine.balance d r) n.fr) :
    Engine.needAtStart (Engine.balance d r) n x y =
      { ch_brut := Spec.Start.phi_crois_ch d n x y, fr_brut := Spec.Start.phi_crois_fr d n x y
        q_sys_ch := Spec.Start.Q_sys_ch d n x y, q_sys_fr := Spec.Start.Q_sys_fr d n x y
        conv := Spec.Start.phi_conv d n x y, rad := Spec.Start.phi_rad d n x y, delta_op := Spec.Start.delta_op d n x y } := by
  have lh := trial_line d h hr n.ch (Spec.theta_i_eq_ch n) wh
  have lc := trial_line d h hr n.fr (Spec.theta_i_eq_fr n) wc
  dsimp only at lh lc
  generalize Engine.balance d r = b at *
  have a3 : max (0 : Rat) 0 = 0 := by grind
  have a4 : min (0 : Rat) 0 = 0 := by grind
  by_cases c : Spec.Start.theta_sd_eq_ch n x y < Spec.theta_i_eq_ch n
  · have so : Spec.Start.sollicite n x y = .heating := by simp [Spec.Start.sollicite, c]
    have phi : Spec.Start.phi_crois d n x y = max 0 (toReach b n.ch (Spec.theta_i_eq_ch n)) := by
      simp only [Spec.Start.phi_crois, Spec.Start.a_0, Spec.Start.a_1, Spec.Start.theta_sd_10, Spec.Start.theta_sd_0,
        Spec.Start.theta_i_moy_10, Spec.Start.theta_rm_moy_10, Spec.Start.P_sd, Spec.Start.P_em, Spec.Start.theta_ic, so, ite_true, lh]
    have t : decide (n.ch.P_sd_eq * x + (1 - n.ch.P_sd_eq) * y
        < n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq) = true := decide_eq_true c
    have e : (n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq
        - (n.ch.P_sd_eq * b.free.i_mean + (1 - n.ch.P_sd_eq) * b.free.rm_mean))
        / (n.ch.P_em_eq * (n.ch.P_sd_eq * b.conv.i_mean + (1 - n.ch.P_sd_eq) * b.conv.rm_mean)
          + (1 - n.ch.P_em_eq) * (n.ch.P_sd_eq * b.rad.i_mean + (1 - n.ch.P_sd_eq) * b.rad.rm_mean))
        = toReach b n.ch (Spec.theta_i_eq_ch n) := rfl
    revert phi e
    generalize toReach b n.ch (Spec.theta_i_eq_ch n) = q
    intro phi e
    by_cases p : 0 < q
    · have a1 : max 0 q = q := by grind
      have a2 : min 0 q = 0 := by grind
      have a1' : max q 0 = q := by grind
      have a2' : min q 0 = 0 := by grind
      have a5 : q ≠ 0 := by grind
      have a6 : q / q = 1 := by grind
      have a7 : (0 : Rat) / q = 0 := by grind
      cases h' : n.Aut_ch_pro <;>
        simp [Engine.needAtStart, Engine.need, Engine.emitter, t, e, p, h', Spec.Start.phi_crois_ch, Spec.Start.phi_crois_fr,
          Spec.Start.Q_sys_ch, Spec.Start.Q_sys_fr, Spec.Start.phi_conv, Spec.Start.phi_rad, Spec.Start.delta_op, Spec.Start.id_bch,
          Spec.Start.id_bfr, Spec.Start.phi_util, Spec.Start.P_em, so, c, phi, a1, a2, a1', a2', a3, a4, a5, a6, a7, Rat.add_zero] <;> exact Rat.mul_comm _ _
    · obtain ⟨a1, a1'⟩ := none_of_it p
      cases h' : n.Aut_ch_pro <;>
        simp [Engine.needAtStart, Engine.need, Engine.emitter, t, e, h', Spec.Start.phi_crois_ch, Spec.Start.phi_crois_fr,
          Spec.Start.Q_sys_ch, Spec.Start.Q_sys_fr, Spec.Start.phi_conv, Spec.Start.phi_rad, Spec.Start.delta_op, Spec.Start.id_bch,
          Spec.Start.id_bfr, Spec.Start.phi_util, Spec.Start.P_em, so, c, phi, a1, a1', a3, a4, Rat.add_zero]
  · have t : decide (n.ch.P_sd_eq * x + (1 - n.ch.P_sd_eq) * y
        < n.theta_iich + n.ch.delta_vs_eq + n.ch.delta_vt_eq + n.ch.delta_presence_eq) = false := decide_eq_false c
    by_cases k : Spec.Start.theta_sd_eq_fr n x y > Spec.theta_i_eq_fr n
    · have so : Spec.Start.sollicite n x y = .cooling := by simp [Spec.Start.sollicite, c, k]
      have t' : decide (n.theta_iifr + n.fr.delta_vs_eq + n.fr.delta_vt_eq
          < n.fr.P_sd_eq * x + (1 - n.fr.P_sd_eq) * y) = true := decide_eq_true k
      have phi : Spec.Start.phi_crois d n x y
          = if n.i_clim = true then min 0 (toReach b n.fr (Spec.theta_i_eq_fr n)) else 0 := by
        simp [Spec.Start.phi_crois, Spec.Start.a_0, Spec.Start.a_1, Spec.Start.theta_sd_10, Spec.Start.theta_sd_0,
          Spec.Start.theta_i_moy_10, Spec.Start.theta_rm_moy_10, Spec.Start.P_sd, Spec.Start.P_em, Spec.Start.theta_ic, so, lc]
      have e : (n.theta_iifr + n.fr.delta_vs_eq + n.fr.delta_vt_eq
          - (n.fr.P_sd_eq * b.free.i_mean + (1 - n.fr.P_sd_eq) * b.free.rm_mean))
          / (n.fr.P_em_eq * (n.fr.P_sd_eq * b.conv.i_mean + (1 - n.fr.P_sd_eq) * b.conv.rm_mean)
            + (1 - n.fr.P_em_eq) * (n.fr.P_sd_eq * b.rad.i_mean + (1 - n.fr.P_sd_eq) * b.rad.rm_mean))
          = toReach b n.fr (Spec.theta_i_eq_fr n) := rfl
      revert phi e
      generalize toReach b n.fr (Spec.theta_i_eq_fr n) = q
      intro phi e
      have b1 : min (max q 0) 0 = 0 := by grind
      by_cases p : q < 0
      · have a1 : max 0 q = 0 := by grind
        have a2 : min 0 q = q := by grind
        have a1' : max q 0 = 0 := by grind
        have a2' : min q 0 = q := by grind
        have a5 : q ≠ 0 := by grind
        have a6 : q / q = 1 := by grind
        have a7 : (0 : Rat) / q = 0 := by grind
        have a8 : ¬ 0 < q := by grind
        cases h' : n.Aut_fr_pro <;> cases h'' : n.i_clim <;>
          simp [Engine.needAtStart, Engine.need, Engine.emitter, t, t', e, p, h', h'', Spec.Start.phi_crois_ch, Spec.Start.phi_crois_fr,
            Spec.Start.Q_sys_ch, Spec.Start.Q_sys_fr, Spec.Start.phi_conv, Spec.Start.phi_rad, Spec.Start.delta_op, Spec.Start.id_bch,
            Spec.Start.id_bfr, Spec.Start.phi_util, Spec.Start.P_em, so, k, phi, a1, a2, a1', a2', a3, a4, a5, a6, a7, a8, Rat.add_zero, Rat.zero_add] <;> exact Rat.mul_comm _ _
      · have a2 : min 0 q = 0 := by grind
        have a2' : min q 0 = 0 := by grind
        cases h' : n.Aut_fr_pro <;> cases h'' : n.i_clim <;>
          simp [Engine.needAtStart, Engine.need, Engine.emitter, t, t', e, h', h'', Spec.Start.phi_crois_ch, Spec.Start.phi_crois_fr,
            Spec.Start.Q_sys_ch, Spec.Start.Q_sys_fr, Spec.Start.phi_conv, Spec.Start.phi_rad, Spec.Start.delta_op, Spec.Start.id_bch,
            Spec.Start.id_bfr, Spec.Start.phi_util, Spec.Start.P_em, so, k, phi, b1, a2, a2', a3, a4, Rat.add_zero]
    · have so : Spec.Start.sollicite n x y = .none := by simp [Spec.Start.sollicite, c, k]
      have t' : decide (n.theta_iifr + n.fr.delta_vs_eq + n.fr.delta_vt_eq
          < n.fr.P_sd_eq * x + (1 - n.fr.P_sd_eq) * y) = false := decide_eq_false k
      simp [Engine.needAtStart, Engine.need, Engine.emitter, t, t', Spec.Start.phi_crois_ch, Spec.Start.phi_crois_fr,
        Spec.Start.Q_sys_ch, Spec.Start.Q_sys_fr, Spec.Start.phi_conv, Spec.Start.phi_rad, Spec.Start.delta_op, Spec.Start.id_bch,
        Spec.Start.id_bfr, Spec.Start.phi_util, Spec.Start.phi_crois, so, a3, a4, Rat.add_zero]
end

/-! ## Examples, so that the conditions are not empty -/

/-- An ordinary room of 100 m² in winter. -/
def sample : Data where
  A_gr := 100
  A_mq_surf := 5 / 2
  C_mq_surf := 165
  H_TH_kpt := 60
  A_baies := 18
  H_gei := 40
  theta_ei_eq := 2
  theta_e := 2
  H_ges := 23
  phi_sl := 50
  phi_sh := -20
  phi_slow := 0
  theta_mq_previous := 19
  F_s1 := 400
  F_s3 := 0
  conv_gains := 200
  radiant_gains := 150
  phi_sys_conv := 1000
  phi_sys_rad := 1000

example : Spec.Physical sample ∧ Spec.Roomy sample := by
  refine ⟨⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩, ?_⟩ <;> (try unfold Spec.Roomy) <;> decide +kernel

/-- `Roomy` is needed: with windows that lose 30 W/K per m² of floor, 1 W to the air makes the radiant temperature of Eq. 369
fall. No real room is like that, but neither the specification nor the engine refuses it. -/
def leaky : Data := { sample with H_ges := 3000 }
example : Spec.Physical leaky ∧ ¬ Spec.Roomy leaky ∧
    (Engine.room leaky).any (fun r => (Engine.balance leaky r).conv.rm_mean < 0) = true := by
  refine ⟨⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩, ?_, ?_⟩ <;> (try unfold Spec.Roomy) <;> decide +kernel

/-! ## What the proofs rest on

Lean's own three axioms and nothing else. An unfinished proof would show here as `sorryAx`, and this file would fail. -/

/-- info: 'HeatBalance.spec_solves_balances' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms spec_solves_balances
/-- info: 'HeatBalance.engine_eq_spec' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms engine_eq_spec
/-- info: 'HeatBalance.engine_solves_balances' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms engine_solves_balances
/-- info: 'HeatBalance.engine_is_the_only_solution' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms engine_is_the_only_solution
/-- info: 'HeatBalance.engine_radiant_and_operative' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms engine_radiant_and_operative
/-- info: 'HeatBalance.physical_domain' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms physical_domain
/-- info: 'HeatBalance.engine_accepts' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms engine_accepts
/-- info: 'HeatBalance.no_division_by_zero' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms no_division_by_zero
/-- info: 'HeatBalance.energy' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms energy
/-- info: 'HeatBalance.more_heating_never_colder' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms more_heating_never_colder
/-- info: 'HeatBalance.per_watt_positive' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms per_watt_positive
/-- info: 'HeatBalance.need_eq_spec' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms need_eq_spec
/-- info: 'HeatBalance.need_at_start_eq_spec' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms need_at_start_eq_spec
/-- info: 'HeatBalance.heating_need_is_smallest' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms heating_need_is_smallest
/-- info: 'HeatBalance.heating_need_zero_iff' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms heating_need_zero_iff
/-- info: 'HeatBalance.cooling_need_is_smallest' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms cooling_need_is_smallest
/-- info: 'HeatBalance.given_power' depends on axioms: [propext, Classical.choice, Quot.sound] -/
#guard_msgs in #print axioms given_power

/-! ## Cases for the test in Rust

`lean --run HeatBalance.lean cases.txt` calculates `Engine` with exact fractions for random rooms and writes the results. -/

/-- A number with 15 digits, as `123e-4`. -/
def digits (x : Rat) : String := Id.run do
  if x == 0 then return "0"
  let size := if x < 0 then -x else x
  let mut e : Int := 0
  while size * (10 : Rat) ^ (-e) ≥ 1 do e := e + 1
  while size * (10 : Rat) ^ (-e) < 1 / 10 do e := e - 1
  let mut m := (size * (10 : Rat) ^ (15 - e) + 1 / 2).floor
  let mut p := e - 15
  while m % 10 == 0 do
    m := m / 10
    p := p + 1
  return (if x < 0 then "-" else "") ++ toString m ++ (if p == 0 then "" else s!"e{p}")

/-- Pseudorandom numbers: a multiplier of Knuth, modulus 2^64. The high bits are used. -/
abbrev Random := StateM Nat
def next (n : Nat) : Random Nat := do
  let s := ((← get) * 6364136223846793005 + 1442695040888963407) % 2 ^ 64
  set s
  return s / 2 ^ 32 % n
/-- A multiple of `step` from `low` to `high`. -/
def between (low high step : Rat) : Random Rat := do
  return low + step * (← next (((high - low) / step).floor.toNat + 1))

def zeroOr (zero : Bool) (other : Random Rat) : Random Rat := if zero then return 0 else other

/-- One in eight rooms has no windows, one in eight no walls to outdoors and one in eight no entering air. -/
def randomData : Random Data := do
  let A_gr ← between 10 300 (1 / 10)
  let A_mq_surf := [5 / 2, 3, 7 / 2, ← between (1 / 2) 4 (1 / 100)].getD (← next 4) 3
  let A_baies ← zeroOr ((← next 8) == 0) (between (1 / 10) (A_gr * 45 / 100) (1 / 10))
  let H_TH_kpt ← zeroOr ((← next 8) == 0) (between (1 / 10) (A_gr * 3) (1 / 10))
  let H_ges ← zeroOr (A_baies == 0) (between (1 / 10) (A_baies * 6 + 1) (1 / 10))
  return {
    light_wall_sun := if (← next 4) == 0 then .AllSunlight else .AfterAir
    emitter_surface := [.NetOfWindows, .NetOfWindows, .AllButMass, .WindowsOnly, .LightWallsOnly].getD (← next 5) .NetOfWindows
    A_gr, A_mq_surf, A_baies, H_TH_kpt, H_ges
    C_mq_surf := ← between 80 370 5
    H_gei := ← zeroOr ((← next 8) == 0) (between (1 / 10) 500 (1 / 10))
    theta_ei_eq := ← between (-15) 40 (1 / 100)
    theta_e := ← between (-15) 40 (1 / 100)
    phi_sl := ← zeroOr (H_ges == 0) (between (-500) 3000 (1 / 10))
    phi_sh := ← zeroOr (H_TH_kpt == 0) (between (-500) 3000 (1 / 10))
    phi_slow := ← between (-300) 300 (1 / 10)
    theta_mq_previous := ← between 5 35 (1 / 1000)
    F_s1 := ← between 0 8000 (1 / 10)
    F_s3 := ← between 0 300 (1 / 10)
    conv_gains := ← between 0 1500 (1 / 10)
    radiant_gains := ← between 0 1500 (1 / 10)
    phi_sys_conv := ← between (-3000) 8000 (1 / 10)
    phi_sys_rad := ← between (-3000) 8000 (1 / 10) }

/-- The need of a room: setpoints near what the thermostat sees, so that rooms are too cold, too warm and neither. -/
structure NeedCase where
  data : Spec.NeedData
  at_start : Bool
  theta_i_fin : Rat
  theta_rm_fin : Rat

def randomEmitter (cooling : Bool) : Random Spec.EmitterData := do
  if (← next 4) == 0 then return { P_em_eq := 1 / 2, P_sd_eq := 1 / 2, delta_vs_eq := 0, delta_vt_eq := 0, delta_presence_eq := 0, asked := 1 }
  return {
    P_em_eq := ← between 0 1 (1 / 100)
    P_sd_eq := ← between (1 / 10) 1 (1 / 100)
    delta_vs_eq := ← between 0 (3 / 2) (1 / 100)
    delta_vt_eq := (if cooling then -1 else 1) * (← between 0 2 (1 / 100))
    delta_presence_eq := if cooling || (← next 2) == 0 then 0 else -15 / 100
    asked := ← between 1 (6 / 5) (1 / 1000) }

def randomNeed (free : Engine.Temperatures) : Random NeedCase := do
  let near := ((free.op_mean * 10).floor : Rat) / 10
  let theta_iich := near + (← between (-6) 4 (1 / 10))
  return {
    data := {
      theta_iich
      theta_iifr := theta_iich + (← between 0 6 (1 / 10))
      ch := ← randomEmitter false
      fr := ← randomEmitter true
      Aut_ch_pro := (← next 4) != 0
      Aut_fr_pro := (← next 4) != 0
      i_clim := (← next 4) != 0 }
    at_start := (← next 4) == 0
    theta_i_fin := near + (← between (-6) 6 (1 / 10))
    theta_rm_fin := near + (← between (-6) 6 (1 / 10)) }

def names : List String :=
  ["light_wall_sun", "emitter_surface", "A_gr", "A_mq_surf", "C_mq_surf", "H_TH_kpt", "A_baies", "H_gei", "theta_ei_eq", "theta_e",
   "H_ges", "phi_sl", "phi_sh", "phi_slow", "theta_mq_previous", "F_s1", "F_s3", "conv_gains", "radiant_gains", "phi_sys_conv",
   "phi_sys_rad"] ++
  (["free", "conv", "rad", "power"].flatMap fun run => ["i_mean", "s_mean", "i_end", "s_end", "mq_end"].map (s!"{run}.{·}")) ++
  ["power.rm_mean", "power.rm_end", "power.op_mean", "power.op_end"]
  ++ ["theta_iich", "theta_iifr"]
  ++ (["ch", "fr"].flatMap fun e => ["p_em", "p_sd", "delta_vs", "delta_vt", "delta_presence", "asked"].map (s!"{e}.{·}"))
  ++ ["aut_ch", "aut_fr", "i_clim", "at_start", "theta_i_fin", "theta_rm_fin"]
  ++ ["ch_brut", "fr_brut", "q_sys_ch", "q_sys_fr", "conv", "rad", "delta_op"].map ("need." ++ ·)

def row : Random (Option String) := do
  let d ← randomData
  let some r := Engine.room d | return none
  let b := Engine.balance d r
  let c ← randomNeed b.free
  let n := c.data
  let p := b.with_power d.phi_sys_conv d.phi_sys_rad
  let sun := match d.light_wall_sun with | .AfterAir => "AfterAir" | .AllSunlight => "AllSunlight"
  let emitter := match d.emitter_surface with
    | .NetOfWindows => "NetOfWindows" | .AllButMass => "AllButMass" | .WindowsOnly => "WindowsOnly" | .LightWallsOnly => "LightWallsOnly"
  let given := [d.A_gr, d.A_mq_surf, d.C_mq_surf, d.H_TH_kpt, d.A_baies, d.H_gei, d.theta_ei_eq, d.theta_e, d.H_ges, d.phi_sl,
    d.phi_sh, d.phi_slow, d.theta_mq_previous, d.F_s1, d.F_s3, d.conv_gains, d.radiant_gains, d.phi_sys_conv, d.phi_sys_rad]
  let five := fun (t : Engine.Temperatures) => [t.i_mean, t.s_mean, t.i_end, t.s_end, t.mq_end]
  let results := five b.free ++ five b.conv ++ five b.rad ++ five p ++ [p.rm_mean, p.rm_end, p.op_mean, p.op_end]
  let e := fun (e : Spec.EmitterData) => [e.P_em_eq, e.P_sd_eq, e.delta_vs_eq, e.delta_vt_eq, e.delta_presence_eq, e.asked]
  let bit := fun (b : Bool) => if b then (1 : Rat) else 0
  let given' := [n.theta_iich, n.theta_iifr] ++ e n.ch ++ e n.fr
    ++ [bit n.Aut_ch_pro, bit n.Aut_fr_pro, bit n.i_clim, bit c.at_start, c.theta_i_fin, c.theta_rm_fin]
  let q := Engine.need c.at_start b { theta_iich := n.theta_iich, theta_iifr := n.theta_iifr, aut_ch := n.Aut_ch_pro
                                      aut_fr := n.Aut_fr_pro, i_clim := n.i_clim, theta_i_fin := c.theta_i_fin
                                      theta_rm_fin := c.theta_rm_fin } (Engine.emitter n.ch) (Engine.emitter n.fr)
  let results' := [q.ch_brut, q.fr_brut, q.q_sys_ch, q.q_sys_fr, q.conv, q.rad, q.delta_op]
  return some (" ".intercalate ([sun, emitter] ++ (given ++ results ++ given' ++ results').map digits))

def cases (n : Nat) : List String := ((List.range n).mapM fun _ => row).run' 2020 |>.run.filterMap id

end HeatBalance

def main (arguments : List String) : IO UInt32 := do
  let [file] := arguments | IO.eprintln "give the name of the file to write"; return 1
  let rows := HeatBalance.cases 200
  IO.FS.writeFile file ("\n".intercalate (" ".intercalate HeatBalance.names :: rows) ++ "\n")
  IO.println s!"The proofs hold. {rows.length} cases written."
  return 0
