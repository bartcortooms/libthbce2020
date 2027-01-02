//! The readings of the specification: places where the printed text allows another answer.
//! Every field is one reading, named `component.reading`. The first option is the choice of the
//! specification and the default. The others can be set by name.

macro_rules! rules {
    ($( $(#[$doc:meta])* $field:ident : $ty:ident = $key:literal { $first:ident = $fs:literal $(, $v:ident = $vs:literal)* } )*) => {
        $( $(#[$doc])* #[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)] pub enum $ty { $first $(, $v)* } )*
        #[derive(Clone, Debug, PartialEq, Eq, Hash)]
        pub struct Rules { $( pub $field: $ty ),* }
        impl Default for Rules {
            fn default() -> Self { Rules { $( $field: $ty::$first ),* } }
        }
        impl Rules {
            /// Sets one reading by the name of the reading and of the option.
            pub fn set(&mut self, key: &str, option: &str) -> Result<(), String> {
                match key {
                    $( $key => {
                        self.$field = match option {
                            $fs => $ty::$first,
                            $( $vs => $ty::$v, )*
                            _ => return Err(format!("rules: the reading {key} has here only the options {}", [$fs $(, $vs)*].join(", "))),
                        };
                        Ok(())
                    } )*
                    _ => Err(format!("rules: {key} is no reading that this program knows")),
                }
            }
            /// Every option that is not the default.
            pub fn all() -> Vec<(&'static str, &'static str)> {
                let mut v = Vec::new();
                $( $( v.push(($key, $vs)); )* )*
                v
            }
            /// Every reading with its options, the default first.
            pub fn list() -> Vec<(&'static str, Vec<&'static str>)> {
                vec![ $( ($key, vec![$fs $(, $vs)*]) ),* ]
            }
        }
    };
}

rules! {
    shutter_occupancy: ShutterOccupancy = "occupancy-for-shutters.words-or-loops" { Loops = "loops", Words = "words" }
    people_formula: PeopleFormula = "occupants-and-internal-gains.formula-of-houses-and-of-flats" { Equations = "as-in-the-equations", Figure = "as-in-the-figure" }
    light_sun_height: LightSunHeight = "sun-and-sky-on-a-surface.unit-of-the-sun-height-in-the-illuminance" { Degrees = "degrees", Radians = "radians" }
    reveal_edges: RevealEdges = "window-factors.reveal-with-a-fin-or-overhang" { EachEdge = "every-edge", OfTheMask = "only-the-edge-with-one" }
    ground_from_below: GroundFromBelow = "sun-and-sky-on-a-surface.ground-seen-from-below" { AsPrinted = "as-printed", View = "share-of-the-view" }
    solar_factor_e: SolarFactorE = "opaque-walls.what-selects-the-solar-factor" { AdaptivePeriod = "adaptive-period", Calculation = "kind-of-calculation" }
    wind_empty: WindEmpty = "shutter-closing.wind-in-an-empty-zone" { Equation = "as-the-equation", Always = "always" }
    shutter_wind: ShutterWind = "shutter-closing.shutters-in-the-wind" { Never = "never", LikeBlinds = "like-blinds" }
    hot_day: HotDay = "shutter-closing.hot-days-outside-the-cooling-season" { WheneverHot = "whenever-hot", SummerRow = "with-the-hot-summer-row", CoolingSeason = "cooling-season" }
    wind_hot_day: WindHotDay = "shutter-closing.wind-after-a-hot-day" { Raised = "raised", NotRaised = "not-raised" }
    overruled_day: OverruledDay = "shutter-closing.day-of-an-overruled-window" { Clock = "clock-of-the-control", Light = "light-on-the-window" }
    blind_day: BlindDay = "venetian-blinds.day-of-an-overruled-window" { Clock = "the-clock", Light = "the-light" }
    opening_exact: OpeningExact = "window-opening.exactly-at-the-limit" { Open = "open", Shut = "shut" }
    /// Not a reading of the specification: the library gives 1.5 m to every house that a person describes.
    draught: Draught = "window-airflow.height-of-the-draught" { AsPrinted = "tall-houses-have-their-own", Fixed = "always-1.5-m" }
    opening_path: OpeningPath = "window-opening.path-between-the-branches" { Direction = "by-the-direction", Between = "between-the-branches", Branch = "on-one-branch-or-the-other", Loop = "whole-loop" }
    opening_start: OpeningStart = "window-opening.start-of-opening" { TwoDegrees = "two-degrees", OneDegree = "one-degree" }
    opening_nights: OpeningNights = "window-opening.nights-and-absences" { Kept = "kept", BbioOccupied = "every-occupied-hour-in-the-bbio", EveryOccupiedHour = "every-occupied-hour", EveryHour = "every-hour", Shut = "shut" }
    opening_clock: OpeningClock = "window-opening.start-or-end-of-the-hour" { Start = "start", End = "end", EachItsOwn = "each-its-own" }
    opening_auto_night: OpeningAutoNight = "window-opening.automatic-at-night" { EveryHour = "every-hour", AsPeople = "as-people" }
    opening_share: OpeningShare = "window-opening.share-counted-twice" { AsPrinted = "as-printed", Once = "once" }
    cool_room: CoolRoom = "window-opening.cool-room" { ShutAbove = "shut-above-the-limit", RampToLimit = "ramp-ends-at-the-limit", RampFirst = "ramp-first" }
    one_side: OneSide = "window-airflow.windows-in-one-group" { NoWind = "no-wind", NotCrossed = "as-not-crossed" }
    crossing_table: CrossingTable = "window-airflow.sors-in-table-41" { Equations = "equations", Table41 = "table-41" }
    light_curve: LightCurve = "artificial-lighting.curve-for-dwellings" { Dwelling = "points-of-the-dwelling-section", Table79 = "table-79" }
    altitudes: Altitudes = "zone-air-balance.origin-of-the-altitudes" { AsPrinted = "as-printed", Floor = "from-the-floor", Ground = "from-the-ground" }
    opening_heights: OpeningHeights = "zone-air-balance.heights-of-leaks-and-inlets" { EachItsOwn = "each-its-own", Leaks = "heights-of-the-leaks", Inlets = "height-of-the-inlets" }
    emitter_surface: EmitterSurface = "group-gains.emitter-share-of-the-surface-point" { NetOfWindows = "net-of-the-window-loss", AllButMass = "all-but-the-mass", WindowsOnly = "windows-only", LightWallsOnly = "light-walls-only" }
    light_wall_sun: LightWallSun = "group-gains.sunlight-on-the-light-walls" { AfterAir = "after-the-air-share", AllSunlight = "of-all-sunlight" }
    operative_weight: OperativeWeight = "group-heat-balance.operative-temperature-weight" { Radiant = "radiant-temperature", Surface = "surface-temperature" }
    warm_gap: WarmGap = "comfort-gaps.factor-of-the-warm-gap" { AsPrinted = "as-printed", Whole = "whole-gap" }
    hot_gap_limit: HotGapLimit = "season-day-totals.limit-of-the-hot-gap" { Category1 = "category-1", Setpoint = "setpoint" }
    summer_needs: SummerNeeds = "season-day-totals.needs-in-summer-comfort" { Generators = "at-the-generators", Emitters = "at-the-emitters" }
    warm_sum: WarmSum = "season-running-sums.start-of-the-warm-sum" { OneWeek = "one-week", UntilFourWeeks = "one-day-until-four-weeks" }
    restart_sum: RestartSum = "season-running-sums.start-of-the-restart-sum" { TwoDays = "two-days-after", OneDay = "one-day-after" }
    summer_cooling_season: SummerCoolingSeason = "season-of-the-day.cooling-season-in-summer-comfort" { EveryGroup = "every-group", Never = "never" }
    bbio_inlets: BbioInlets = "bbio-ventilation.inlets-of-the-project" { AsDesigned = "as-designed", None = "none" }
    /// Not a reading of the specification, where a season changes only at 9 h: the library stops the heating before.
    heat_in_period: HeatInPeriod = "season-of-the-day.heating-in-the-summer-period" { NineOClock = "until-nine-oclock-of-its-first-day", FirstHour = "none-from-its-first-hour" }
    summer_limit: SummerLimit = "summer-comfort-limit.same-as-the-comfort-indicators" { ThisSheet = "this-sheet", Sheet45 = "sheet-4-5" }
    summer_day: SummerDay = "summer-comfort-limit.start-or-end-of-the-hour" { End = "end", Start = "start" }
    fan_night: FanNight = "ceiling-fans.start-or-end-of-the-hour" { End = "end", Start = "start" }
    summer_outside: SummerOutside = "summer-comfort-limit.outside-the-period" { Zero = "forced-to-zero", AsCalculated = "as-calculated" }
    summer_minimum: SummerMinimum = "summer-comfort-limit.garbled-minimum" { PlusTwo = "setpoint-plus-two-and-the-limit", NoMaximum = "no-maximum", AlwaysPlusTwo = "always-plus-two" }
    period_days: PeriodDays = "adaptive-comfort-period.days-between" { FirstToLast = "first-to-last", EachDay = "each-day" }
    slow_means: SlowMeans = "long-heat-storage.hours-in-the-means" { Last = "last-24-and-336", AsPrinted = "as-printed" }
    /// The state before the first hour of the summer comfort year. The specification has fixed values.
    /// The two slower masses keep their 18 °C (p. 317) in every option.
    summer_start: SummerStart = "group-heat-balance.start-of-the-summer-year" { Fixed = "19-degrees-and-18-in-the-mass", Steady = "steady-in-the-first-hour", WarmMass = "19-degrees-in-the-mass-too" }
    slow_drive: SlowDrive = "long-heat-storage.which-mean-drives-which-mass" { Equations = "equations", Figure = "figure" }
    slow_light: SlowLight = "long-heat-storage.capacity-of-the-class-light" { ThBat = "th-bat-rules", Annexe = "annexe-iii" }
    slow_step: SlowStep = "long-heat-storage.step-of-the-slow-masses" { EveryHour = "every-hour", OncePerPeriod = "once-per-period" }
    slow_area: SlowArea = "long-heat-storage.slow-mass-with-more-exchange-area" { NoExchange = "no-exchange", OwnArea = "own-exchange-area" }
    water_after_draw: WaterAfterDraw = "hot-water-pipes-of-a-group.hour-after-a-draw" { NoLoss = "no-loss", OnePlugFewer = "one-plug-fewer" }
    automation_clock: AutomationClock = "shutter-automation.start-or-end-of-the-hour" { End = "end", Start = "start" }
    thermostat_moment: ThermostatMoment = "heating-and-cooling-need.moment-that-the-thermostat-sees" { Mean = "mean", Start = "start" }
    exchanger_frost: ExchangerFrost = "balanced-ventilation-of-a-dwelling.frost-without-a-coil" { Stops = "stops", Never = "never", HeatingSeason = "only-in-the-heating-season", WithBypass = "only-with-a-bypass" }
    unequal_flows: UnequalFlows = "balanced-ventilation-of-a-dwelling.unequal-flows" { WithLimit = "same-heat-with-a-limit", AsPrinted = "as-printed", SameHeat = "same-heat" }
    negative_base: NegativeBase = "extract-ventilation-of-a-dwelling.negative-normal-flow" { Keep = "keep-it", Zero = "at-least-0" }
    rest_beside_water: RestBesideWater = "heat-pump-in-an-hour.power-at-rest-beside-hot-water" { TimeLeft = "time-left", WholeHour = "whole-hour" }
    thermostat_losses: ThermostatLosses = "tank-thermostat.which-losses" { HourBefore = "hour-before", ThisHour = "this-hour" }
    /// Only for the last pass of a tank with an exchanger beside it, `Tank::keeps_a_loop_warm`. Main and second heater.
    loop_water: LoopWater = "tank-thermostat.water-for-a-loop" { Counts = "counts", DoesNotCount = "does-not-count" }
    /// Only for a tank of heating water, `buffer.rs`: whether its heater keeps it warm outside the heating season.
    summer_buffer: SummerBuffer = "tank-thermostat.days-without-hot-water" { StaysWarm = "stays-warm", SwitchedOff = "switched-off" }
    exactly_warm: ExactlyWarm = "tank-draw.exactly-warm-enough" { Warmer = "warmer", AtLeast = "at-least-as-warm" }
    single_restart: SingleRestart = "heat-of-several-heaters.only-heater-in-a-restart" { AsPrinted = "as-printed", Counts = "not-for-a-single-heater" }
    waiting_demand: WaitingDemand = "generation-control.demand-outside-the-season" { Waits = "it-waits", Dropped = "it-is-dropped" }
    recovery: Recovery = "recovered-losses.in-which-calculations" { ThCAndThD = "th-c-and-th-d", ThCOnly = "th-c-only" }
    restart_year_end: RestartYearEnd = "restart-of-heating.end-of-the-year" { January = "first-hours-of-the-year", Night = "five-reduced-hours-then-normal" }
    /// The lowest flow in the pipes between groups (Eqs. 903 and 907, pp. 597 and 598): with that of the networks at rest, or only of those that run.
    lowest_flow: LowestFlow = "pipes-between-groups.lowest-flow-of-the-others" { All = "all-networks", Running = "only-those-that-run" }
    /// The water of an hour with heat left over from the one before (Eq. 1010 and the end of p. 671): that of this hour as soon as something new is asked, or still that of the hour before.
    rest_temperature: RestTemperature = "temperature-of-a-generation.new-demand-with-a-rest" { OnlyWithoutNew = "only-without-new-demand", WithAnyRest = "with-any-rest" }
    /// The air at a machine that warms or cools the air of several groups: their mean by floor area (Eq. 898, p. 595), or by what each asks for (Eqs. 1012 and 1013, p. 672).
    air_networks_that_heat: WarmAirNetworks = "temperature-of-a-generation.one-shared-network-or-several" { One = "one", OneEach = "one-each" }
    air_networks_that_cool: ColdAirNetworks = "demand-and-temperature-for-cooling.one-shared-network-or-several" { One = "one", OneEach = "one-each" }
    /// `by-the-share-of-each-kind-of-room`: the factor of `lighting::share_the_daylight`, which no text has.
    room_daylight: RoomDaylight = "artificial-lighting-of-other-uses.daylight-of-a-room-that-it-reaches-in-part" { Once = "divided-once", ByRoom = "by-the-share-of-each-kind-of-room" }
    office_meetings: OfficeMeetings = "rooms-and-lamps-of-other-uses.meeting-room-in-an-office-building" { AsPrinted = "as-printed", AsOthers = "like-other-meeting-rooms" }
    /// A switch alone in the rest room of a primary school: 0.60 in Table 78, p. 488, and 0.80 in the table of 2012 and in the edition before that of March 2026.
    school_rest: SchoolRest = "rooms-and-lamps-of-other-uses.rest-room-of-a-primary-school" { AsPrinted = "as-printed", AsOthers = "like-other-rooms" }
    /// The second option is for the hot water only. The third takes 1 for the factor of the year of every timetable of every use, with the weekday that follows: no holidays.
    last_day: LastDay = "zone-schedules.last-day-of-the-year" { January = "week-1-of-january", Ordinary = "ordinary-week-with-factor-1", OrdinaryForAll = "ordinary-week-for-every-timetable" }
    /// A week of 0.5 for occupation, heating or cooling, which the workbook has in the last week of December for the uses 23 and 24. Page 25 calls that week occupied at 50 %, and Tables 5 and 6 (p. 58) have no such value, so that the calculation stops unless one of the other options is chosen.
    half_week: HalfWeek = "zone-schedules.half-a-week" { Undefined = "undefined", WholeWeek = "whole-week", Holidays = "holidays" }
    /// Not a reading of the specification: what warms the rooms in the first hour.
    recovery_start: RecoveryStart = "recovered-losses.before-the-first-hour" { Nothing = "nothing", Tank = "losses-of-the-tank" }
    exchanger_ua: ExchangerUa = "exchanger-of-a-tank-heater.coefficient-that-is-not-known" { FromVolume = "from-the-volume", Fixed = "fixed" }
    /// The struck-out table on p. 1383, which was in force until the order of 19 March 2026: secondary schools stand with primary ones in it.
    lump_table: LumpTable = "cooling-lump-sum.two-tables-of-coefficients" { Table335 = "table-335", StruckOut = "struck-out-table" }
    lump_limit: LumpLimit = "cooling-lump-sum.above-the-high-threshold" { AsPrinted = "as-printed", None = "none" }
    /// Not a reading of the specification: at a change of the clock 28 days from 9 h to 9 h are not 672 hours.
    season_windows: SeasonWindows = "season-running-sums.window-after-a-clock-change" { Days = "whole-days", Hours = "last-672-hours" }
    drying: Drying = "cooling-coils-of-the-emitters.emitters-that-dry-the-air" { EveryCoil = "every-coil-in-room-air", DeclaredFans = "only-with-declared-fans" }
    /// The minutes that a machine needs to go over from hot water to cooling. Without them is no option of the specification.
    change_over: ChangeOver = "heat-pump-in-an-hour.time-to-change-over" { AfterWater = "only-after-hot-water", None = "none-and-cooling-gets-the-whole-hour" }
    reversible_rest: ReversibleRest = "heat-pump-in-an-hour.rest-of-a-reversible-machine" { ByDemand = "heating-unless-it-cools", ByHeat = "heating-unless-it-gives-cold" }
    water_alone: WaterAlone = "heat-pump-hot-water-before-heating.season-for-hot-water-only" { NeitherSeason = "neither-season", NotHeating = "not-the-heating-season" }
    /// Not a reading of the specification: whether the air around a machine that also cools follows its cooling season.
    cooling_air: CoolingAir = "air-around-the-generation.season-of-cooling" { Counts = "counts", LeftOut = "left-out" }
    /// Not a reading of the specification: what a boiler loses for the rooms in a restart in which it does not count.
    /// The other choice only counts for a boiler with the default loss.
    wood_loss: WoodLoss = "combustion-boiler.default-loss-of-a-wood-boiler" { AsPrinted = "as-printed", At70Degrees = "already-at-70-degrees" }
    restart_losses: RestartLosses = "combustion-boiler.losses-for-heating-in-a-restart" { TakenOff = "taken-off", WarmTheRooms = "warm-the-rooms" }
    ground_pump: GroundPumpHours = "source-electricity-by-use.hours-in-which-it-counts" { InSeason = "in-its-season", Always = "always" }
    /// Not a reading of the specification: whether the calculation ends when a tank stays below its setpoint for more than 168 hours (p. 1162).
    cold_week: ColdWeek = "tank-totals.after-a-week-below-the-setpoint" { Message = "message", Stops = "stops" }
    // Rules that official results seem to follow and the published text does not have. Each has the id that the register of the
    // library gives it (`officialDifferences`). None belongs to a named set: a caller asks for each.
    windows_all_year: WindowsAllYear = "WINDOWS_ALL_YEAR" { Published = "published", Closest = "closest" }
    windows_on_return: WindowsOnReturn = "WINDOWS_ON_RETURN" { Published = "published", Closest = "closest" }
    bridge_sun: BridgeSun = "BRIDGE_HORIZONTAL_SUN" { Published = "published", Closest = "closest" }
    air_between_storeys: AirBetweenStoreys = "AIR_BETWEEN_STOREYS" { Published = "published", Closest = "closest" }
    /// The height of the leak in the roof of a zone of more than 15 m in which air passes between storeys (`delta_permea_verticale` 1), for the uses 3 to 28 without beds, in the Bbio, the DH and the Cep. The text has both: the floor and min(h_zone, 15) in the list on p. 152,
    /// which is `published`, and h_zone without that limit in Tables 28 and 29 there, which is `closest`. The leaks in the façades and the inlets stay within 15 m. Homes have AIR_BETWEEN_STOREYS.
    /// Not the option `tables` of `zone-air-balance.altitude-of-the-roof-leak`, which also leaves out the altitude of the floor and holds for every zone. With `origin-of-the-altitudes` `from-the-floor` the two are the same in these zones.
    roof_leak: RoofLeak = "ROOF_LEAK_AT_ZONE_HEIGHT" { Published = "published", Closest = "closest" }
    roof_by_slope: RoofBySlope = "ROOF_BY_SLOPE" { Published = "published", Closest = "closest" }
    assumed_limits: AssumedLimits = "ASSUMED_SHUTTER_LIMITS" { Published = "published", Closest = "closest" }
    /// `closest`: `seasons::StartOfCooling`, for homes in the Bbio and the Cep.
    cooling_start: CoolingStart = "COOLING_START_THRESHOLD" { Published = "published", Closest = "closest" }
    /// `closest`: the same for offices and universities, the uses 3 and 7, with its hours scaled by the reference week of each: `StartOfCooling::of_a_week`. The other uses keep the text. Neither of the two rules brings the other.
    cooling_start_by_week: CoolingStartByWeek = "COOLING_START_THRESHOLD_IN_OFFICES_AND_UNIVERSITIES" { Published = "published", Closest = "closest" }
    /// `closest`: `seasons::StartOfHeating`, for every use in the Bbio and the Cep.
    heating_start: HeatingStart = "HEATING_START_SUM" { Published = "published", Closest = "closest" }
    /// `closest`: `air::density` leaves the moisture out for every use, in every calculation whose rules name it.
    air_density: AirDensity = "AIR_DENSITY_WITHOUT_HUMIDITY" { Published = "published", Closest = "closest" }
    /// `closest`: `air::supply_density`, for the air that a unit with supply and extraction blows into the rooms, in the summer comfort and the energy use of every use. What it draws out keeps the density of the rule above or of the text.
    supply_density: SupplyDensity = "SUPPLY_AIR_DENSITY_AT_20C" { Published = "published", Closest = "closest" }
    season_hour: SeasonHour = "SEASON_AT_8_UTC" { Published = "published", Closest = "closest" }
    house_height: HouseHeight = "HOUSE_HEIGHT_AS_ENTERED" { Published = "published", Closest = "closest" }
    buffer_windows: BufferWindows = "WINDOWS_TO_UNHEATED_SPACES" { Published = "published", Closest = "closest" }
    wind_sector_limit: WindSectorLimit = "WIND_SECTOR_LIMIT" { Published = "published", Closest = "closest" }
    roof_windows: RoofWindows = "ROOF_WINDOWS_IN_WIND_SECTORS" { Published = "published", Closest = "closest" }
    lamps_next_hour: LampsNextHour = "LAMPS_WARM_NEXT_HOUR" { Published = "published", Closest = "closest" }
    wall_horizon: WallHorizon = "NO_HORIZON_ON_WALLS" { Published = "published", Closest = "closest" }
    // The same, for the summer comfort. The rules for windows are also for the energy use, but for the setpoint.
    window_factors: WindowFactors = "WINDOW_FACTORS_BY_SEASON" { Published = "published", Closest = "closest" }
    /// `closest`: the summer comfort takes an automatic venetian blind as the Bbio does. Its slats are those of `Slats::heights` and not vertical (`flat::summer_factors`), and Table 34 does not count where people overrule it.
    /// A blind that people work by hand stays as it is.
    blind_as_in_bbio: BlindAsInBbio = "BLIND_AS_IN_BBIO" { Published = "published", Closest = "closest" }
    /// `closest`: in the DH walls and roofs keep the solar factors `_c` all year, those with plants also that with leaves in its season: `Facet::in_adaptive_comfort`. Thermal bridges keep the text.
    opaque_winter: OpaqueWinter = "OPAQUE_WINTER_FACTOR" { Published = "published", Closest = "closest" }
    shutter_day: ShutterDay = "SHUTTER_DAY_ENDS_AT_21_UTC" { Published = "published", Closest = "closest" }
    windows_setpoint: WindowsSetpoint = "WINDOWS_AT_SETPOINT" { Published = "published", Closest = "closest" }
    windows_night: WindowsNight = "WINDOWS_FOLLOW_NIGHT" { Published = "published", Closest = "closest" }
    windows_heating_season: WindowsHeatingSeason = "WINDOWS_IN_HEATING_SEASON" { Published = "published", Closest = "closest" }
    fans_setpoint: FansSetpoint = "FANS_AT_SETPOINT" { Published = "published", Closest = "closest" }
    slow_storage: SlowStorage = "SLOW_STORAGE_STANDS_STILL" { Published = "published", Closest = "closest" }
    /// `closest`: while a group is heated its windows have the heating season, also when it is in its cooling season. For the Bbio and the energy use.
    windows_both_seasons: WindowsBothSeasons = "WINDOWS_WITH_BOTH_SEASONS" { Published = "published", Closest = "closest" }
    // The same, for the energy use alone.
    /// `closest`: a home without cooling has the season that it would have with it.
    summer_season: SummerSeason = "SUMMER_SEASON_WITHOUT_COOLING" { Published = "published", Closest = "closest" }
    season_at_once: SeasonAtOnce = "EQUIPMENT_FOLLOWS_AT_ONCE" { Published = "published", Closest = "closest" }
    tank_room: TankRoom = "TANK_ROOM_20C" { Published = "published", Closest = "closest" }
    /// The same for a tank in the heated volume that only an electric element heats, in the equipment of a group, in the list beside it and in a generation for several groups.
    /// It holds from the first hour on: `recovery_start` keeps the 23 °C, as for the rule above.
    /// Its own rule, with a name of ours: the one above also holds in the summer comfort and outside the heated volume.
    electric_tank_room: ElectricTankRoom = "ELECTRIC_TANK_ROOM_20C" { Published = "published", Closest = "closest" }
    /// `closest`: the light of halls and stairs in flats, use 2 (`light-of-common-parts`, pp. 502 and 503), is no part of the use of the building. Lifts and car parks keep theirs.
    hall_light: HallLight = "NO_HALL_LIGHT" { Published = "published", Closest = "closest" }
    /// `closest`, in `boiler.rs`: outside the heating season hot water runs at full load too. In the energy use for every boiler. In the summer comfort not for one behind a heat pump.
    summer_boiler: SummerBoiler = "HOT_WATER_AT_FULL_LOAD" { Published = "published", Closest = "closest" }
    /// §8.23.3 (pp. 808 and 819): a machine on water that heats and cools has one power at rest for all its uses, that of its table for heating. `closest`: in the hours that count for its cooling it has that of its table for cooling.
    /// On a day with both seasons an hour without cold counts for the heating, by `heat-pump-in-an-hour.rest-of-a-reversible-machine`, with the power of the heating.
    rest_while_cooling: RestWhileCooling = "OWN_REST_WHILE_COOLING" { Published = "published", Closest = "closest" }
    boiler_electricity: BoilerElectricity = "BOILER_ELECTRICITY_ON_ONE_LINE" { Published = "published", Closest = "closest" }
    /// The next two are for a condensing boiler for natural gas, and the first also for wood. In the summer comfort not for one behind a heat pump: `Boiler::with_rules`.
    /// Eq. 1118 (p. 708): what the walls of a boiler in the heated volume give. `closest`: the losses for hot water by the share at rest (Table 121), and those for heating by that at work (Table 122) only in an hour that heats.
    boiler_heat: BoilerHeat = "BOILER_HEAT_BY_SERVICE" { Published = "published", Closest = "closest" }
    /// `closest`: its efficiencies and its loss at rest on the lower heating value, the power at part load as entered, a straight line of the efficiency above it, and the lowest temperature of its water as entered: `Boiler::working`.
    boiler_in_use: BoilerInUse = "BOILER_EFFICIENCY_IN_USE" { Published = "published", Closest = "closest" }
    /// `closest`: what enters a tank behind a loop with a pump is as cold as the cold water, and not mixed with the water that comes back (Eq. 1951, p. 1159). The heat that the loop loses stays asked of the tank.
    tank_refill: TankRefill = "TANK_REFILLED_COLD" { Published = "published", Closest = "closest" }
    /// `closest`: `Boiler::with_the_loss_of_2012`, for a wood boiler without a declared loss at rest.
    wood_boiler_loss: WoodBoilerLoss = "WOOD_BOILER_LOSS_OF_2012" { Published = "published", Closest = "closest" }
    /// `closest`, in the energy use alone: for a wood boiler the higher heating value is 1.3 times the lower one in place of 1.08 (Table 116, p. 699), in the losses and in the fuel, with the efficiencies on the lower one as entered.
    /// Above part load its efficiency goes in a straight line, as with BOILER_EFFICIENCY_IN_USE: `Boiler::lost_in_use`.
    wood_boiler_in_use: WoodBoilerInUse = "WOOD_BOILER_IN_USE_OF_2012" { Published = "published", Closest = "closest" }
    /// Equal heat pumps of a generation that heat rooms and warm tanks: Eq. 1293 (p. 813) gives the heating what hot water leaves of the hour of each. `closest`: that time counts as many times as there are machines for each tank, `Generation::machines_for_a_tank`.
    /// A machine of one home has that number in its own input, `counted`, without this rule.
    water_time: WaterTime = "HOT_WATER_TIME_PER_MACHINE" { Published = "published", Closest = "closest" }
    /// Tables 151 and 154 (pp. 763 and 766), a heat pump on outdoor air that heats rooms: without a measured COP at -7 °C outdoors it has 0.50 of that at 7 °C, or 0.60 above 100 kW. `closest`: 0.60 for every size, in the energy use alone. Hot water keeps its 0.50.
    /// Only the calculation of a house (`house.rs`) fills such a table. The flat lists and those of buildings have every cell of it, for the rooms and for the coils of ventilation units: whoever writes them fills it by this rule for the energy use and without it for the summer comfort. There the rule has no effect.
    small_pump_in_frost: SmallPumpInFrost = "SMALL_HEAT_PUMP_IN_FROST" { Published = "published", Closest = "closest" }
    /// `closest`: `Tank::in_steps_of_the_second`, for two tanks one behind the other.
    draw_steps: DrawSteps = "DRAW_BY_THE_SECOND_TANK" { Published = "published", Closest = "closest" }
    /// `closest`: `Plate::hour_by_what_is_owed`, for a tank with an exchanger beside it. For the water of the heat pump of such a tank before a second heater, the heat of its table in the hour before counts, without its limits of use.
    tank_exchanger: TankExchanger = "TANK_EXCHANGER_BY_WHAT_IS_OWED" { Published = "published", Closest = "closest" }
    /// `closest`: `air_systems::stale_air_evaporated`, for water that cools the stale air of a unit in front of its exchanger.
    evaporation: Evaporation = "EVAPORATION_AS_PRINTED" { Published = "published", Closest = "closest" }
    /// `closest`: an exchanger without a coil against frost (`Is_antigel` 0) never stops in frost, in any season and for any use. Otherwise Eqs. 506 and 509 (p. 379) stay, as `exchanger_frost` has them. A unit with such a coil stays as it is, also in summer.
    exchanger_runs: ExchangerRuns = "EXCHANGER_RUNS_IN_FROST" { Published = "published", Closest = "closest" }
    /// `closest`: stronger ventilation against heat leads the fresh air past the exchanger only where the unit has a bypass. Another exchanger keeps its efficiency and its electricity then, without any protection against frost. Otherwise Eq. 776 (p. 469) holds for every unit.
    exchanger_stays_on: ExchangerStaysOn = "EXCHANGER_WITHOUT_BYPASS_STAYS_ON" { Published = "published", Closest = "closest" }
    /// `closest`: `air_systems::Side::leaks_when_faster`, for the ducts of a unit that blows in and draws out.
    extra_leaks: ExtraLeaks = "DUCTS_LEAK_IN_EXTRA_VENTILATION" { Published = "published", Closest = "closest" }
}

/// The readings of the library libthbce2020 0.14.0 as published, where they are not those of the specification.
const LIBRARY_PUBLISHED: &[(&str, &str)] = &[
    ("bbio-ventilation.inlets-of-the-project", "none"),
    ("comfort-gaps.factor-of-the-warm-gap", "whole-gap"),
    ("season-running-sums.start-of-the-restart-sum", "one-day-after"),
    ("season-running-sums.start-of-the-warm-sum", "one-day-until-four-weeks"),
    ("season-running-sums.window-after-a-clock-change", "last-672-hours"),
    ("season-of-the-day.heating-in-the-summer-period", "none-from-its-first-hour"),
    ("shutter-closing.day-of-an-overruled-window", "light-on-the-window"),
    ("window-opening.nights-and-absences", "every-occupied-hour-in-the-bbio"),
    ("window-opening.path-between-the-branches", "between-the-branches"),
    ("window-opening.start-of-opening", "one-degree"),
    ("window-opening.exactly-at-the-limit", "shut"),
    ("window-airflow.height-of-the-draught", "always-1.5-m"),
    ("group-heat-balance.start-of-the-summer-year", "steady-in-the-first-hour"),
    ("summer-comfort-limit.start-or-end-of-the-hour", "start"),
    ("ceiling-fans.start-or-end-of-the-hour", "start"),
    ("recovered-losses.before-the-first-hour", "losses-of-the-tank"),
    ("heat-pump-in-an-hour.power-at-rest-beside-hot-water", "whole-hour"),
    ("restart-of-heating.end-of-the-year", "five-reduced-hours-then-normal"),
    ("zone-schedules.last-day-of-the-year", "ordinary-week-with-factor-1"),
    ("heat-of-several-heaters.only-heater-in-a-restart", "not-for-a-single-heater"),
    ("balanced-ventilation-of-a-dwelling.frost-without-a-coil", "never"),
    ("balanced-ventilation-of-a-dwelling.unequal-flows", "as-printed"),
    ("heat-pump-hot-water-before-heating.season-for-hot-water-only", "not-the-heating-season"),
    ("combustion-boiler.losses-for-heating-in-a-restart", "taken-off"),
    ("source-electricity-by-use.hours-in-which-it-counts", "always"),
    ("cooling-coils-of-the-emitters.emitters-that-dry-the-air", "only-with-declared-fans"),
];

impl Rules {
    /// A named set of answers: `specification` or `library-published`.
    pub fn named(name: &str) -> Result<Rules, String> {
        let mut r = Rules::default();
        match name {
            "specification" => {}
            "library-published" => {
                for (k, o) in LIBRARY_PUBLISHED {
                    r.set(k, o)?;
                }
            }
            _ => return Err(format!("rules: there is no set \"{name}\". Possible: specification, library-published")),
        }
        Ok(r)
    }
}
