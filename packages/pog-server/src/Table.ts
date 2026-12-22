/** Names past this many go into one row. Some message types are chosen by the client. */
const MAX_NAMES = 200;
const MAX_NAME_LENGTH = 48;
const OTHER = "(other)";

export interface Row {
  readonly name: string;
  count: number;
  total: number;
  worst: number;
}

/** Counts by name for one window. Rows are kept between windows, so a steady room allocates nothing. */
export class Table {
  private readonly rows = new Map<string, Row>();

  row(name: string): Row {
    let row = this.rows.get(name);
    if (row) return row;
    let key = name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH)}…` : name;
    if (this.rows.size >= MAX_NAMES) key = OTHER;
    row = this.rows.get(key);
    if (!row) this.rows.set(key, row = { name: key, count: 0, total: 0, worst: 0 });
    return row;
  }

  add(name: string, value: number): void {
    const row = this.row(name);
    row.count++;
    row.total += value;
    if (value > row.worst) row.worst = value;
  }

  /** The rows used in this window, largest total first. */
  top(limit: number): Row[] {
    return [...this.rows.values()].filter((r) => r.count > 0).sort((a, b) => b.total - a.total).slice(0, limit);
  }

  /** Start a new window. A name not used in the last one is forgotten. */
  reset(): void {
    this.rows.forEach((r, name) => {
      if (r.count === 0) this.rows.delete(name);
      r.count = r.total = r.worst = 0;
    });
  }
}
