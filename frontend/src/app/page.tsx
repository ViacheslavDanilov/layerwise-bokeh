import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function HomePage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-border flex items-baseline justify-between border-b px-6 py-4">
        <span className="text-lg font-medium tracking-tight">LayerWise</span>
        <SiteNav />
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
          className={cn(buttonVariants({ size: "default" }), "mt-8 h-9 px-4")}
        >
          Open the demo
        </Link>
      </main>
    </div>
  );
}
