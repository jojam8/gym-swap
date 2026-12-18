// Hevy API shapes (checked against developers.hevy.com/openapi.json, Dec 2026)

export type SetType = 'warmup' | 'normal' | 'failure' | 'dropset';

export interface RoutineSet {
  index?: number;
  type: SetType;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  custom_metric: number | null;
  rep_range?: { start: number | null; end: number | null } | null;
}

export interface PinnedNote {
  id?: string;
  content: string;
  created_at?: string;
}

export interface RoutineExercise {
  index: number;
  title: string;
  notes: string | null;
  pinned_notes?: PinnedNote[];
  exercise_template_id: string;
  superset_id: number | null;
  rest_seconds: number | null;
  sets: RoutineSet[];
}

export interface Routine {
  id: string;
  title: string;
  folder_id: number | null;
  updated_at: string;
  created_at: string;
  exercises: RoutineExercise[];
}

export interface ExerciseTemplate {
  id: string;
  title: string;
  type: string;
  primary_muscle_group: string;
  secondary_muscle_groups: string[];
  equipment: string;
  is_custom: boolean;
  thumbnail_url?: string | null;
}

export interface HistorySet {
  workout_id: string;
  workout_title: string;
  workout_start_time: string;
  workout_end_time: string;
  exercise_template_id: string;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe: number | null;
  custom_metric: number | null;
  set_type: SetType;
}

/** Body for PUT /v1/routines/{id}. `notes` is deprecated: pinned_notes replaces all notes. */
export interface RoutineUpdate {
  title: string;
  folder_id?: number | null;
  exercises: {
    exercise_template_id: string;
    superset_id: number | null;
    rest_seconds: number | null;
    pinned_notes: { content: string }[];
    sets: Omit<RoutineSet, 'index'>[];
  }[];
}

// ---- app data ----

export interface Gym {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusM: number;
  /** Shared gym in the public kit database (null for private, travel and sample gyms). */
  publicId?: string | null;
  /** Temporary travel gym: switches back to `returnTo` after `until`. */
  travel?: { until: string; returnTo: string | null; preset: string } | null;
  /** Gym created by "Try with a sample routine". */
  demo?: boolean;
}

export type Vote = 'has' | 'missing';

/** Kit for gyms that aren't in the public database (travel, sample). */
export interface PrivateKit {
  missingEquipment: string[];
  missingExercises: string[];
}

export interface InboxItem {
  id: string;
  at: string;
  kind: 'did-original' | 'did-other';
  gymId: string;
  gymName: string;
  original: string;
  originalTitle: string;
  alt: string;
  altTitle: string;
  did?: string;
  didTitle?: string;
}

export interface Alternate {
  templateId: string;
  title: string;
}

/** alternates[originalTemplateId][gymId] */
export type Alternates = Record<string, Record<string, Alternate>>;

export interface AppliedSwap {
  original: string;
  originalTitle: string;
  alt: string;
  altTitle: string;
}

/** Sets and notes kept for an exercise while it is swapped out, so weights come back. */
export interface Parked {
  sets: Omit<RoutineSet, 'index'>[];
  notes: string[];
}

export interface SwitchLog {
  at: string;
  gymId: string | null;
  gymName: string;
  summary: string;
}

export interface UserData {
  id: string; // Hevy user_id
  username: string;
  profilePic: string | null;
  tokens: { access: string; refresh: string; expiresAt: number };
  shortcutToken: string | null;
  gyms: Gym[];
  activeGymId: string | null; // null = routines as you wrote them
  alternates: Alternates;
  applied: Record<string, AppliedSwap[]>; // by routine id
  parked: Record<string, Parked>; // by template id
  log: SwitchLog[];
  privateKit?: Record<string, PrivateKit>; // by gym id
  inbox?: InboxItem[];
  sample?: { routineId: string; gymIds: string[] } | null;
  /** Share kit votes and swaps anonymously with the public gym database. Default on. */
  shareKit?: boolean;
}

export interface Workout {
  id: string;
  title: string;
  routine_id?: string | null;
  description: string | null;
  start_time: string;
  end_time: string;
  updated_at: string;
  created_at: string;
  exercises: {
    index: number;
    title: string;
    notes: string | null;
    exercise_template_id: string;
    superset_id: number | null;
    sets: (Omit<RoutineSet, 'rep_range'> & { rpe?: number | null })[];
  }[];
}
