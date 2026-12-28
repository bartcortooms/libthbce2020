/-
The heat balance of one hour: the specification, the calculation of the fast engine, and the proof that they agree.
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

/-- The hour as `year.rs` puts it together. -/
def room (d : Data) : Option Room := Room.new d.A_gr d.A_mq_surf d.C_mq_surf d.H_TH_kpt d.A_baies
def balance (d : Data) (r : Room) : HourBalance :=
  hour_balance d.emitter_surface r
    { h_gei := d.H_gei, theta_ei_eq := d.theta_ei_eq, theta_e := d.theta_e, h_ges := d.H_ges, phi_sl := d.phi_sl
      phi_sh := d.phi_sh, phi_slow := d.phi_slow, theta_mq_previous := d.theta_mq_previous }
    (group_gains d.light_wall_sun r { f_s1 := d.F_s1, f_s3 := d.F_s3, conv := d.conv_gains, rad := d.radiant_gains })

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

def names : List String :=
  ["light_wall_sun", "emitter_surface", "A_gr", "A_mq_surf", "C_mq_surf", "H_TH_kpt", "A_baies", "H_gei", "theta_ei_eq", "theta_e",
   "H_ges", "phi_sl", "phi_sh", "phi_slow", "theta_mq_previous", "F_s1", "F_s3", "conv_gains", "radiant_gains", "phi_sys_conv",
   "phi_sys_rad"] ++
  (["free", "conv", "rad", "power"].flatMap fun run => ["i_mean", "s_mean", "i_end", "s_end", "mq_end"].map (s!"{run}.{·}")) ++
  ["power.rm_mean", "power.rm_end", "power.op_mean", "power.op_end"]

def row (d : Data) : Option String := do
  let r ← Engine.room d
  let b := Engine.balance d r
  let p := b.with_power d.phi_sys_conv d.phi_sys_rad
  let sun := match d.light_wall_sun with | .AfterAir => "AfterAir" | .AllSunlight => "AllSunlight"
  let emitter := match d.emitter_surface with
    | .NetOfWindows => "NetOfWindows" | .AllButMass => "AllButMass" | .WindowsOnly => "WindowsOnly" | .LightWallsOnly => "LightWallsOnly"
  let given := [d.A_gr, d.A_mq_surf, d.C_mq_surf, d.H_TH_kpt, d.A_baies, d.H_gei, d.theta_ei_eq, d.theta_e, d.H_ges, d.phi_sl,
    d.phi_sh, d.phi_slow, d.theta_mq_previous, d.F_s1, d.F_s3, d.conv_gains, d.radiant_gains, d.phi_sys_conv, d.phi_sys_rad]
  let five := fun (t : Engine.Temperatures) => [t.i_mean, t.s_mean, t.i_end, t.s_end, t.mq_end]
  let results := five b.free ++ five b.conv ++ five b.rad ++ five p ++ [p.rm_mean, p.rm_end, p.op_mean, p.op_end]
  return " ".intercalate ([sun, emitter] ++ (given ++ results).map digits)

def cases (n : Nat) : List String := ((List.range n).mapM fun _ => randomData).run' 2020 |>.run.filterMap row

end HeatBalance

def main (arguments : List String) : IO UInt32 := do
  let [file] := arguments | IO.eprintln "give the name of the file to write"; return 1
  let rows := HeatBalance.cases 200
  IO.FS.writeFile file ("\n".intercalate (" ".intercalate HeatBalance.names :: rows) ++ "\n")
  IO.println s!"The proofs hold. {rows.length} cases written."
  return 0
