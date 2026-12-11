import { cn } from "@/lib/utils";

type Props = {
  src: string;
  poster: string;
  width: number;
  height: number;
  /** What the clip shows, for a screen reader. */
  label: string;
  className?: string;
};

/**
 * A video with the browser's own controls, for a clip the visitor chooses to watch.
 *
 * Nothing is fetched until Play: `preload="none"`, with the poster in its place, so a 22 MB
 * film costs the page nothing until it is asked for. A test asserts that its file is not
 * requested before Play.
 */
export function VideoPlayer({
  src,
  poster,
  width,
  height,
  label,
  className,
}: Props) {
  return (
    <div
      className={cn(
        "border-border w-full overflow-hidden rounded-md border bg-white",
        className,
      )}
    >
      <video
        src={src}
        poster={poster}
        width={width}
        height={height}
        controls
        preload="none"
        playsInline
        aria-label={label}
        className="block h-auto w-full"
        style={{ aspectRatio: `${width} / ${height}` }}
      />
    </div>
  );
}
