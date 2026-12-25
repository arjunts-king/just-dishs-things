export interface DailyCaption {
  /** Genie Pachuu greeting shown on the entry screen (max 120 chars, starts by greeting Disshh). */
  genie: string;
  /** Original motivating quote for the Today quote box (max 140 chars). */
  quote: string;
}

export type DailyCaptionsMap = Record<string, DailyCaption>;
