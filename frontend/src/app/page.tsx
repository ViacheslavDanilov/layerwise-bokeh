import Link from "next/link";

export default function HomePage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-border flex items-baseline justify-between border-b px-6 py-4">
        <span className="text-lg font-medium tracking-tight">LayerWise</span>
        <nav aria-label="Pages" className="flex gap-4 text-sm">
          <Link href="/demo" className="hover:underline">
            Demo
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
        <h1 className="text-4xl font-medium tracking-tight">
          Composing layered video for depth-aware bokeh training
        </h1>
        <p className="text-muted-foreground mt-4 text-lg">
          A pipeline that composes synthetic video with exact depth, alpha
          mattes and bokeh, and the dataset made with it.
        </p>
        <Link
          href="/demo"
          className="bg-primary text-primary-foreground mt-8 inline-flex h-9 items-center rounded-md px-4 text-sm font-medium"
        >
          Open the demo
        </Link>
      </main>
    </div>
  );
}
