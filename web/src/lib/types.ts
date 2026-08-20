export type Row = Record<string, string | number | boolean | null>;

export type NumFilter = { key: string; min: number | null; max: number | null };

export type FilterState = {
  search: string;
  facets: Record<string, string[]>;   // column key -> allowed values
  ranges: NumFilter[];
};

export const EMPTY_FILTERS: FilterState = { search: "", facets: {}, ranges: [] };
