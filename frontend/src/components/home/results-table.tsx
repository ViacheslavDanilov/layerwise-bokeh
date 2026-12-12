import { ScrollRegion } from "@/components/home/scroll-region";
import { cn } from "@/lib/utils";

/** A null value is a cell the method was not run for. */
type Row = {
  method: string;
  values: readonly (number | null)[];
  ours: boolean;
};
type Group = { input: string; rows: readonly Row[] };

type Props = {
  /** Names the scrolling box, for a screen reader. */
  label: string;
  caption: string;
  /** What the numeric columns hold, spanning them in a header row above their names. */
  heading?: string;
  columns: readonly string[];
  groups: readonly Group[];
  format: (value: number) => string;
};

/**
 * A results table: methods down, one numeric column per measure, rows grouped by what the
 * method is given. Our row is bold and carries a small dot, never a color, so the mark
 * survives a grayscale print. The row is named for the project, so a screen reader needs no
 * extra mark.
 */
export function ResultsTable({
  label,
  caption,
  heading,
  columns,
  groups,
  format,
}: Props) {
  const span = columns.length + 1;
  return (
    <ScrollRegion label={label}>
      <table className="w-full min-w-[19rem] border-collapse text-sm tabular-nums">
        <caption className="text-muted-foreground pb-4 text-left text-sm text-pretty">
          {caption}
        </caption>
        <thead>
          {heading ? (
            <tr>
              <td />
              <th
                scope="colgroup"
                colSpan={columns.length}
                className="text-muted-foreground px-2 pb-1 text-right text-xs font-normal sm:px-4"
              >
                {heading}
              </th>
            </tr>
          ) : null}
          <tr className="border-border border-b">
            <th scope="col" className="py-2 pr-2 text-left text-xs font-medium">
              Method
            </th>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-2 py-2 text-right text-xs font-medium sm:px-4"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group.input}>
            <tr>
              <th
                scope="rowgroup"
                colSpan={span}
                className="text-muted-foreground pt-6 pb-2 text-left text-xs font-normal"
              >
                {group.input}
              </th>
            </tr>
            {group.rows.map((row) => (
              <tr key={row.method} className="border-border border-b">
                <th
                  scope="row"
                  className={cn(
                    "py-2.5 pr-2 text-left",
                    row.ours ? "font-semibold" : "font-normal",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mr-2 inline-block size-1.5 rounded-full align-middle",
                      row.ours ? "bg-foreground" : "bg-transparent",
                    )}
                  />
                  {row.method}
                </th>
                {row.values.map((value, index) => (
                  <td
                    key={columns[index]}
                    className={cn(
                      "px-2 py-2.5 text-right sm:px-4",
                      row.ours && "font-semibold",
                    )}
                  >
                    {value === null ? (
                      <>
                        <span aria-hidden>&ndash;</span>
                        <span className="sr-only">no value</span>
                      </>
                    ) : (
                      format(value)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </ScrollRegion>
  );
}
